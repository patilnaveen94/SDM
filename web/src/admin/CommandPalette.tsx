import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getGearInventory, getOrderBalance, getOrders } from '../store/dataStore';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { AdminIcon, AdminIconName } from './AdminIcon';
import { adminNavGroups } from './adminNavigation';
import { getCustomerDirectory } from './customerDirectory';

interface PaletteResult {
  key: string;
  title: string;
  detail: string;
  icon: AdminIconName;
  path: string;
  state?: unknown;
}

function search(query: string): PaletteResult[] {
  const term = query.trim().toLowerCase();
  const matches = (...values: string[]) => values.join(' ').toLowerCase().includes(term);
  const actions: PaletteResult[] = [
    { key: 'new-order', title: 'Create new order', detail: 'Quick action', icon: 'plus', path: '/admin/orders', state: { newOrder: true } },
    ...adminNavGroups.flatMap(group => group.items.map(item => ({
      key: item.path, title: item.label, detail: group.title, icon: item.icon, path: item.path,
    }))),
  ];
  if (!term) return actions;

  return [
    ...getOrders()
      .filter(order => matches(order.id, order.customerName, order.customerPhone, ...order.items.map(item => item.gearName)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5)
      .map(order => ({
        key: `order-${order.id}`,
        title: `${order.customerName} · #${order.id.slice(-6)}`,
        detail: `Order · ₹${order.totalAmount.toLocaleString('en-IN')}${getOrderBalance(order) > 0 ? ` · ₹${getOrderBalance(order).toLocaleString('en-IN')} due` : ' · paid'}`,
        icon: 'orders' as const,
        path: '/admin/orders',
        state: { search: order.id },
      })),
    ...getCustomerDirectory()
      .filter(customer => matches(customer.name, customer.phone, customer.email))
      .slice(0, 4)
      .map(customer => ({
        key: `customer-${customer.key}`,
        title: customer.name,
        detail: `Customer · ${customer.phone}`,
        icon: 'customers' as const,
        path: '/admin/customers',
        state: { search: customer.phone || customer.name },
      })),
    ...getGearInventory()
      .filter(gear => matches(gear.name, gear.brand, gear.category, gear.serialNumber || ''))
      .slice(0, 4)
      .map(gear => ({
        key: `gear-${gear.id}`,
        title: gear.name,
        detail: `Stock · ${gear.brand} · ${gear.category}`,
        icon: 'inventory' as const,
        path: '/admin/inventory',
        state: { search: gear.name },
      })),
    ...actions.filter(action => matches(action.title, action.detail)),
  ];
}

export const CommandPalette: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const results = search(query);
  useBodyScrollLock(true);

  useEffect(() => {
    document.getElementById(`palette-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const open = (result: PaletteResult) => {
    onClose();
    navigate(result.path, { state: result.state });
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') onClose();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex(index => Math.min(index + 1, results.length - 1));
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(index => Math.max(index - 1, 0));
    }
    if (event.key === 'Enter' && results[activeIndex]) {
      event.preventDefault();
      open(results[activeIndex]);
    }
  };

  return (
    <div className="admin-palette-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Search the workspace" className="admin-palette">
        <div className="admin-palette-input">
          <AdminIcon name="search" className="h-5 w-5" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={results.length ? `palette-option-${activeIndex}` : undefined}
            aria-label="Search orders, customers, gear and pages"
            placeholder="Search orders, customers, gear…"
            value={query}
            onChange={event => { setQuery(event.target.value); setActiveIndex(0); }}
            onKeyDown={handleKeyDown}
          />
          <button type="button" onClick={onClose} aria-label="Close search" className="admin-icon-button">
            <AdminIcon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div id="palette-results" role="listbox" aria-label="Search results" className="admin-palette-results">
          {results.length === 0 && <p className="admin-empty">Nothing matches “{query}”.</p>}
          {results.map((result, index) => (
            <button
              key={result.key}
              id={`palette-option-${index}`}
              type="button"
              role="option"
              aria-selected={index === activeIndex}
              tabIndex={-1}
              onMouseMove={() => setActiveIndex(index)}
              onClick={() => open(result)}
              className="admin-palette-option"
            >
              <AdminIcon name={result.icon} className="h-[18px] w-[18px]" />
              <span className="min-w-0">
                <span className="block truncate">{result.title}</span>
                <small>{result.detail}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
