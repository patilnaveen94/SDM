import { createAvailabilityChecker, isFutureOrderStart, markOrderDelivered, Order } from '../store/dataStore';
import { holder } from './availabilityText';
import { confirmAction, toast } from './ui/feedback';
import { toDateKey } from './ui/kit';

/** Marks a booking as handed over, first warning if another customer still has the units. */
export async function handOverOrder(order: Order): Promise<boolean> {
  if (!isFutureOrderStart(order)) {
    const now = new Date();
    const check = createAvailabilityChecker(order.id, now);
    const period = { startDate: toDateKey(now), startTime: now.toTimeString().slice(0, 5), endDate: order.endDate, endTime: order.endTime };
    const short = order.items.flatMap(item => {
      const result = check(item.gearId, period);
      return result.total && item.quantity > result.free
        ? [`${item.gearName}: ${result.free} free, ${item.quantity} needed. ${result.clashes.map(holder).join('; ')}`]
        : [];
    });
    if (short.length && !await confirmAction({
      title: 'Gear may not be on the shelf',
      message: short.join('\n'),
      confirmLabel: 'Hand over anyway',
    })) return false;
  }
  if (!markOrderDelivered(order.id)) {
    toast('This booking cannot be marked as delivered before its scheduled start time.', 'danger');
    return false;
  }
  toast(`Handed over to ${order.customerName}.`);
  return true;
}
