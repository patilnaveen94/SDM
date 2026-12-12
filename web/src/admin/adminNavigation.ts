import { AdminIconName } from './AdminIcon';

export interface AdminNavItem {
  label: string;
  path: string;
  icon: AdminIconName;
}

export const adminNavGroups: { title: string; items: AdminNavItem[] }[] = [
  {
    title: 'Operations',
    items: [
      { label: 'Dashboard', path: '/admin/dashboard', icon: 'dashboard' },
      { label: 'Daily Activity', path: '/admin/daily-tasks', icon: 'tasks' },
      { label: 'Orders', path: '/admin/orders', icon: 'orders' },
      { label: 'Calendar', path: '/admin/calendar', icon: 'calendar' },
      { label: 'Customers', path: '/admin/customers', icon: 'customers' },
      { label: 'Technicians', path: '/admin/technicians', icon: 'squad' },
    ],
  },
  {
    title: 'Inventory',
    items: [
      { label: 'Stock Levels', path: '/admin/inventory', icon: 'inventory' },
      { label: 'Gear Catalogue', path: '/admin/gear', icon: 'gear' },
    ],
  },
  {
    title: 'Finance',
    items: [
      { label: 'Payments', path: '/admin/payments', icon: 'payments' },
      { label: 'Reports', path: '/admin/reports', icon: 'reports' },
      { label: 'Settings & Billing', path: '/admin/billing', icon: 'billing' },
    ],
  },
  {
    title: 'Website',
    items: [
      { label: 'Updates', path: '/admin/updates', icon: 'updates' },
      { label: 'Testimonials', path: '/admin/testimonials', icon: 'testimonials' },
      { label: 'Media', path: '/admin/media', icon: 'media' },
      { label: 'Partners', path: '/admin/partners', icon: 'partners' },
      { label: 'View Site', path: '/', icon: 'site' },
    ],
  },
];
