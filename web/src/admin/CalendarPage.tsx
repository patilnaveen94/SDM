import React from 'react';
import { Link } from 'react-router-dom';
import { getOrders } from '../store/dataStore';
import { AdminCalendar } from './AdminCalendar';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';

export const CalendarPage: React.FC = () => (
  <div>
    <AdminPageHeading
      title="Calendar"
      action={(
        <>
          <Link to="/admin/daily-tasks" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-300/[0.06] px-3 py-2 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-300/[0.12] dark:text-cyan-200">
            <AdminIcon name="tasks" className="h-4 w-4" /> Daily tasks
          </Link>
          <Link to="/admin/orders" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200/70 bg-white/70 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-200 dark:hover:bg-white/[0.08]">
            <AdminIcon name="orders" className="h-4 w-4" /> Orders
          </Link>
        </>
      )}
    />
    <AdminCalendar orders={getOrders()} />
  </div>
);
