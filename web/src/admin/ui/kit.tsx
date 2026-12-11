import React, { useEffect, useId, useRef } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { AdminIcon } from '../AdminIcon';

export type Tone = 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'violet' | 'orange';

export const money = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const fromDateKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const addDays = (key: string, amount: number) => {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + amount);
  return toDateKey(date);
};

export const formatDay = (value: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => {
  if (!value) return '—';
  const date = value.length === 10 ? fromDateKey(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', options);
};

export const formatTime = (value: string) =>
  new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode }> = ({ tone = 'neutral', children }) => (
  <span className="ui-badge" data-tone={tone}>{children}</span>
);

export const Avatar: React.FC<{ name: string; large?: boolean }> = ({ name, large }) => {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';
  const hue = Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6;
  return <span aria-hidden="true" className={`ui-avatar${large ? ' ui-avatar-lg' : ''}`} data-hue={hue}>{initials}</span>;
};

export const EmptyState: React.FC<{ title: string; hint?: string; action?: React.ReactNode }> = ({ title, hint, action }) => (
  <div className="ui-empty">
    <p>{title}</p>
    {hint && <span>{hint}</span>}
    {action}
  </div>
);

export const Card: React.FC<{ title?: React.ReactNode; action?: React.ReactNode; className?: string; flush?: boolean; children: React.ReactNode }> = ({ title, action, className = '', flush, children }) => (
  <section className={`ui-card ${className}`}>
    {(title || action) && (
      <header className="ui-card-header">
        <h2>{title}</h2>
        {action}
      </header>
    )}
    <div className={flush ? undefined : 'ui-card-body'}>{children}</div>
  </section>
);

export const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: string; tone?: Tone }> = ({ label, value, hint, tone = 'neutral' }) => (
  <div className="ui-stat" data-tone={tone}>
    <span>{label}</span>
    <strong>{value}</strong>
    {hint && <small>{hint}</small>}
  </div>
);

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string; count?: number }>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="ui-segmented">
      {options.map(option => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
          {option.count !== undefined && <small>{option.count}</small>}
        </button>
      ))}
    </div>
  );
}

/** Side panel on desktop, bottom sheet on phones. */
export const Drawer: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  footer?: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ title, subtitle, onClose, footer, wide, children }) => {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBodyScrollLock(true);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      // Only the top-most layer reacts to Escape.
      const layers = document.querySelectorAll('[aria-modal="true"]');
      if (event.key === 'Escape' && layers[layers.length - 1] === panelRef.current) closeRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, []);

  return (
    <div className="ui-drawer-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`ui-drawer${wide ? ' ui-drawer-wide' : ''}`}>
        <header className="ui-drawer-header">
          <div className="min-w-0 flex-1">
            <h2 id={titleId}>{title}</h2>
            {subtitle && <div className="ui-drawer-subtitle">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close panel" className="admin-icon-button">
            <AdminIcon name="close" />
          </button>
        </header>
        <div className="ui-drawer-body">{children}</div>
        {footer && <footer className="ui-drawer-footer">{footer}</footer>}
      </section>
    </div>
  );
};
