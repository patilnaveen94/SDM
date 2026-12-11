import {
  getOrderAmountPaid,
  getOrderBalance,
  getOrderReturnDeadline,
  getOutstandingOrderItems,
  isFutureOrderStart,
  Order,
} from '../store/dataStore';
import { isOpenOrder, isOverdue } from './activity';
import { addDays, formatDay, money, toDateKey, Tone } from './ui/kit';

export type AttentionFlag =
  | 'overdue' | 'missing' | 'noshow' | 'toClose' | 'partial' | 'handover' | 'dueToday'
  | 'payment' | 'eventToday' | 'dueSoon' | 'out' | 'upcoming';

/** Listed from most to least urgent; the first flag an order has decides its colour. */
export const flagMeta: Record<AttentionFlag, { label: string; tone: Tone; meaning: string; next: string }> = {
  overdue: { label: 'Overdue', tone: 'danger', meaning: 'Gear is still out and the return date and time have passed.', next: 'Call the customer, then receive the gear.' },
  missing: { label: 'Missing gear', tone: 'danger', meaning: 'A return was recorded and some items were marked as missing.', next: 'Follow up and receive the items when they arrive.' },
  noshow: { label: 'Pick-up missed', tone: 'orange', meaning: 'The pick-up day has passed and the gear was never handed over.', next: 'Call to confirm, then hand over, or delete the booking.' },
  toClose: { label: 'Event to close', tone: 'orange', meaning: 'The event has ended but the booking is still open.', next: 'Receive the equipment to close the event.' },
  partial: { label: 'Part returned', tone: 'orange', meaning: 'Some items are back; the rest are still with the customer.', next: 'Receive the remaining items.' },
  handover: { label: 'Pick-up today', tone: 'primary', meaning: 'Booked to be handed over today.', next: 'Check the ID, then hand over.' },
  dueToday: { label: 'Due today', tone: 'warning', meaning: 'Gear is out and must come back today.', next: 'Send a reminder, then receive.' },
  payment: { label: 'Payment pending', tone: 'violet', meaning: 'All gear is back and money is still owed.', next: 'Collect the balance.' },
  eventToday: { label: 'Event today', tone: 'primary', meaning: 'An event booking is running today.', next: 'Confirm the crew and equipment.' },
  dueSoon: { label: 'Due tomorrow', tone: 'info', meaning: 'Gear is out and is due back tomorrow.', next: 'Send a reminder.' },
  out: { label: 'Gear out', tone: 'info', meaning: 'With the customer and on schedule.', next: 'Nothing to do yet.' },
  upcoming: { label: 'Booked', tone: 'neutral', meaning: 'A future booking.', next: 'Nothing to do yet.' },
};

export const completedMeta = { label: 'Completed', tone: 'success' as Tone, meaning: 'Everything is back and fully paid.', next: 'Nothing to do.' };

const FLAG_ORDER = Object.keys(flagMeta) as AttentionFlag[];
const ACTION_FLAGS: AttentionFlag[] = ['overdue', 'missing', 'noshow', 'toClose', 'partial', 'handover', 'dueToday', 'payment', 'eventToday'];
/** Orders that stay on screen until somebody resolves them. */
export const URGENT_FLAGS: AttentionFlag[] = ['overdue', 'missing', 'noshow', 'toClose', 'partial'];

export function orderFlags(order: Order, now = new Date()): AttentionFlag[] {
  const today = toDateKey(now);
  const flags = new Set<AttentionFlag>();
  const open = isOpenOrder(order);
  if (order.status === 'returned_pending_payment' && getOrderBalance(order) > 0) flags.add('payment');
  if (open && order.missingItems?.length) flags.add('missing');
  else if (open && order.status === 'partially_returned') flags.add('partial');

  if (open && order.type === 'rental') {
    if (order.deliveryStatus === 'pending') {
      flags.add(order.startDate < today ? 'noshow' : order.startDate === today ? 'handover' : 'upcoming');
    } else {
      flags.add('out');
      if (isOverdue(order, now)) flags.add('overdue');
      else if (order.endDate === today) flags.add('dueToday');
      else if (order.endDate === addDays(today, 1)) flags.add('dueSoon');
    }
  }
  if (open && order.type === 'event_booking') {
    flags.add(order.endDate < today ? 'toClose' : order.startDate <= today ? 'eventToday' : 'upcoming');
  }
  return FLAG_ORDER.filter(flag => flags.has(flag));
}

export interface AttentionItem {
  order: Order;
  flags: AttentionFlag[];
}

export interface Attention {
  /** Every order with at least one flag, most urgent first. */
  items: AttentionItem[];
  /** The items somebody has to act on. */
  actionable: AttentionItem[];
  count: Record<AttentionFlag, number>;
  pendingAmount: number;
}

export function getAttention(orders: Order[], now = new Date()): Attention {
  const items = orders
    .map(order => ({ order, flags: orderFlags(order, now) }))
    .filter(item => item.flags.length > 0)
    .sort((a, b) => FLAG_ORDER.indexOf(a.flags[0]) - FLAG_ORDER.indexOf(b.flags[0])
      || `${a.order.endDate} ${a.order.endTime || ''}`.localeCompare(`${b.order.endDate} ${b.order.endTime || ''}`));
  const count = Object.fromEntries(FLAG_ORDER.map(flag => [flag, items.filter(item => item.flags.includes(flag)).length])) as Record<AttentionFlag, number>;
  return {
    items,
    actionable: items.filter(item => item.flags.some(flag => ACTION_FLAGS.includes(flag))),
    count,
    pendingAmount: items.filter(item => item.flags.includes('payment')).reduce((sum, item) => sum + getOrderBalance(item.order), 0),
  };
}

export function orderStage(order: Order): { label: string; tone: Tone } {
  const lead = orderFlags(order)[0];
  const { label, tone } = lead ? flagMeta[lead] : completedMeta;
  return { label, tone };
}

export function lateBy(order: Order, now = new Date()): string {
  const minutes = Math.max(1, Math.floor((now.getTime() - getOrderReturnDeadline(order).getTime()) / 60000));
  const days = Math.floor(minutes / 1440);
  if (days) return `${days} day${days === 1 ? '' : 's'}`;
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} hr` : `${minutes} min`;
}

export function unitProgress(order: Order): { returned: number; total: number } {
  const total = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const closed = order.status === 'returned_pending_payment' || order.status === 'settled';
  const outstanding = closed ? 0 : getOutstandingOrderItems(order).reduce((sum, item) => sum + item.quantity, 0);
  return { returned: total - outstanding, total };
}

export type OrderStep = 'handover' | 'receive' | 'collect';

export interface OrderSummary {
  flags: AttentionFlag[];
  tone: Tone;
  label: string;
  headline: string;
  next: string;
  /** The single most likely thing to do with this order now. */
  step: OrderStep | null;
  stepLabel: string;
  stepDisabled: boolean;
  balance: number;
  paid: number;
  canTakePayment: boolean;
  money: { label: string; tone: Tone };
}

const shortDay = (value: string) => formatDay(value, { day: 'numeric', month: 'short' });

/** One description of an order's situation, shared by every screen. */
export function describeOrder(order: Order, now = new Date()): OrderSummary {
  const flags = orderFlags(order, now);
  const lead = flags[0];
  const meta = lead ? flagMeta[lead] : completedMeta;
  const balance = getOrderBalance(order);
  const paid = getOrderAmountPaid(order);
  const open = isOpenOrder(order);
  const progress = unitProgress(order);
  const due = `${shortDay(order.endDate)}${order.endTime ? `, ${order.endTime}` : ''}`;
  const start = `${shortDay(order.startDate)}${order.startTime ? `, ${order.startTime}` : ''}`;

  const headline = lead === 'overdue' ? `${lateBy(order, now)} late · was due ${due}`
    : lead === 'missing' ? `${progress.total - progress.returned} unit(s) missing · due ${due}`
    : lead === 'noshow' ? `Not collected · pick-up was ${start}`
    : lead === 'toClose' ? `Ended ${shortDay(order.endDate)}`
    : lead === 'partial' ? `${progress.returned} of ${progress.total} units back · due ${due}`
    : lead === 'handover' ? `Pick-up today${order.startTime ? ` at ${order.startTime}` : ''}`
    : lead === 'dueToday' ? `Due back today${order.endTime ? ` at ${order.endTime}` : ''}`
    : lead === 'payment' ? `${money(balance)} to collect`
    : lead === 'eventToday' ? `Event runs until ${due}`
    : lead === 'dueSoon' ? `Due tomorrow${order.endTime ? ` at ${order.endTime}` : ''}`
    : lead === 'out' ? `Due back ${due}`
    : lead === 'upcoming' ? `Starts ${start}`
    : order.settledAt ? `Closed ${formatDay(order.settledAt, { day: 'numeric', month: 'short' })}` : 'Closed';

  let step: OrderStep | null = null;
  let stepLabel = '';
  let stepDisabled = false;
  if (open && order.type === 'rental' && order.deliveryStatus === 'pending') {
    step = 'handover';
    stepDisabled = isFutureOrderStart(order, now);
    stepLabel = stepDisabled ? 'Scheduled' : 'Hand over';
  } else if (open && order.type === 'rental') {
    step = 'receive';
    stepLabel = 'Receive';
  } else if (open && order.startDate <= toDateKey(now)) {
    step = 'receive';
    stepLabel = 'Close event';
  } else if (lead === 'payment') {
    step = 'collect';
    stepLabel = 'Collect';
  }

  return {
    flags,
    tone: meta.tone,
    label: meta.label,
    headline,
    next: meta.next,
    step,
    stepLabel,
    stepDisabled,
    balance,
    paid,
    canTakePayment: order.status !== 'settled' && balance > 0,
    money: balance <= 0 ? { label: 'Paid', tone: 'success' } : paid > 0 ? { label: 'Part paid', tone: 'warning' } : { label: 'Unpaid', tone: 'neutral' },
  };
}
