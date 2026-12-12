import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { PublicSite } from './pages/PublicSite';
import { AdminLogin } from './admin/AdminLogin';
import { AdminLayout } from './admin/AdminLayout';
import { DashboardPage } from './admin/DashboardPage';
import { DailyTasksPage } from './admin/DailyTasksPage';
import { InventoryPage } from './admin/InventoryPage';
import { OrdersPage } from './admin/OrdersPage';
import { UpdatesPage } from './admin/UpdatesPage';
import { MediaPage } from './admin/MediaPage';
import { PartnersPage } from './admin/PartnersPage';
import { TestimonialsPage } from './admin/TestimonialsPage';
import { BillingSettingsPage } from './admin/BillingSettingsPage';

const ReportsPage = lazy(() => import('./admin/ReportsPage').then(module => ({ default: module.ReportsPage })));
const CustomersPage = lazy(() => import('./admin/CustomersPage').then(module => ({ default: module.CustomersPage })));
const PaymentsPage = lazy(() => import('./admin/PaymentsPage').then(module => ({ default: module.PaymentsPage })));
const GearPage = lazy(() => import('./admin/GearPage').then(module => ({ default: module.GearPage })));
const TechniciansPage = lazy(() => import('./admin/TechniciansPage').then(module => ({ default: module.TechniciansPage })));
const CalendarPage = lazy(() => import('./admin/CalendarPage').then(module => ({ default: module.CalendarPage })));

const AdminPwaSetup: React.FC = () => {
  const { pathname } = useLocation();
  const isAdminRoute = /^\/admin(?:\/|$)/.test(pathname);

  useEffect(() => {
    if (!isAdminRoute) return;

    const manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    manifestLink.href = '/admin/manifest.webmanifest';
    manifestLink.dataset.adminPwa = 'true';
    document.head.appendChild(manifestLink);

    const appleIconLink = document.createElement('link');
    appleIconLink.rel = 'apple-touch-icon';
    appleIconLink.href = '/admin/apple-touch-icon.png';
    appleIconLink.dataset.adminPwa = 'true';
    document.head.appendChild(appleIconLink);

    const appleCapability = document.createElement('meta');
    appleCapability.name = 'apple-mobile-web-app-capable';
    appleCapability.content = 'yes';
    appleCapability.dataset.adminPwa = 'true';
    document.head.appendChild(appleCapability);

    const appleTitle = document.createElement('meta');
    appleTitle.name = 'apple-mobile-web-app-title';
    appleTitle.content = 'SDM Admin';
    appleTitle.dataset.adminPwa = 'true';
    document.head.appendChild(appleTitle);

    const appleStatusBar = document.createElement('meta');
    appleStatusBar.name = 'apple-mobile-web-app-status-bar-style';
    appleStatusBar.content = 'default';
    appleStatusBar.dataset.adminPwa = 'true';
    document.head.appendChild(appleStatusBar);

    const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previousThemeColor = themeColor?.content;
    if (themeColor) themeColor.content = document.documentElement.dataset.theme === 'dark' ? '#151a23' : '#ffffff';

    const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const previousViewport = viewport?.content;
    if (viewport && !viewport.content.includes('viewport-fit=cover')) {
      viewport.content = `${viewport.content}, viewport-fit=cover`;
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/admin/sw.js', { scope: '/admin/' })
        .catch(error => console.error('Unable to register the SDM Admin app:', error));
    }

    return () => {
      document.querySelectorAll('[data-admin-pwa="true"]').forEach(element => element.remove());
      if (themeColor && previousThemeColor) themeColor.content = previousThemeColor;
      if (viewport && previousViewport) viewport.content = previousViewport;
    };
  }, [isAdminRoute]);

  return null;
};

const AdminLoginRedirect: React.FC = () => {
  const location = useLocation();
  return <Navigate to={{ pathname: '/admin/login', search: location.search, hash: location.hash }} replace />;
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AdminPwaSetup />
      <Routes>
        {/* Public site */}
        <Route path="/" element={<PublicSite />} />

        {/* Admin routes */}
        <Route path="/admin" element={<AdminLoginRedirect />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route element={<AdminLayout />}>
          <Route path="/admin/dashboard" element={<DashboardPage />} />
          <Route path="/admin/daily-tasks" element={<DailyTasksPage />} />
          <Route path="/admin/calendar" element={<CalendarPage />} />
          <Route path="/admin/gear" element={<GearPage />} />
          <Route path="/admin/inventory" element={<InventoryPage />} />
          <Route path="/admin/orders" element={<OrdersPage />} />
          <Route path="/admin/customers" element={<CustomersPage />} />
          <Route path="/admin/technicians" element={<TechniciansPage />} />
          <Route path="/admin/payments" element={<PaymentsPage />} />
          <Route path="/admin/reports" element={<ReportsPage />} />
          <Route path="/admin/updates" element={<UpdatesPage />} />
          <Route path="/admin/media" element={<MediaPage />} />
          <Route path="/admin/testimonials" element={<TestimonialsPage />} />
          <Route path="/admin/partners" element={<PartnersPage />} />
          <Route path="/admin/billing" element={<BillingSettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
