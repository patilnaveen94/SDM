import React from 'react';

interface AdminPageHeadingProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const AdminPageHeading: React.FC<AdminPageHeadingProps> = ({ title, subtitle, action }) => (
  <header className="admin-page-heading mb-4 flex min-h-11 flex-wrap items-center justify-between gap-3 sm:mb-5">
    <div className="min-w-0">
      <h1 className="text-xl font-heading font-bold leading-tight text-white">{title}</h1>
      {subtitle && <p className="admin-page-subtitle">{subtitle}</p>}
    </div>
    {action && <div className="admin-page-heading-actions flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
  </header>
);
