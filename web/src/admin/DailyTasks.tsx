import React from 'react';
import {
  getOutstandingOrderItems,
  getOrderBalance,
  isFutureOrderStart,
  isOrderReturnOverdue,
  Order,
} from '../store/dataStore';

export type DailyTaskTone = 'danger' | 'info' | 'warning' | 'primary';

export interface DailyTask {
  id: string;
  order: Order;
  label: string;
  detail: string;
  actionLabel: string;
  tone: DailyTaskTone;
  disabled: boolean;
  onAction: () => void;
}

interface DailyTaskActions {
  onReceive: (orderId: string) => void;
  onCollect: (order: Order) => void;
  onMarkDelivered: (order: Order) => void;
}

const taskButtonStyles: Record<DailyTaskTone, string> = {
  danger: 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-300/20 dark:bg-rose-300/[0.08] dark:text-rose-200 dark:hover:bg-rose-300/[0.14]',
  info: 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-300/20 dark:bg-blue-300/[0.08] dark:text-blue-200 dark:hover:bg-blue-300/[0.14]',
  warning: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-300/20 dark:bg-amber-300/[0.08] dark:text-amber-200 dark:hover:bg-amber-300/[0.14]',
  primary: 'border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 dark:border-violet-300/20 dark:bg-violet-300/[0.08] dark:text-violet-200 dark:hover:bg-violet-300/[0.14]',
};

export function getDailyTasks(orders: Order[], actions: DailyTaskActions, now = new Date()): DailyTask[] {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const overdueOrders = orders.filter(order =>
    order.type === 'rental'
    && order.deliveryStatus !== 'pending'
    && (order.status === 'active' || order.status === 'partially_returned' || order.status === 'overdue')
    && (order.status === 'overdue' || isOrderReturnOverdue(order, now)),
  );
  const overdueOrderIds = new Set(overdueOrders.map(order => order.id));
  const deliveryToday = orders.filter(order =>
    order.type === 'rental'
    && order.status === 'active'
    && order.deliveryStatus === 'pending'
    && order.startDate === today,
  );
  const receiveToday = orders.filter(order =>
    order.type === 'rental'
    && order.deliveryStatus !== 'pending'
    && order.endDate === today
    && (order.status === 'active' || order.status === 'partially_returned')
    && !overdueOrderIds.has(order.id),
  );
  const pendingPayments = orders.filter(order => order.status === 'returned_pending_payment');

  return [
    ...overdueOrders.map(order => ({
      id: `overdue-${order.id}`,
      order,
      label: 'Overdue return',
      detail: `${getOutstandingOrderItems(order).map(item => `${item.gearName} ×${item.quantity}`).join(', ')} · Due ${order.endDate}${order.endTime ? ` ${order.endTime}` : ''}`,
      actionLabel: 'Record return',
      tone: 'danger' as const,
      disabled: false,
      onAction: () => actions.onReceive(order.id),
    })),
    ...deliveryToday.map(order => ({
      id: `delivery-${order.id}`,
      order,
      label: 'Delivery today',
      detail: `${order.items.map(item => `${item.gearName} ×${item.quantity}`).join(', ')} · ${order.startTime || 'Scheduled today'}`,
      actionLabel: isFutureOrderStart(order, now) ? `Scheduled ${order.startTime || ''}` : 'Mark delivered',
      tone: 'info' as const,
      disabled: isFutureOrderStart(order, now),
      onAction: () => actions.onMarkDelivered(order),
    })),
    ...receiveToday.map(order => ({
      id: `return-${order.id}`,
      order,
      label: 'Return due today',
      detail: `${getOutstandingOrderItems(order).map(item => `${item.gearName} ×${item.quantity}`).join(', ')} · Due ${order.endTime || 'today'}`,
      actionLabel: 'Record return',
      tone: 'warning' as const,
      disabled: false,
      onAction: () => actions.onReceive(order.id),
    })),
    ...pendingPayments.map(order => ({
      id: `payment-${order.id}`,
      order,
      label: 'Payment collection',
      detail: `${order.items.map(item => `${item.gearName} ×${item.quantity}`).join(', ')} · ₹${getOrderBalance(order).toLocaleString('en-IN')} due`,
      actionLabel: 'Record payment',
      tone: 'primary' as const,
      disabled: false,
      onAction: () => actions.onCollect(order),
    })),
  ];
}

interface DailyTasksListProps {
  tasks: DailyTask[];
  emptyMessage?: string;
}

export const DailyTasksList: React.FC<DailyTasksListProps> = ({
  tasks,
  emptyMessage = 'No deliveries, returns, overdue items, or collections need action today.',
}) => (
  <div className="overflow-hidden rounded-xl border border-slate-200/70 bg-white/70 dark:border-white/10 dark:bg-white/[0.025]">
    {tasks.length === 0 ? (
      <p className="px-4 py-5 text-sm text-slate-500 dark:text-gray-500">{emptyMessage}</p>
    ) : tasks.map(task => (
      <div key={task.id} className="flex min-w-0 items-center gap-3 border-b border-slate-200/70 px-3 py-3 last:border-b-0 dark:border-white/[0.06] sm:px-4">
        <span className={`shrink-0 rounded-md border px-2 py-1 text-[10px] font-bold ${taskButtonStyles[task.tone]}`}>
          {task.label}
        </span>
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-0.5 sm:grid-cols-[minmax(10rem,0.8fr)_minmax(0,1.8fr)] sm:items-center sm:gap-3">
          <span className="truncate text-xs font-semibold text-slate-900 dark:text-white" title={`${task.order.customerName} · Order ${task.order.id}`}>
            {task.order.customerName} · #{task.order.id.slice(-6)}
          </span>
          <span className="truncate text-[11px] text-slate-600 dark:text-gray-400" title={task.detail}>{task.detail}</span>
        </div>
        <button
          type="button"
          onClick={task.onAction}
          disabled={task.disabled}
          className={`shrink-0 rounded-lg border px-2.5 py-2 text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-60 sm:text-xs ${taskButtonStyles[task.tone]}`}
        >
          {task.actionLabel}
        </button>
      </div>
    ))}
  </div>
);
