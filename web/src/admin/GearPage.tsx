import React, { useEffect, useState } from 'react';
import { useDataVersion } from './useDataVersion';
import { useLocation, useNavigate } from 'react-router-dom';
import { downloadCsv } from '../lib/csv';
import { deleteGearItem, GearItem, getGearInventory, getGearInventoryBreakdown, getOrders } from '../store/dataStore';
import { isOpenOrder } from './activity';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { GearDetailDrawer } from './GearDetailDrawer';
import { emptyGear, GearFormDrawer } from './GearFormDrawer';
import { CATEGORIES, categoryInfo, parseSpec } from './gearMeta';
import { confirmAction, toast } from './ui/feedback';
import { Badge, EmptyState, money, Segmented, Stat } from './ui/kit';

type GearView = 'grid' | 'list';
type GearStatus = 'all' | 'available' | 'booked_out' | 'internal' | 'incomplete';
type GearSort = 'name' | 'price_high' | 'price_low' | 'available';

const VIEW_KEY = 'sdm-admin-gear-view';

export const GearPage: React.FC = () => {
  const [, setRefresh] = useState(0);
  const [view, setView] = useState<GearView>(() => localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState<GearStatus>('all');
  const [sortBy, setSortBy] = useState<GearSort>('name');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<{ editingId: string | null; initial: Omit<GearItem, 'id'> } | null>(null);
  useDataVersion();
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!(location.state as { newGear?: boolean } | null)?.newGear) return;
    setForm({ editingId: null, initial: emptyGear });
    navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);
  const reload = () => setRefresh(value => value + 1);

  const gear = getGearInventory();
  const stock = new Map(getGearInventoryBreakdown().map(item => [item.gear.id, item]));
  const availableOf = (item: GearItem) => stock.get(item.id)?.available ?? 0;
  const matchesStatus = (item: GearItem, value: GearStatus) => {
    if (value === 'available') return item.available && availableOf(item) > 0;
    if (value === 'booked_out') return availableOf(item) === 0;
    if (value === 'internal') return item.publiclyVisible === false;
    if (value === 'incomplete') return !item.description || item.specs.length === 0 || !item.image;
    return true;
  };
  const term = search.trim().toLowerCase();
  const sorters: Record<GearSort, (a: GearItem, b: GearItem) => number> = {
    name: (a, b) => a.name.localeCompare(b.name),
    price_high: (a, b) => b.dailyRate - a.dailyRate,
    price_low: (a, b) => a.dailyRate - b.dailyRate,
    available: (a, b) => availableOf(b) - availableOf(a),
  };
  const visible = gear
    .filter(item => category === 'all' || item.category === category)
    .filter(item => matchesStatus(item, status))
    .filter(item => !term || [item.name, item.brand, item.category, item.serialNumber || '', item.description, ...item.specs].join(' ').toLowerCase().includes(term))
    .sort(sorters[sortBy]);
  const selected = gear.find(item => item.id === selectedId);
  const totalUnits = gear.reduce((sum, item) => sum + item.totalStock, 0);
  const freeUnits = gear.reduce((sum, item) => sum + availableOf(item), 0);

  const changeView = (next: GearView) => {
    localStorage.setItem(VIEW_KEY, next);
    setView(next);
  };

  const remove = async (item: GearItem) => {
    // Orders keep referring to the item until it is returned, so removing it earlier would strand them.
    const openCount = getOrders().filter(order => isOpenOrder(order) && order.items.some(line => line.gearId === item.id)).length;
    if (openCount > 0) {
      toast(`${item.name} is on ${openCount} open order${openCount === 1 ? '' : 's'}. Record the returns first.`, 'danger');
      return;
    }
    if (!await confirmAction({ title: 'Delete this item?', message: `${item.name} will be removed from the catalogue and the website.`, confirmLabel: 'Delete', danger: true })) return;
    deleteGearItem(item.id);
    setSelectedId(null);
    toast('Gear deleted.');
    reload();
  };

  const duplicate = (item: GearItem) => {
    setSelectedId(null);
    setForm({ editingId: null, initial: { ...item, name: `${item.name} (copy)`, serialNumber: '', currentlyRented: 0, available: true } });
  };

  const exportCatalogue = () => downloadCsv('sdm-gear-catalogue.csv', [
    ['Name', 'Brand', 'Category', 'Serial number', 'Daily rate', 'Total units', 'Available', 'Description', 'Specifications'],
    ...visible.map(item => [item.name, item.brand, categoryInfo(item.category).label, item.serialNumber || '', item.dailyRate, item.totalStock, availableOf(item), item.description, item.specs.join('; ')]),
  ]);

  const statusBadge = (item: GearItem) => !item.available
    ? <Badge tone="neutral">Unavailable</Badge>
    : availableOf(item) === 0
      ? <Badge tone="danger">Fully booked</Badge>
      : <Badge tone="success">{availableOf(item)} of {item.totalStock} free</Badge>;

  return (
    <div className="gear-workspace">
      <AdminPageHeading
        title="Gear catalogue"
        subtitle="Equipment, pricing, descriptions and specifications"
        action={(
          <>
            <button type="button" onClick={exportCatalogue} disabled={visible.length === 0}>
              <AdminIcon name="download" className="h-4 w-4" /> Export
            </button>
            <button type="button" className="admin-button-primary" onClick={() => setForm({ editingId: null, initial: emptyGear })}>
              <AdminIcon name="plus" className="h-4 w-4" /> Add gear
            </button>
          </>
        )}
      />

      <div className="ui-stats">
        <Stat label="Models" value={gear.length} hint={`${totalUnits} units`} tone="info" />
        <Stat label="Free now" value={freeUnits} tone="success" />
        <Stat label="Out or reserved" value={Math.max(0, totalUnits - freeUnits)} tone="warning" />
        <Stat label="Listings to complete" value={gear.filter(item => matchesStatus(item, 'incomplete')).length} hint="Missing photo, description or specs" tone="violet" />
      </div>

      <div className="ui-bar">
        <Segmented
          label="Filter by status"
          value={status}
          onChange={setStatus}
          options={([['all', 'All'], ['available', 'Available'], ['booked_out', 'Fully booked'], ['internal', 'Internal'], ['incomplete', 'Incomplete']] as const)
            .map(([value, label]) => ({ value, label, count: gear.filter(item => matchesStatus(item, value)).length }))}
        />
        <Segmented label="Layout" value={view} onChange={changeView} options={[{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }]} />
      </div>
      <div className="admin-toolbar">
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, brand, serial, description or spec" aria-label="Search gear" />
        <select value={category} onChange={event => setCategory(event.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          {CATEGORIES.filter(option => gear.some(item => item.category === option.value)).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <select value={sortBy} onChange={event => setSortBy(event.target.value as GearSort)} aria-label="Sort">
          <option value="name">Name A–Z</option>
          <option value="price_high">Price: high to low</option>
          <option value="price_low">Price: low to high</option>
          <option value="available">Most free units</option>
        </select>
      </div>

      {visible.length === 0 ? (
        <div className="ui-card">
          <EmptyState
            title={gear.length === 0 ? 'Your catalogue is empty' : 'No gear matches'}
            hint={gear.length === 0 ? 'Add your first camera, lens or accessory.' : 'Change the search or filters.'}
          />
        </div>
      ) : view === 'grid' ? (
        <ul className="ui-gear-grid">
          {visible.map(item => (
            <li key={item.id}>
              <button type="button" className="ui-gear-card" onClick={() => setSelectedId(item.id)}>
                <span className="ui-gear-photo">
                  <span aria-hidden="true">{categoryInfo(item.category).emoji}</span>
                  {item.image && <img src={item.image} alt="" loading="lazy" onError={event => { event.currentTarget.style.display = 'none'; }} />}
                </span>
                <span className="ui-gear-body">
                  <span className="ui-gear-kicker">{item.brand || 'Unbranded'} · {categoryInfo(item.category).label}</span>
                  <span className="ui-gear-name">{item.name}</span>
                  <span className="ui-gear-description">{item.description || 'No description yet.'}</span>
                  <span className="ui-gear-specs">
                    {item.specs.slice(0, 3).map(spec => <span key={spec}>{parseSpec(spec).value}</span>)}
                    {item.specs.length > 3 && <span>+{item.specs.length - 3}</span>}
                  </span>
                  <span className="ui-gear-foot">
                    <span className="ui-price">{money(item.dailyRate)}<small> / day</small></span>
                    {statusBadge(item)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="ui-card">
          <table className="admin-table admin-table-stack ui-clickable">
            <thead><tr><th>Item</th><th>Description</th><th>Specifications</th><th className="is-numeric">Rate / day</th><th>Stock</th></tr></thead>
            <tbody>
              {visible.map(item => (
                <tr key={item.id} onClick={() => setSelectedId(item.id)}>
                  <td>
                    <button type="button" className="ui-identity" onClick={event => { event.stopPropagation(); setSelectedId(item.id); }}>
                      <span className="ui-thumb">{item.image ? <img src={item.image} alt="" loading="lazy" /> : categoryInfo(item.category).emoji}</span>
                      <span className="min-w-0">
                        <span className="admin-cell-title">{item.name}</span>
                        <span className="admin-cell-sub">{item.brand} · {categoryInfo(item.category).label}</span>
                      </span>
                    </button>
                  </td>
                  <td data-label="Description"><span className="ui-clamp">{item.description || '—'}</span></td>
                  <td data-label="Specs"><span className="ui-clamp">{item.specs.join(' · ') || '—'}</span></td>
                  <td data-label="Rate / day" className="is-numeric admin-cell-title">{money(item.dailyRate)}</td>
                  <td data-label="Stock">{statusBadge(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <GearDetailDrawer
          key={selected.id}
          gear={selected}
          stock={stock.get(selected.id)}
          onClose={() => setSelectedId(null)}
          onEdit={() => { setSelectedId(null); setForm({ editingId: selected.id, initial: selected }); }}
          onDuplicate={() => duplicate(selected)}
          onDelete={() => void remove(selected)}
        />
      )}
      {form && (
        <GearFormDrawer
          editingId={form.editingId}
          initial={form.initial}
          onClose={() => setForm(null)}
          onSaved={() => { setForm(null); reload(); }}
        />
      )}
    </div>
  );
};
