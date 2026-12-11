import React, { useEffect, useState } from 'react';
import { useDataVersion } from './useDataVersion';
import { useLocation, useNavigate } from 'react-router-dom';
import { downloadCsv } from '../lib/csv';
import { getCustomerProfiles, getOrders, saveCustomerProfile } from '../store/dataStore';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { CustomerProfileDrawer } from './CustomerProfileDrawer';
import { CustomerSummary, customerTags, getCustomerDirectory } from './customerDirectory';
import { OrderDetailDrawer } from './OrderDetailDrawer';
import { toast } from './ui/feedback';
import { Avatar, Badge, Drawer, EmptyState, formatDay, money, Segmented, Stat } from './ui/kit';

type CustomerSort = 'recent' | 'billed' | 'outstanding' | 'name';
type CustomerFilter = 'all' | 'balance' | 'repeat';

const sorters: Record<CustomerSort, (a: CustomerSummary, b: CustomerSummary) => number> = {
  recent: (a, b) => b.lastOrderAt.localeCompare(a.lastOrderAt),
  billed: (a, b) => b.billed - a.billed,
  outstanding: (a, b) => b.outstanding - a.outstanding,
  name: (a, b) => a.name.localeCompare(b.name),
};

const AddCustomerDrawer: React.FC<{ onClose: () => void; onSaved: (key: string) => void }> = ({ onClose, onSaved }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (!name.trim() || digits.length < 8) {
      setError('Enter a name and a phone number with at least 8 digits.');
      return;
    }
    if (getCustomerProfiles().some(profile => profile.phone === phone.trim())) {
      setError('A customer with this phone number is already saved.');
      return;
    }
    saveCustomerProfile({ name: name.trim(), phone: phone.trim(), email: email.trim() });
    toast('Customer added.');
    onSaved(phone.trim());
  };

  return (
    <Drawer title="Add customer" onClose={onClose}>
      <form onSubmit={save} className="ui-form">
        <label className="ui-form-wide">Name<input required value={name} onChange={event => setName(event.target.value)} /></label>
        <label className="ui-form-wide">Phone<input required type="tel" value={phone} onChange={event => setPhone(event.target.value)} /></label>
        <label className="ui-form-wide">Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
        {error && <p role="alert" className="ui-form-wide ui-error">{error}</p>}
        <button type="submit" className="admin-button admin-button-primary ui-form-wide">Save customer</button>
      </form>
    </Drawer>
  );
};

export const CustomersPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<CustomerSort>('recent');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [, setRefresh] = useState(0);
  useDataVersion();
  const reload = () => setRefresh(value => value + 1);

  useEffect(() => {
    const state = location.state as { search?: string } | null;
    if (state?.search === undefined) return;
    setSearch(state.search);
    setFilter('all');
    navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  const customers = getCustomerDirectory();
  const term = search.trim().toLowerCase();
  const matchesFilter = (customer: CustomerSummary, value: CustomerFilter) =>
    value === 'all' || (value === 'balance' ? customer.outstanding > 0 : customer.orders.length > 1);
  const visible = customers
    .filter(customer => matchesFilter(customer, filter))
    .filter(customer => !term || `${customer.name} ${customer.phone} ${customer.email}`.toLowerCase().includes(term))
    .sort(sorters[sortBy]);
  const outstanding = customers.reduce((sum, customer) => sum + customer.outstanding, 0);
  const billed = customers.reduce((sum, customer) => sum + customer.billed, 0);
  const openCustomer = customers.find(customer => customer.key === openKey);
  const openOrder = getOrders().find(order => order.id === openOrderId);

  const exportCustomers = () => downloadCsv('sdm-customers.csv', [
    ['Name', 'Phone', 'Email', 'Orders', 'Total billed', 'Collected', 'Outstanding', 'Last order'],
    ...visible.map(customer => [
      customer.name, customer.phone, customer.email, customer.orders.length,
      customer.billed, customer.collected, customer.outstanding, customer.lastOrderAt.slice(0, 10),
    ]),
  ]);

  return (
    <div>
      <AdminPageHeading
        title="Customers"
        subtitle="Profiles, order history and balances"
        action={(
          <>
            <button type="button" onClick={exportCustomers} disabled={visible.length === 0}>
              <AdminIcon name="download" className="h-4 w-4" /> Export
            </button>
            <button type="button" className="admin-button-primary" onClick={() => setAdding(true)}>
              <AdminIcon name="plus" className="h-4 w-4" /> Add customer
            </button>
          </>
        )}
      />

      <div className="ui-stats">
        <Stat label="Customers" value={customers.length} tone="info" />
        <Stat label="Repeat customers" value={customers.filter(customer => customer.orders.length > 1).length} hint="Two or more orders" tone="success" />
        <Stat label="Lifetime billed" value={money(billed)} tone="primary" />
        <Stat label="Outstanding" value={money(outstanding)} tone={outstanding > 0 ? 'warning' : 'success'} />
      </div>

      <div className="ui-bar">
        <Segmented
          label="Filter customers"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All', count: customers.length },
            { value: 'balance', label: 'With balance', count: customers.filter(customer => matchesFilter(customer, 'balance')).length },
            { value: 'repeat', label: 'Repeat', count: customers.filter(customer => matchesFilter(customer, 'repeat')).length },
          ]}
        />
      </div>
      <div className="admin-toolbar">
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, phone or email" aria-label="Search customers" />
        <select value={sortBy} onChange={event => setSortBy(event.target.value as CustomerSort)} aria-label="Sort customers">
          <option value="recent">Most recent</option>
          <option value="billed">Highest billed</option>
          <option value="outstanding">Highest balance</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>

      <div className="ui-card">
        {visible.length === 0 ? (
          <EmptyState title={customers.length === 0 ? 'No customers yet' : 'No customers match'} hint={customers.length === 0 ? 'Add one, or create an order.' : 'Try a different search or filter.'} />
        ) : (
          <table className="admin-table admin-table-stack ui-clickable">
            <thead>
              <tr><th>Customer</th><th>Status</th><th className="is-numeric">Orders</th><th className="is-numeric">Billed</th><th className="is-numeric">Balance</th><th>Last order</th></tr>
            </thead>
            <tbody>
              {visible.map(customer => (
                <tr key={customer.key} onClick={() => setOpenKey(customer.key)}>
                  <td>
                    <button type="button" className="ui-identity" onClick={event => { event.stopPropagation(); setOpenKey(customer.key); }}>
                      <Avatar name={customer.name} />
                      <span className="min-w-0">
                        <span className="admin-cell-title">{customer.name}</span>
                        <span className="admin-cell-sub">{customer.phone || customer.email || 'No contact details'}</span>
                      </span>
                    </button>
                  </td>
                  <td data-label="Status"><span className="flex flex-wrap justify-end gap-1 md:justify-start">{customerTags(customer).map(tag => <Badge key={tag.label} tone={tag.tone}>{tag.label}</Badge>)}</span></td>
                  <td data-label="Orders" className="is-numeric">{customer.orders.length}</td>
                  <td data-label="Billed" className="is-numeric">{money(customer.billed)}</td>
                  <td data-label="Balance" className={`is-numeric${customer.outstanding > 0 ? ' ui-due' : ''}`}>{money(customer.outstanding)}</td>
                  <td data-label="Last order">{formatDay(customer.lastOrderAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {openCustomer && (
        <CustomerProfileDrawer key={openCustomer.key} customer={openCustomer} onClose={() => setOpenKey(null)} onChanged={reload} onOpenOrder={setOpenOrderId} />
      )}
      {openOrder && <OrderDetailDrawer order={openOrder} onClose={() => setOpenOrderId(null)} onChanged={reload} />}
      {adding && <AddCustomerDrawer onClose={() => setAdding(false)} onSaved={key => { setAdding(false); setOpenKey(key); }} />}
    </div>
  );
};
