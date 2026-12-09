import React from 'react';
import { getOrderBalance, Order } from '../store/dataStore';

type OrderCardEmphasis = 'upcoming' | 'overdue' | 'missing' | 'partial' | 'payment' | 'active' | 'settled';

interface AdminOrderCardProps {
  order: Order;
  emphasis?: OrderCardEmphasis;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  paymentAction?: React.ReactNode;
}

const emphasisStyles: Record<OrderCardEmphasis, { label: string }> = {
  upcoming: { label: 'Advance booking' },
  overdue: { label: 'Return overdue' },
  missing: { label: 'Missing gear follow-up' },
  partial: { label: 'Partially returned' },
  payment: { label: 'Payment pending' },
  active: { label: 'Items out' },
  settled: { label: 'Completed' },
};

function formatOrderDate(date: string, time?: string): string {
  const formattedDate = new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return time ? `${formattedDate} · ${time}` : formattedDate;
}

export const AdminOrderCard: React.FC<AdminOrderCardProps> = ({ order, emphasis, children, actions, paymentAction }) => {
  const balance = getOrderBalance(order);
  const phoneNumbers = [order.customerPhone, ...(order.additionalPhoneNumbers || [])].filter(Boolean);
  const emailAddresses = [order.customerEmail, ...(order.additionalEmailAddresses || [])].filter(Boolean);
  const customerInitials = order.customerName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(name => name[0])
    .join('')
    .toUpperCase() || 'C';
  const fallbackEmphasis: OrderCardEmphasis = order.status === 'settled'
    ? 'settled'
    : order.deliveryStatus === 'pending'
      ? 'upcoming'
    : order.status === 'overdue'
      ? 'overdue'
    : order.status === 'partially_returned'
      ? 'partial'
      : order.status === 'returned_pending_payment'
        ? 'payment'
        : 'active';
  const status = emphasisStyles[emphasis || fallbackEmphasis];
  const orderTypeLabel = order.type === 'rental' ? 'Gear rental' : order.eventType ? `Event · ${order.eventType}` : 'Event booking';
  const groupedItems = new Map<string, { name: string; ordered: number; returned: number }>();
  order.items.forEach(item => {
    const current = groupedItems.get(item.gearId) || { name: item.gearName, ordered: 0, returned: 0 };
    current.ordered += item.quantity;
    current.returned += order.returnedItems?.[item.gearId] || 0;
    groupedItems.set(item.gearId, current);
  });
  const returnedItems = Array.from(groupedItems.values())
    .filter(item => item.returned > 0)
    .map(item => `${item.name} ×${Math.min(item.returned, item.ordered)}`);
  const outstandingItems = Array.from(groupedItems.values())
    .filter(item => item.ordered > item.returned)
    .map(item => `${item.name} ×${item.ordered - item.returned}`);
  const cardEmphasis = emphasis || fallbackEmphasis;

  return (
    <article data-emphasis={cardEmphasis} className="admin-record-card overflow-hidden rounded-xl p-3 sm:p-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span aria-hidden="true" className="admin-order-avatar grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold">
            {customerInitials}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <h3 className="max-w-full truncate text-base font-semibold leading-tight text-white">{order.customerName}</h3>
              <span className="admin-order-badge admin-order-type">{orderTypeLabel}</span>
              <span className="admin-order-badge admin-order-status" data-status={cardEmphasis}>{status.label}</span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs text-gray-400">
              {phoneNumbers.join(' · ')}{emailAddresses.length ? ` · ${emailAddresses.join(' · ')}` : ''}
            </p>
          </div>
        </div>
        <div className="admin-order-total flex shrink-0 flex-col items-end rounded-xl border px-3 py-2">
          <span className="admin-order-total-label">Order total</span>
          <span className="admin-order-total-value">₹{order.totalAmount.toLocaleString('en-IN')}</span>
          <span className={`admin-order-badge admin-payment-badge ${balance > 0 ? 'is-due' : 'is-paid'}`}>
            {balance > 0 ? `Due ₹${balance.toLocaleString('en-IN')}` : 'Paid'}
          </span>
        </div>
      </header>

      <div className="admin-order-meta mt-3">
        <div className="admin-order-items">
          <span className="admin-order-meta-label">Items · {order.items.length}</span>
          <div className="admin-order-item-list">
            {order.items.map((item, index) => (
              <span key={`${item.gearId}-${index}`} className="admin-order-item-chip">{item.gearName} ×{item.quantity}</span>
            ))}
          </div>
        </div>
        <div className="admin-order-date-list mt-2 flex flex-wrap gap-2">
          <div className="admin-order-date-badge" data-date-kind="start">
            <span className="admin-order-date-label">{order.type === 'rental' ? 'Starts' : 'Event starts'}</span>
            <time dateTime={`${order.startDate}T${order.startTime || '00:00'}`}>{formatOrderDate(order.startDate, order.startTime)}</time>
          </div>
          <div className="admin-order-date-badge" data-date-kind="end">
            <span className="admin-order-date-label">{order.type === 'rental' ? 'Return due' : 'Event ends'}</span>
            <time dateTime={`${order.endDate}T${order.endTime || '00:00'}`}>{formatOrderDate(order.endDate, order.endTime)}</time>
          </div>
          <div className="admin-order-date-badge" data-date-kind="duration">
            <span className="admin-order-date-label">{order.type === 'rental' ? 'Hire duration' : 'Event duration'}</span>
            <span>{order.days} day{order.days === 1 ? '' : 's'}</span>
          </div>
        </div>
      </div>

      {(returnedItems.length > 0 || (order.status === 'partially_returned' && outstandingItems.length > 0) || (order.missingItems?.length || 0) > 0) && (
        <div className="admin-order-return-summary mt-2 space-y-1">
          {returnedItems.length > 0 && <p><strong>Returned:</strong> {returnedItems.join(', ')}</p>}
          {order.status === 'partially_returned' && outstandingItems.length > 0 && <p><strong>Still out:</strong> {outstandingItems.join(', ')}</p>}
          {(order.missingItems?.length || 0) > 0 && <p><strong>Missing:</strong> {order.missingItems?.map(item => `${item.gearName} ×${item.quantity}`).join(', ')}</p>}
        </div>
      )}

      {order.type === 'event_booking' && (order.squadDetails || order.equipmentDetails) && (
        <p className="mt-2 truncate text-[10px] text-gray-500">
          {order.squadDetails && `Squad: ${order.squadDetails}`}
          {order.squadDetails && order.equipmentDetails && ' · '}
          {order.equipmentDetails && `Equipment: ${order.equipmentDetails}`}
        </p>
      )}

      {children && <div className="mt-2">{children}</div>}

      {(actions || paymentAction) && (
        <footer className="admin-order-footer mt-3 flex flex-col gap-2 border-t border-slate-200/70 pt-2 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
          {actions && <div className="admin-order-actions flex flex-wrap items-center gap-1.5">{actions}</div>}
          {paymentAction && (
            <div className="admin-payment-actions flex items-center justify-between gap-2 sm:justify-end">
              <span className="admin-order-meta-label">Payment</span>
              {paymentAction}
            </div>
          )}
        </footer>
      )}
    </article>
  );
};
