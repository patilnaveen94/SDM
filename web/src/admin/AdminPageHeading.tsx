import React from 'react';
import { AdminIcon, AdminIconName } from './AdminIcon';

interface AdminPageHeadingProps {
  icon: AdminIconName;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const AdminPageHeading: React.FC<AdminPageHeadingProps> = ({ icon, title, description, action }) => (
  <header className="admin-page-heading mb-5 flex flex-col gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.05] to-white/[0.015] p-4 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:p-5">
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-300/15 bg-cyan-300/10 text-cyan-200">
        <AdminIcon name={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-cyan-300">Admin workspace</p>
        <h1 className="mt-0.5 truncate text-xl font-heading font-bold leading-tight text-white sm:text-2xl">{title}</h1>
        <p className="mt-1 text-xs leading-5 text-gray-400">{description}</p>
      </div>
    </div>
    {action && <div className="admin-page-heading-actions flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">{action}</div>}
  </header>
);
