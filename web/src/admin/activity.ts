import {
  getOrderBalance,
  getOrderPaymentDateKey,
  getOrderPayments,
  getOutstandingOrderItems,
  isOrderReturnOverdue,
  Order,
  OrderItem,
} from '../store/dataStore';
import { addDays, money, toDateKey, Tone } from './ui/kit';

export const itemSummary = (items: OrderItem[]) =>
  items.map(item => `${item.gearName} ×${item.quantity}`).join(', ');

export const orderRef = (order: Order) => `#${order.id.slice(-6).toUpperCase()}`;

export const isOpenOrder = (order: Order) =>
  order.status === 'active' || order.status === 'partially_returned' || order.status === 'overdue';

export const isOverdue = (order: Order, now = new Date()) =>
  order.type === 'rental'
  && order.deliveryStatus !== 'pending'
  && isOpenOrder(order)
  && (order.status === 'overdue' || isOrderReturnOverdue(order, now));

export type ScheduleKind = 'out' | 'due' | 'overdue' | 'event' | 'returned' | 'payment';

export const scheduleMeta: Record<ScheduleKind, { label: string; tone: Tone }> = {
  overdue: { label: 'Overdue return', tone: 'danger' },
  out: { label: 'Going out', tone: 'primary' },
  due: { label: 'Due back', tone: 'warning' },
  event: { label: 'Event', tone: 'violet' },
  returned: { label: 'Returned', tone: 'success' },
  payment: { label: 'Payment received', tone: 'info' },
};

export interface ScheduleEntry {
  id: string;
  kind: ScheduleKind;
  date: string;
  time: string;
  order: Order;
  detail: string;
  done: boolean;
  amount?: number;
}

/** Everything that was planned for, or happened on, each day between two date keys. */
export function getSchedule(orders: Order[], from: string, to: string, now = new Date()): ScheduleEntry[] {
  const today = toDateKey(now);
  const entries: ScheduleEntry[] = [];
  const add = (kind: ScheduleKind, date: string, order: Order, extra: Partial<ScheduleEntry> = {}) => {
    if (date < from || date > to) return;
    entries.push({
      id: `${kind}-${order.id}-${date}-${entries.length}`,
      kind,
      date,
      order,
      time: '',
      detail: itemSummary(order.items),
      done: false,
      ...extra,
    });
  };

  orders.forEach(order => {
    if (order.type === 'event_booking') {
      for (let day = order.startDate; day <= order.endDate && day <= to; day = addDays(day, 1)) {
        add('event', day, order, {
          time: day === order.startDate ? order.startTime || '' : '',
          detail: order.eventType || 'Event booking',
          done: day < today,
        });
      }
    } else {
      add('out', order.startDate, order, { time: order.startTime || '', done: order.deliveryStatus !== 'pending' });
      if (isOpenOrder(order)) {
        const outstanding = itemSummary(getOutstandingOrderItems(order));
        add('due', order.endDate, order, { time: order.endTime || '', detail: outstanding });
        // An overdue return stays on today's list until it is recorded.
        if (isOverdue(order, now) && order.endDate < today) {
          add('overdue', today, order, { detail: `${outstanding} · due ${order.endDate}` });
        }
      }
    }

    (order.partialReturns || []).forEach(entry => {
      add('returned', toDateKey(new Date(entry.returnedAt)), order, {
        time: toTime(entry.returnedAt), detail: itemSummary(entry.items), done: true,
      });
    });
    if (order.returnedAt && !order.partialReturns?.length) {
      add('returned', toDateKey(new Date(order.returnedAt)), order, { time: toTime(order.returnedAt), done: true });
    }
    getOrderPayments(order).forEach(payment => {
      add('payment', getOrderPaymentDateKey(payment.paidAt), order, {
        time: toTime(payment.paidAt), detail: `${money(payment.amount)} received`, amount: payment.amount, done: true,
      });
    });
  });

  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}

function toTime(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export interface ActivityEvent {
  id: string;
  at: string;
  title: string;
  detail: string;
  tone: Tone;
  order: Order;
}

/** History reconstructed from the timestamps stored on each order, newest first. */
export function getActivityFeed(orders: Order[]): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  orders.forEach(order => {
    const add = (key: string, at: string | undefined, title: string, detail: string, tone: Tone) => {
      if (at) events.push({ id: `${order.id}-${key}`, at, title, detail, tone, order });
    };
    add('created', order.createdAt, 'Order created', `${itemSummary(order.items) || order.eventType || 'Booking'} · ${money(order.totalAmount)}`, 'primary');
    // A delivery recorded at creation time is the same event as the order itself.
    if (order.deliveredAt && order.deliveredAt !== order.createdAt) {
      add('delivered', order.deliveredAt, 'Gear handed over', itemSummary(order.items), 'info');
    }
    (order.partialReturns || []).forEach((entry, index) => {
      add(`return-${index}`, entry.returnedAt, 'Gear returned', `${itemSummary(entry.items)}${entry.lateReturnCharge ? ` · late fee ${money(entry.lateReturnCharge)}` : ''}`, 'success');
    });
    if (!order.partialReturns?.length) add('returned', order.returnedAt, 'Gear returned', itemSummary(order.items), 'success');
    getOrderPayments(order).forEach((payment, index) => {
      add(`payment-${index}`, payment.paidAt, 'Payment received', money(payment.amount), 'violet');
    });
    add('settled', order.settledAt, 'Order completed', getOrderBalance(order) > 0 ? `${money(getOrderBalance(order))} unpaid` : 'Fully paid', 'success');
  });
  return events.sort((a, b) => b.at.localeCompare(a.at));
}

/** Units of one gear item committed on a given day by orders that are still open. */
export function unitsBookedOn(orders: Order[], gearId: string, date: string, now = new Date()): number {
  const today = toDateKey(now);
  return orders.reduce((sum, order) => {
    if (order.type !== 'rental' || !isOpenOrder(order) || order.startDate > date) return sum;
    // Overdue gear is still with the customer today, whatever the agreed end date.
    const end = isOverdue(order, now) && order.endDate < today ? today : order.endDate;
    if (end < date) return sum;
    return sum + getOutstandingOrderItems(order)
      .filter(item => item.gearId === gearId)
      .reduce((units, item) => units + item.quantity, 0);
  }, 0);
}
