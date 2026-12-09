import React from 'react';

export type AdminMetricTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'primary';

interface AdminMetricCardProps {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: AdminMetricTone;
  onClick?: () => void;
  actionLabel?: string;
  compact?: boolean;
}

export const AdminMetricCard: React.FC<AdminMetricCardProps> = ({
  label,
  value,
  detail,
  icon,
  tone = 'neutral',
  onClick,
  actionLabel = 'View details',
  compact = false,
}) => {
  const className = `admin-metric-card${compact ? ' admin-metric-card-compact' : ''}${onClick ? ' admin-metric-card-interactive' : ''}`;
  const content = (
    <>
      <div className="admin-metric-card-heading">
        <span className="admin-metric-card-label">{label}</span>
        {icon !== undefined && <span className="admin-metric-card-icon">{icon}</span>}
      </div>
      <span className="admin-metric-card-value">{value}</span>
      {detail !== undefined && <span className="admin-metric-card-detail">{detail}</span>}
      {onClick && <span className="admin-metric-card-action">{actionLabel} ↗</span>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`View details for ${label}`}
        data-tone={tone}
        className={className}
      >
        {content}
      </button>
    );
  }

  return <article data-tone={tone} className={className}>{content}</article>;
};
