import React from 'react';
import { getOrderBalance, Order } from '../store/dataStore';
import { AdminIcon } from './AdminIcon';

type OrderCardEmphasis = 'overdue' | 'missing' | 'partial' | 'payment' | 'active' | 'settled';

interface AdminOrderCardProps {
  order: Order;
  emphasis?: OrderCardEmphasis;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}

const emphasisStyles: Record<OrderCardEmphasis, { label: string; className: string }> = {
  overdue: { label: 'Return overdue', className: 'border-rose-400/20 bg-rose-500/[0.06] text-rose-200' },
  missing: { label: 'Missing gear follow-up', className: 'border-rose-400/20 bg-rose-500/[0.06] text-rose-200' },
  partial: { label: 'Partially returned', className: 'border-amber-400/20 bg-amber-500/[0.06] text-amber-200' },
  payment: { label: 'Payment pending', className: 'border-violet-400/20 bg-violet-500/[0.06] text-violet-200' },
  active: { label: 'Items out', className: 'border-cyan-400/20 bg-cyan-500/[0.06] text-cyan-200' },
  settled: { label: 'Completed', className: 'border-emerald-400/20 bg-emerald-500/[0.06] text-emerald-200' },
};

function formatOrderDate(date: string, time?: string): string {
  const formattedDate = new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return time ? `${formattedDate} · ${time}` : formattedDate;
}

export const AdminOrderCard: React.FC<AdminOrderCardProps> = ({ order, emphasis, children, actions }) => {
  const balance = getOrderBalance(order);
  const fallbackEmphasis: OrderCardEmphasis = order.status === 'settled'
    ? 'settled'
    : order.status === 'overdue'
      ? 'overdue'
    : order.status === 'partially_returned'
      ? 'partial'
      : order.status === 'returned_pending_payment'
        ? 'payment'
        : 'active';
  const status = emphasisStyles[emphasis || fallbackEmphasis];
  const orderTypeLabel = order.type === 'rental' ? 'Gear rental' : order.eventType ? `Event · ${order.eventType}` : 'Event booking';

  return (
    <article className={`admin-order-card overflow-hidden rounded-2xl border p-4 sm:p-5 ${status.className}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/15 text-current">
            <AdminIcon name={order.type === 'rental' ? 'gear' : 'calendar'} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-white/10 bg-black/10 px-2 py-0.5 text-[10px] font-semibold text-gray-200">{orderTypeLabel}</span>
              <span className="rounded-full border border-current/20 bg-black/10 px-2 py-0.5 text-[10px] font-semibold">{status.label}</span>
            </div>
            <h3 className="truncate text-sm font-bold text-white sm:text-base">{order.customerName}</h3>
            <p className="mt-1 truncate text-xs text-gray-400">
              {order.customerPhone}{order.customerEmail ? ` · ${order.customerEmail}` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-5 rounded-xl border border-white/5 bg-black/10 px-3 py-2 sm:block sm:min-w-32 sm:text-right">
          <span className="text-[10px] uppercase tracking-wide text-gray-500">Order total</span>
          <span className="text-lg font-bold text-gold">₹{order.totalAmount.toLocaleString('en-IN')}</span>
          <span className={`text-[10px] sm:block ${balance > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
            {balance > 0 ? `Balance ₹${balance.toLocaleString('en-IN')}` : 'Paid in full'}
          </span>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-white/5 bg-black/[0.08] p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Items</p>
        <p className="mt-1 text-xs leading-5 text-gray-200">
          {order.items.map(item => `${item.gearName} ×${item.quantity}`).join(', ')}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-white/5 bg-black/[0.08] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">{order.type === 'rental' ? 'Delivery / start' : 'Event starts'}</p>
          <p className="mt-1 text-xs text-gray-200">{formatOrderDate(order.startDate, order.startTime)}</p>
        </div>
        <div className="rounded-xl border border-white/5 bg-black/[0.08] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">{order.type === 'rental' ? 'Return due' : 'Event ends'}</p>
          <p className="mt-1 text-xs text-gray-200">{formatOrderDate(order.endDate, order.endTime)}</p>
        </div>
      </div>

      {children && <div className="mt-3">{children}</div>}
      {actions && <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">{actions}</div>}
    </article>
  );
};
