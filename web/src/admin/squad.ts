import { getOrders, Order, SquadMember, SquadStatus, Technician } from '../store/dataStore';
import { getBillingProfile } from '../store/billingProfileStore';
import { whatsAppLink } from './customerDirectory';
import { formatDay, Tone } from './ui/kit';

export const EXPERTISE = [
  'Candid photography', 'Traditional photography', 'Cinematography', 'Traditional video', 'Drone operation',
  'Gimbal / Steadicam', 'Lighting', 'Sound recording', 'Live streaming', 'LED wall / switching',
  'Photo editing', 'Video editing', 'Colour grading', 'Album design', 'Product photography',
];

export const ROLES = [
  'Lead photographer', 'Candid photographer', 'Traditional photographer', 'Cinematographer', 'Videographer',
  'Drone pilot', 'Gimbal operator', 'Lighting technician', 'Sound engineer', 'Live stream operator',
  'Photo editor', 'Video editor', 'Production assistant',
];

export const statusMeta: Record<SquadStatus, { label: string; tone: Tone }> = {
  assigned: { label: 'Not informed', tone: 'warning' },
  notified: { label: 'Message sent', tone: 'info' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  declined: { label: 'Declined', tone: 'danger' },
};

export interface EventPeriod {
  startDate: string;
  endDate: string;
}

const overlaps = (a: EventPeriod, from: string, to: string) => a.startDate <= to && (a.endDate || a.startDate) >= from;

/** Events this person is already on (declined ones do not count). */
export function assignmentsFor(technicianId: string, orders: Order[] = getOrders()) {
  return orders
    .filter(order => order.type === 'event_booking')
    .flatMap(order => {
      const member = order.squad?.find(item => item.technicianId === technicianId && item.status !== 'declined');
      return member ? [{ order, member }] : [];
    })
    .sort((a, b) => a.order.startDate.localeCompare(b.order.startDate));
}

/** Why a person cannot (easily) be booked for these dates, or an empty string when free. */
export function busyReason(technician: Technician, period: EventPeriod | null, excludeOrderId?: string, orders?: Order[]): string {
  if (!period?.startDate) return '';
  const end = period.endDate || period.startDate;
  const leave = technician.unavailable?.find(block => block.from <= end && block.to >= period.startDate);
  if (leave) return `Unavailable ${formatDay(leave.from, { day: 'numeric', month: 'short' })} – ${formatDay(leave.to, { day: 'numeric', month: 'short' })}${leave.reason ? ` (${leave.reason})` : ''}`;
  const clash = assignmentsFor(technician.id, orders).find(({ order }) => order.id !== excludeOrderId && overlaps(order, period.startDate, end));
  return clash ? `On ${clash.order.eventType || 'another event'} for ${clash.order.customerName}, ${formatDay(clash.order.startDate, { day: 'numeric', month: 'short' })}` : '';
}

export const crewCost = (squad: SquadMember[], days: number) =>
  squad.filter(member => member.status !== 'declined').reduce((sum, member) => sum + (member.dayRate || 0) * Math.max(days, 1), 0);

export type SquadMessageKind = 'assignment' | 'reminder' | 'cancelled';

export interface EventBrief {
  eventType?: string;
  customerName: string;
  venue?: string;
  startDate: string;
  startTime?: string;
  endDate: string;
  endTime?: string;
  equipmentDetails?: string;
}

/** Crew messages never include customer phone numbers, prices or payments. */
export function squadMessage(kind: SquadMessageKind, member: SquadMember, event: EventBrief, squad: SquadMember[]): string {
  const business = getBillingProfile().businessName;
  const day = (value: string) => formatDay(value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const when = `${day(event.startDate)}${event.startTime ? ` ${event.startTime}` : ''} to ${day(event.endDate || event.startDate)}${event.endTime ? ` ${event.endTime}` : ''}`;
  const team = squad.filter(other => other.technicianId !== member.technicianId && other.status !== 'declined');
  if (kind === 'cancelled') {
    return `Hi ${member.name}, you are no longer needed for the ${event.eventType || 'event'} on ${day(event.startDate)}. Sorry for the change. – ${business}`;
  }
  return [
    `Hi ${member.name},`,
    kind === 'reminder' ? `Reminder for your upcoming shoot with ${business}.` : `${business} has assigned you to a shoot.`,
    '',
    `Event: ${event.eventType || 'Event'} (${event.customerName})`,
    `Your role: ${member.role}`,
    `When: ${when}`,
    member.callTime ? `Report by: ${member.callTime}` : '',
    event.venue ? `Venue: ${event.venue}` : '',
    event.equipmentDetails ? `Equipment: ${event.equipmentDetails}` : '',
    team.length ? `Team: ${team.map(other => `${other.name} (${other.role})`).join(', ')}` : '',
    '',
    kind === 'reminder' ? 'Please reply to confirm you are on track.' : 'Please reply YES to confirm or NO if you cannot make it.',
  ].filter((line, index, lines) => line !== '' || lines[index - 1] !== '').join('\n');
}

/**
 * The one place a message leaves the app. It opens WhatsApp with the text filled in;
 * swap this body for the messaging service when it is integrated.
 */
export function sendSquadMessage(phone: string, message: string): void {
  window.open(`${whatsAppLink(phone)}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
}
