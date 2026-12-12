import React, { Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  adminLogout,
  getGearInventoryBreakdown,
  getOrders,
  getOverdueOrders,
  getPendingDeliveryOrders,
  getPendingPaymentOrders,
  getQuoteRequests,
  isAdminLoggedIn,
  isOnlineInquiry,
} from '../store/dataStore';
import { ThemeToggle } from '../components/ThemeToggle';
import { hasLegacyStateBackup, importLegacyStateBackup } from '../store/backend';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { AdminInstallButton } from './AdminInstallButton';
import { AdminIcon, type AdminIconName } from './AdminIcon';
import { AttentionBar } from './AttentionBar';
import { getAttention } from './attention';
import { adminNavGroups } from './adminNavigation';
import { CommandPalette } from './CommandPalette';
import { ErrorBoundary } from './ErrorBoundary';
import { SyncStatusButton } from './SyncStatusButton';
import { FeedbackHost } from './ui/feedback';
import { addDays } from './ui/kit';
import './admin.css';
import './enterprise.css';

const COLLAPSE_KEY = 'sdm-admin-nav-collapsed';

function getAlerts() {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const orders = (orderFilter: string) => ({ path: '/admin/orders', state: { orderFilter } as unknown });
  const alerts: { label: string; hint: string; icon: AdminIconName; tone: string; count: number; path: string; state: unknown }[] = [
    { label: 'Overdue returns', hint: 'Call the customer or receive the gear', icon: 'calendar', tone: 'danger', count: getOverdueOrders().length, ...orders('overdue') },
    { label: 'Deliveries today', hint: 'Keep the gear ready to hand over', icon: 'tasks', tone: 'primary', count: getPendingDeliveryOrders().filter(order => order.startDate === today).length, ...orders('starting_today') },
    { label: 'Payments to collect', hint: 'Orders with a balance to follow up', icon: 'payments', tone: 'violet', count: getPendingPaymentOrders().length, ...orders('payments') },
    {
      label: 'Events this week needing crew',
      hint: 'Assign people or chase their confirmation',
      icon: 'squad',
      tone: 'warning',
      count: getOrders().filter(order => order.type === 'event_booking' && order.status !== 'settled'
        && order.startDate >= today && order.startDate <= addDays(today, 7)
        && (!order.squad?.some(member => member.status !== 'declined') || order.squad.some(member => member.status === 'assigned' || member.status === 'notified'))).length,
      ...orders('all'),
    },
    {
      label: 'Open online enquiries',
      hint: 'Convert to an order or send a quote',
      icon: 'testimonials',
      tone: 'info',
      count: getQuoteRequests().filter(request => isOnlineInquiry(request) && !request.convertedOrderId && request.status !== 'closed').length,
      path: '/admin/dashboard',
      state: null,
    },
    {
      label: 'Gear with no units available',
      hint: 'Check stock before taking bookings',
      icon: 'inventory',
      tone: 'warning',
      count: getGearInventoryBreakdown().filter(item => item.available === 0).length,
      path: '/admin/inventory',
      state: null,
    },
  ];
  return alerts.filter(alert => alert.count > 0);
}

export const AdminLayout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === 'true');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [, setDataVersion] = useState(0);
  const [legacyBackupAvailable, setLegacyBackupAvailable] = useState(hasLegacyStateBackup());
  const [actionError, setActionError] = useState('');
  useBodyScrollLock(drawerOpen);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    const refresh = () => setDataVersion(version => version + 1);
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        // Searching can navigate away, so never open it over a dialog that may hold unsaved input.
        const dialog = document.querySelector('[aria-modal="true"], .mobile-document-backdrop');
        setPaletteOpen(open => !open && !dialog);
      }
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        setAlertsOpen(false);
      }
    };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('sdm:data-change', refresh);
    window.addEventListener('sdm:sync', refresh);
    window.addEventListener('storage', refresh);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('sdm:data-change', refresh);
      window.removeEventListener('sdm:sync', refresh);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
    setAlertsOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  if (!isAdminLoggedIn()) {
    return <Navigate to="/admin/login" replace />;
  }

  const alerts = getAlerts();
  const alertTotal = alerts.reduce((sum, alert) => sum + alert.count, 0);
  const attention = getAttention(getOrders());
  const todayCount = attention.count.handover + attention.count.dueToday + attention.count.overdue;
  const navBadges: Record<string, { count: number; tone: string; label: string }> = {
    '/admin/daily-tasks': { count: todayCount, tone: 'primary', label: 'to do today' },
    '/admin/orders': { count: attention.count.overdue + attention.count.partial + attention.count.missing, tone: 'danger', label: 'overdue, missing or part returned' },
    '/admin/payments': { count: attention.count.payment, tone: 'violet', label: 'payments pending' },
  };

  const toggleCollapsed = () => {
    localStorage.setItem(COLLAPSE_KEY, String(!collapsed));
    setCollapsed(!collapsed);
  };
  const handleLogout = async () => {
    try {
      await adminLogout();
      navigate('/admin/login');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to sign out.');
    }
  };
  const handleLegacyImport = async () => {
    if (!window.confirm('Import the records saved in this browser into the empty Supabase database? This cannot be undone.')) return;
    try {
      await importLegacyStateBackup();
      setLegacyBackupAvailable(false);
      window.location.reload();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to import the browser backup.');
    }
  };

  return (
    <div className="admin-shell" data-collapsed={collapsed}>
      <aside id="admin-navigation" className="admin-sidebar" data-open={drawerOpen}>
        <div className="admin-brand">
          <span className="admin-brand-mark">S</span>
          <div className="admin-brand-text">
            <p className="admin-brand-name">SDM Admin</p>
            <p className="admin-brand-sub">Rentals &amp; billing</p>
          </div>
        </div>
        <nav aria-label="Admin sections" className="admin-nav">
          {adminNavGroups.map(group => (
            <div key={group.title}>
              <p className="admin-nav-group">{group.title}</p>
              {group.items.map(item => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  title={collapsed ? item.label : undefined}
                  aria-label={item.label}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) => `admin-nav-link${isActive && item.path !== '/' ? ' admin-nav-active' : ''}`}
                >
                  <AdminIcon name={item.icon} className="h-[18px] w-[18px]" />
                  <span className="admin-nav-label">{item.label}</span>
                  {navBadges[item.path]?.count > 0 && (
                    <span className="admin-nav-count" data-badge={navBadges[item.path].tone} title={`${navBadges[item.path].count} ${navBadges[item.path].label}`}>{navBadges[item.path].count}</span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
          {legacyBackupAvailable && (
            <div className="admin-nav-label mt-4 rounded-xl border border-amber-400/20 bg-amber-500/5 p-3">
              <p className="text-xs font-semibold text-amber-300">Browser data backup found</p>
              <p className="mt-1 text-[11px] leading-relaxed text-gray-400">The Supabase database is empty. Import the old records from this device before continuing.</p>
              <button type="button" onClick={handleLegacyImport} className="admin-button mt-2 w-full">Import browser data</button>
            </div>
          )}
        </nav>
        <div className="admin-sidebar-footer">
          <button type="button" onClick={toggleCollapsed} aria-pressed={collapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="admin-nav-link !hidden w-full lg:!flex">
            <AdminIcon name="collapse" className="h-[18px] w-[18px]" />
            <span className="admin-nav-label">Collapse</span>
          </button>
          <button type="button" onClick={handleLogout} aria-label="Sign out" className="admin-nav-link w-full">
            <AdminIcon name="logout" className="h-[18px] w-[18px]" />
            <span className="admin-nav-label">Sign out</span>
          </button>
        </div>
      </aside>

      {drawerOpen && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setDrawerOpen(false)} />}

      <header className="admin-topbar">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation"
          aria-controls="admin-navigation"
          aria-expanded={drawerOpen}
          className="admin-icon-button lg:!hidden"
        >
          <AdminIcon name="menu" />
        </button>
        <button type="button" onClick={() => setPaletteOpen(true)} className="admin-search-trigger">
          <AdminIcon name="search" className="h-4 w-4" />
          <span>Search…</span>
          <kbd className="admin-kbd">Ctrl K</kbd>
        </button>
        <div className="ml-auto flex items-center gap-1">
          <Link to="/admin/orders" state={{ newOrder: true }} className="admin-button admin-button-primary !hidden lg:!inline-flex">
            <AdminIcon name="plus" className="h-4 w-4" /> New order
          </Link>
          <div className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen(open => !open)}
              aria-label={`Alerts: ${alertTotal}`}
              aria-expanded={alertsOpen}
              className="admin-icon-button"
            >
              <AdminIcon name="bell" />
              {alertTotal > 0 && <span className="admin-dot">{alertTotal > 99 ? '99+' : alertTotal}</span>}
            </button>
            {alertsOpen && (
              <>
                <div className="admin-notify-backdrop" onClick={() => setAlertsOpen(false)} />
                <section className="admin-notify" aria-label="Notifications">
                  <header>
                    <div>
                      <h2>Notifications</h2>
                      <p>{alerts.length ? `${alerts.length} ${alerts.length === 1 ? 'thing needs' : 'things need'} your attention` : 'Nothing waiting'}</p>
                    </div>
                    <button type="button" className="admin-icon-button" onClick={() => setAlertsOpen(false)} aria-label="Close notifications">✕</button>
                  </header>
                  {alerts.length === 0 && (
                    <div className="admin-notify-empty">
                      <span aria-hidden="true">✓</span>
                      <p>You're all caught up.</p>
                    </div>
                  )}
                  <ul>
                    {alerts.map(alert => (
                      <li key={alert.label}>
                        <Link to={alert.path} state={alert.state} onClick={() => setAlertsOpen(false)} className="admin-notify-item" data-tone={alert.tone}>
                          <span className="admin-notify-icon"><AdminIcon name={alert.icon} className="h-[18px] w-[18px]" /></span>
                          <span className="admin-notify-text">
                            <strong>{alert.label}</strong>
                            <small>{alert.hint}</small>
                          </span>
                          <span className="admin-notify-count">{alert.count}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            )}
          </div>
          <SyncStatusButton />
          <ThemeToggle compact />
        </div>
      </header>

      <main className="admin-content">
        {!online && (
          <p role="status" className="admin-offline-banner">
            You're offline. Changes made now will not be saved to the server — reconnect before editing.
          </p>
        )}
        {actionError && <p role="alert" className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{actionError}</p>}
        <AdminInstallButton />
        <AttentionBar hidden={['/admin/dashboard', '/admin/daily-tasks', '/admin/orders'].includes(location.pathname)} />
        <div key={location.pathname} className="admin-page-transition">
          <ErrorBoundary>
            <Suspense fallback={<p role="status" className="admin-empty">Loading…</p>}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      <nav aria-label="Quick admin navigation" className="admin-bottom-nav">
        <NavLink to="/admin/dashboard" className="admin-bottom-link">
          <AdminIcon name="dashboard" /> Home
        </NavLink>
        <NavLink to="/admin/orders" className="admin-bottom-link">
          <AdminIcon name="orders" /> Orders
        </NavLink>
        <Link to="/admin/orders" state={{ newOrder: true }} aria-label="New order" className="admin-bottom-link admin-bottom-create">
          <span><AdminIcon name="plus" /></span>
        </Link>
        <NavLink to="/admin/daily-tasks" className="admin-bottom-link">
          <AdminIcon name="tasks" /> Today
          {todayCount > 0 && <span className="admin-dot">{todayCount}</span>}
        </NavLink>
        <button type="button" onClick={() => setDrawerOpen(true)} aria-controls="admin-navigation" aria-expanded={drawerOpen} className="admin-bottom-link">
          <AdminIcon name="menu" /> More
        </button>
      </nav>

      <FeedbackHost />
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
};
