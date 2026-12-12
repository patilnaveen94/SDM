/** Turns the public day-by-day stock calendar into messages a visitor understands. */

export interface StockCalendar {
  /** First day of the calendar, as YYYY-MM-DD. */
  from: string;
  /** Free units per gear id, one number for each day from `from`. */
  free: Record<string, number[]>;
}

export interface StockStatus {
  state: 'free' | 'busy' | 'off';
  /** Fits on a gear card. */
  short: string;
  /** A full sentence for the kit and detail views. */
  long: string;
}

const toKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const addDays = (key: string, count: number) => {
  const date = new Date(`${key}T00:00`);
  date.setDate(date.getDate() + count);
  return toKey(date);
};

export const shortDay = (key: string) => new Date(`${key}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export const dayRange = (start: string, end: string) => start === end ? shortDay(start) : `${shortDay(start)} – ${shortDay(end)}`;

/** What is true today, plus the next advance booking. */
export function describeStock(calendar: StockCalendar, gearId: string): StockStatus | null {
  const days = calendar.free[gearId];
  if (!days?.length) return null;
  if (days[0] === 0) {
    const next = days.findIndex(free => free > 0);
    return next === -1
      ? { state: 'off', short: 'Fully booked', long: `Fully booked until ${shortDay(addDays(calendar.from, days.length - 1))}. Call us for later dates.` }
      : { state: 'busy', short: `Out · from ${shortDay(addDays(calendar.from, next))}`, long: `Currently out. Available from ${shortDay(addDays(calendar.from, next))}.` };
  }
  const start = days.findIndex(free => free === 0);
  if (start === -1) return { state: 'free', short: 'Available', long: 'Available now.' };
  let end = start;
  while (days[end + 1] === 0) end += 1;
  return {
    state: 'free',
    short: 'Available',
    long: `Available now. Already booked ${dayRange(addDays(calendar.from, start), addDays(calendar.from, end))}.`,
  };
}

/** The first stretch of the same length, on or after `notBefore`, with enough units free every day. */
export function nextFreeWindow(calendar: StockCalendar, needs: Array<{ gearId: string; quantity: number }>, length: number, notBefore: string): { start: string; end: string } | null {
  const first = Math.max(0, Math.round((new Date(`${notBefore}T00:00`).getTime() - new Date(`${calendar.from}T00:00`).getTime()) / 86400000));
  const total = Math.min(...needs.map(need => calendar.free[need.gearId]?.length ?? 0));
  for (let start = first; start + length <= total; start += 1) {
    const fits = needs.every(need => calendar.free[need.gearId].slice(start, start + length).every(free => free >= need.quantity));
    if (fits) return { start: addDays(calendar.from, start), end: addDays(calendar.from, start + length - 1) };
  }
  return null;
}
