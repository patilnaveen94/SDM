import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  getOrders,
  markOrderDelivered,
  Order,
  recordOrderPayment,
} from '../store/dataStore';
import { AdminMetricCard } from './AdminMetricCard';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { DailyTasksList, getDailyTasks } from './DailyTasks';
import { RecordPaymentModal } from './RecordPaymentModal';

export const DailyTasksPage: React.FC = () => {
  const [, setRefresh] = useState(0);
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const navigate = useNavigate();
  useBodyScrollLock(Boolean(paymentOrder));
  const reload = () => setRefresh(value => value + 1);
  const handleReceive = (orderId: string) => navigate('/admin/orders', { state: { returnOrderId: orderId } });
  const handleMarkDelivered = (order: Order) => {
    if (!markOrderDelivered(order.id)) {
      window.alert('This booking cannot be marked as delivered before its scheduled start time.');
      return;
    }
    reload();
  };
  const handleRecordPayment = (amount: number): boolean => {
    if (!paymentOrder || !recordOrderPayment(paymentOrder.id, amount)) return false;
    setPaymentOrder(null);
    reload();
    return true;
  };
  const orders = getOrders();
  const tasks = getDailyTasks(orders, {
    onReceive: handleReceive,
    onCollect: setPaymentOrder,
    onMarkDelivered: handleMarkDelivered,
  });
  const deliveries = tasks.filter(task => task.label === 'Delivery today').length;
  const returns = tasks.filter(task => task.label === 'Overdue return' || task.label === 'Return due today').length;
  const collections = tasks.filter(task => task.label === 'Payment collection').length;
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div>
      <AdminPageHeading
        title="Daily tasks"
        action={(
          <>
            <Link to="/admin/calendar" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-blue-300/20 bg-blue-300/[0.06] px-3 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-300/[0.12] dark:text-blue-200">
              <AdminIcon name="calendar" className="h-4 w-4" /> Calendar
            </Link>
            <Link to="/admin/orders" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200/70 bg-white/70 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-200 dark:hover:bg-white/[0.08]">
              <AdminIcon name="orders" className="h-4 w-4" /> Orders
            </Link>
          </>
        )}
      />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{todayLabel}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-gray-500">A clear, actionable list of today's deliveries, returns, and collections.</p>
        </div>
        <span className="admin-badge border border-cyan-300/20 bg-cyan-300/[0.08] text-cyan-800 dark:text-cyan-200">
          {tasks.length} task{tasks.length === 1 ? '' : 's'}
        </span>
      </div>

      <section aria-label="Daily task summary" className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <AdminMetricCard label="Tasks today" value={tasks.length} detail="Action items for today" icon={<AdminIcon name="tasks" className="h-4 w-4" />} tone={tasks.length ? 'primary' : 'success'} />
        <AdminMetricCard label="Deliveries" value={deliveries} detail="Advance bookings to hand off" icon={<AdminIcon name="calendar" className="h-4 w-4" />} tone="info" />
        <AdminMetricCard label="Returns" value={returns} detail="Due today or overdue" icon={<AdminIcon name="orders" className="h-4 w-4" />} tone={returns ? 'warning' : 'success'} />
        <AdminMetricCard label="Collections" value={collections} detail="Returned orders awaiting payment" icon="₹" tone={collections ? 'warning' : 'success'} />
      </section>

      <section aria-labelledby="daily-task-list-heading" className="rounded-2xl border border-slate-200/70 bg-white/60 p-3 dark:border-white/10 dark:bg-white/[0.02] sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 id="daily-task-list-heading" className="text-sm font-bold text-slate-900 dark:text-white">Task list</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-gray-500">Each row includes the customer, order, items, and next action.</p>
          </div>
          <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600 dark:bg-white/[0.06] dark:text-gray-400 sm:inline-flex">
            Grouped by urgency
          </span>
        </div>
        <DailyTasksList tasks={tasks} />
      </section>

      {paymentOrder && (
        <RecordPaymentModal
          order={paymentOrder}
          onClose={() => setPaymentOrder(null)}
          onSave={handleRecordPayment}
        />
      )}
    </div>
  );
};
