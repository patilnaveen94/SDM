import React, { useEffect, useState } from 'react';
import { useDataVersion } from './useDataVersion';
import { useLocation, useNavigate } from 'react-router-dom';
import { downloadCsv } from '../lib/csv';
import { AdminIcon } from './AdminIcon';
import { getGearInventoryBreakdown, getOrders, isFutureOrderStart } from '../store/dataStore';
import { AdminPageHeading } from './AdminPageHeading';
import { AdminMetricCard } from './AdminMetricCard';

type InventoryFilter = 'all' | 'available' | 'out' | 'blocked' | 'upcoming' | 'missing';

export const InventoryPage: React.FC = () => {
  const [filter, setFilter] = useState<InventoryFilter>('all');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const state = location.state as { search?: string } | null;
    if (state?.search === undefined) return;
    setSearch(state.search);
    setCategory('all');
    setFilter('all');
    navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);
  const inventory = getGearInventoryBreakdown();
  const categories = Array.from(new Set(inventory.map(item => item.gear.category))).sort();
  const categoryLabel = (value: string) => value.replace(/_/g, ' ').replace(/^./, first => first.toUpperCase());
  useDataVersion();
  const allOrders = getOrders();
  const orders = allOrders.filter(order => order.type === 'rental' && order.status === 'active' && isFutureOrderStart(order));
  const missingOrders = allOrders.filter(order => order.type === 'rental' && (order.status === 'returned_pending_payment' || order.status === 'settled') && (order.missingItems?.length || 0) > 0);
  const totals = inventory.reduce((summary, item) => ({
    available: summary.available + item.available,
    out: summary.out + item.out,
    blocked: summary.blocked + item.blocked,
    upcoming: summary.upcoming + item.upcoming,
    missing: summary.missing + item.missing,
  }), { available: 0, out: 0, blocked: 0, upcoming: 0, missing: 0 });

  const term = search.trim().toLowerCase();
  const filteredInventory = inventory.filter(item => {
    if (category !== 'all' && item.gear.category !== category) return false;
    if (term && !`${item.gear.name} ${item.gear.brand} ${item.gear.serialNumber || ''}`.toLowerCase().includes(term)) return false;
    if (filter === 'available') return item.available > 0;
    if (filter === 'out') return item.out > 0;
    if (filter === 'blocked') return item.blocked > 0;
    if (filter === 'upcoming') return item.upcoming > 0;
    if (filter === 'missing') return item.missing > 0;
    return true;
  });

  const filterOptions: { key: InventoryFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All gear', count: inventory.length },
    { key: 'available', label: 'Available', count: totals.available },
    { key: 'out', label: 'Currently out', count: totals.out },
    { key: 'missing', label: 'Missing / written off', count: totals.missing },
    { key: 'blocked', label: 'Reserved today', count: totals.blocked },
    { key: 'upcoming', label: 'Booked ahead', count: totals.upcoming },
  ];

  const exportStock = () => downloadCsv('sdm-stock-levels.csv', [
    ['Gear', 'Brand', 'Category', 'Serial number', 'Total', 'Available', 'Out', 'Reserved today', 'Booked ahead', 'Missing', 'Daily rate'],
    ...filteredInventory.map(({ gear, available, out, blocked, upcoming, missing }) => [
      gear.name, gear.brand, gear.category, gear.serialNumber || '', gear.totalStock, available, out, blocked, upcoming, missing, gear.dailyRate,
    ]),
  ]);

  return (
    <div>
      <AdminPageHeading
        title="Stock levels"
        subtitle="Availability, reservations and missing units"
        action={(
          <button type="button" onClick={exportStock} disabled={filteredInventory.length === 0}>
            <AdminIcon name="download" className="h-4 w-4" /> Export CSV
          </button>
        )}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <AdminMetricCard label="Available now" value={totals.available} detail="Free to hand over today" tone="success" />
        <AdminMetricCard label="Currently out" value={totals.out} detail="Units with customers" tone="warning" />
        <AdminMetricCard label="Missing / written off" value={totals.missing} detail="Units requiring follow-up" tone="danger" />
        <AdminMetricCard label="Booked ahead" value={totals.upcoming} detail="Free until their pick-up day" tone="info" />
      </div>

      <div className="admin-toolbar">
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search gear, brand or serial number" aria-label="Search stock" />
        <select value={category} onChange={event => setCategory(event.target.value)} aria-label="Filter by category">
          <option value="all">All categories</option>
          {categories.map(value => <option key={value} value={value}>{categoryLabel(value)}</option>)}
        </select>
      </div>

      <div className="admin-chip-row">
        {filterOptions.map(option => (
          <button
            key={option.key}
            onClick={() => setFilter(option.key)}
            type="button"
            aria-pressed={filter === option.key}
            className="admin-filter-button"
          >
            {option.label} ({option.count})
          </button>
        ))}
      </div>

      {filteredInventory.length === 0 ? (
        <div className="text-center py-16 text-gray-500">No gear matches this inventory view.</div>
      ) : (
        <div className="admin-record-list">
          {filteredInventory.map(({ gear, available, out, blocked, upcoming, missing }) => {
            const futureReservations = orders.flatMap(order => {
              const quantity = order.items
                .filter(item => item.gearId === gear.id)
                .reduce((sum, item) => sum + item.quantity, 0);
              return quantity > 0 ? [{ order, quantity }] : [];
            });

            return (
              <article key={gear.id} className="admin-record-card rounded-xl p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-white font-semibold">{gear.name}</h2>
                    <p className="text-gray-500 text-xs mt-1">{gear.brand} · {gear.category} · {gear.totalStock} total units{gear.serialNumber ? ` · S/N ${gear.serialNumber}` : ''}</p>
                  </div>
                  <div className="grid shrink-0 grid-cols-5 gap-3 text-center sm:gap-6">
                    <div><p className="text-green-400 font-bold">{available}</p><p className="text-[10px] text-gray-500">Available</p></div>
                    <div><p className="text-orange-400 font-bold">{out}</p><p className="text-[10px] text-gray-500">Out</p></div>
                    <div><p className="text-blue-400 font-bold">{blocked}</p><p className="text-[10px] text-gray-500">Today</p></div>
                    <div><p className="text-blue-400 font-bold">{upcoming}</p><p className="text-[10px] text-gray-500">Ahead</p></div>
                    <div><p className="text-red-400 font-bold">{missing}</p><p className="text-[10px] text-gray-500">Missing</p></div>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className="admin-meter flex-1" aria-hidden="true">
                    <span style={{ width: `${gear.totalStock ? Math.min(100, ((out + blocked) / gear.totalStock) * 100) : 0}%` }} />
                  </div>
                  <span className="text-[11px] text-gray-500">
                    {gear.totalStock ? Math.min(100, Math.round(((out + blocked) / gear.totalStock) * 100)) : 0}% committed
                  </span>
                </div>
                {futureReservations.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-white/5">
                    <p className="text-[10px] uppercase tracking-wider text-blue-300 font-bold mb-2">Upcoming reservations</p>
                    <div className="space-y-1">
                      {futureReservations.map(({ order, quantity }) => (
                        <p key={order.id} className="text-xs text-gray-400">
                          {order.startDate} – {order.endDate} · {quantity} unit{quantity === 1 ? '' : 's'} · {order.customerName}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
                {missingOrders.some(order => order.missingItems?.some(item => item.gearId === gear.id)) && (
                  <div className="mt-4 border-t border-red-500/10 pt-3">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-red-300">Missing / written-off unit history</p>
                    <div className="space-y-1">
                      {missingOrders.flatMap(order => (order.missingItems || [])
                        .filter(item => item.gearId === gear.id)
                        .map(item => (
                          <p key={`${order.id}-${item.gearId}`} className="text-xs text-gray-400">
                            {item.quantity} unit{item.quantity === 1 ? '' : 's'} · {order.customerName} · Order {order.id} · {order.endDate}
                            {order.missingNote && ` · ${order.missingNote}`}
                          </p>
                        )))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
