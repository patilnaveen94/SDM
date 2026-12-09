import React from 'react';

interface AdminPageHeadingProps {
  title: string;
  action?: React.ReactNode;
}

export const AdminPageHeading: React.FC<AdminPageHeadingProps> = ({ title, action }) => (
  <header className="admin-page-heading mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3 sm:mb-5">
    <h1 className="min-w-0 text-xl font-heading font-bold leading-tight text-white">{title}</h1>
    {action && <div className="admin-page-heading-actions flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
  </header>
);
