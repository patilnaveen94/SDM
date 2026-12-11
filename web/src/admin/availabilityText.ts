import { GearBooking, GearCheck, OrderItem } from '../store/dataStore';
import { formatDay, toDateKey } from './ui/kit';

const day = (value: string) => formatDay(value, { day: 'numeric', month: 'short' });

export function moment(value: number): string {
  const date = new Date(value);
  return `${day(toDateKey(date))}, ${date.toTimeString().slice(0, 5)}`;
}

export function dayRange(startDate: string, endDate: string): string {
  return startDate === endDate ? `on ${day(startDate)}` : `${day(startDate)} to ${day(endDate)}`;
}

/** Who has the units, in a few words. */
export function holder(booking: GearBooking): string {
  const name = booking.order.customerName;
  if (booking.missing) return `missing from ${name}'s order`;
  if (booking.overdue) return `overdue with ${name}`;
  return `${name}, ${moment(booking.start)} to ${moment(booking.end)}`;
}

const gap = (hours: number) => {
  const minutes = Math.round(hours * 60);
  if (!minutes) return 'no time';
  if (minutes < 60) return `only ${minutes} min`;
  return `only ${Math.floor(minutes / 60)} hr${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
};

/** Things the admin should know about a rental line that do not stop the booking. */
export function lineWarnings(line: OrderItem, check: GearCheck): string[] {
  const spare = check.free - line.quantity;
  const spareNote = spare > 0 ? ` (${spare} other unit${spare === 1 ? ' is' : 's are'} free)` : '';
  const warnings = check.turnarounds.map(booking => booking.kind === 'before'
    ? `${line.gearName}: ${booking.order.customerName} returns it ${moment(booking.end)}, ${gap(booking.gapHours)} before this pick-up${spareNote}.`
    : `${line.gearName}: ${booking.order.customerName} picks it up ${moment(booking.start)}, ${gap(booking.gapHours)} after this return${spareNote}.`);
  const late = check.overdue.reduce((sum, booking) => sum + booking.quantity, 0);
  if (late && check.free - late < line.quantity) {
    warnings.push(`${line.gearName}: ${late} unit(s) are overdue with ${check.overdue.map(booking => booking.order.customerName).join(', ')}. Confirm they are back before this pick-up.`);
  }
  return warnings;
}
