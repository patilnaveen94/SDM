import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { downloadCsv } from '../lib/csv';
import {
  deleteOrder,
  getOrderAmountPaid,
  getOrderBalance,
  getOrders,
  isOrderEditable,
  Order,
  QuoteRequest,
} from '../store/dataStore';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { AttentionFlag, flagMeta, orderFlags, orderStage } from './attention';
import { InvoiceModal } from './InvoiceModal';
import { ComposerSeed, OrderComposer } from './OrderComposer';
import { OrderRow } from './OrderRow';
import { StatusGuide } from './StatusGuide';
import { useDataVersion } from './useDataVersion';
import { useOrderActions } from './useOrderActions';
import { confirmAction, toast } from './ui/feedback';
import { addDays, fromDateKey, money, toDateKey, Tone } from './ui/kit';

type OrderSort = 'urgency' | 'newest' | 'return_date' | 'amount' | 'balance';
type Period = 'any' | 'today' | 'week' | 'month';
type Kind = 'all' | 'rental' | 'event_booking';

interface OrdersLocationState {
  orderFilter?: string;
  search?: string;
  newOrder?: boolean;
  customer?: { name: string; phone: string; email: string };
  quoteRequest?: QuoteRequest;
  returnOrderId?: string;
}

interface Row {
  order: Order;
  flags: AttentionFlag[];
}

interface Filter {
  id: string;
  label: string;
  tone: Tone;
  test: (row: Row) => boolean;
}

const has = (...wanted: AttentionFlag[]) => (row: Row) => row.flags.some(flag => wanted.includes(flag));
const isDone = (order: Order) => order.status === 'settled' || (order.status === 'returned_pending_payment' && getOrderBalance(order) <= 0);

/** Where an order is in its life. Every order is in exactly one. */
const STAGES: Filter[] = [
  { id: 'all', label: 'All orders', tone: 'neutral', test: () => true },
  { id: 'upcoming', label: 'Booked', tone: 'primary', test: ({ order, flags }) => !isDone(order) && (order.deliveryStatus === 'pending' || flags.includes('upcoming')) },
  { id: 'active', label: 'With customer', tone: 'info', test: ({ order, flags }) => flags.includes('out') || flags.includes('eventToday') || flags.includes('toClose') || (order.type === 'event_booking' && flags.includes('partial')) },
  { id: 'payments', label: 'Returned, unpaid', tone: 'violet', test: has('payment') },
  { id: 'settled', label: 'Completed', tone: 'success', test: ({ order }) => isDone(order) },
];

const SITUATIONS: Filter[] = [
  { id: 'attention', label: 'Needs attention', tone: 'primary', test: has('overdue', 'missing', 'noshow', 'toClose', 'partial', 'handover', 'dueToday', 'payment', 'eventToday') },
  { id: 'overdue', label: 'Overdue', tone: 'danger', test: has('overdue') },
  { id: 'missing', label: 'Missing gear', tone: 'danger', test: has('missing') },
  { id: 'noshow', label: 'Pick-up missed', tone: 'orange', test: has('noshow') },
  { id: 'to_close', label: 'Events to close', tone: 'orange', test: has('toClose') },
  { id: 'partially_returned', label: 'Part returned', tone: 'orange', test: has('partial', 'missing') },
  { id: 'starting_today', label: 'Pick-up today', tone: 'primary', test: has('handover', 'eventToday') },
  { id: 'due_today', label: 'Due today', tone: 'warning', test: has('dueToday') },
  { id: 'due_tomorrow', label: 'Due tomorrow', tone: 'info', test: has('dueSoon') },
  { id: 'unpaid', label: 'Any balance due', tone: 'violet', test: ({ order }) => !isDone(order) && getOrderBalance(order) > 0 },
];

const FLAG_RANK = Object.keys(flagMeta);
const rank = (row: Row) => row.flags.length ? FLAG_RANK.indexOf(row.flags[0]) : FLAG_RANK.length;

const sorters: Record<OrderSort, (a: Row, b: Row) => number> = {
  urgency: (a, b) => rank(a) - rank(b) || b.order.createdAt.localeCompare(a.order.createdAt),
  newest: (a, b) => b.order.createdAt.localeCompare(a.order.createdAt),
  return_date: (a, b) => `${a.order.endDate} ${a.order.endTime || ''}`.localeCompare(`${b.order.endDate} ${b.order.endTime || ''}`),
  amount: (a, b) => b.order.totalAmount - a.order.totalAmount,
  balance: (a, b) => getOrderBalance(b.order) - getOrderBalance(a.order),
};

/** An order belongs to a period when its hire dates overlap it. */
function inPeriod(order: Order, period: Period, today: string): boolean {
  if (period === 'any') return true;
  if (period === 'month') return order.startDate.slice(0, 7) <= today.slice(0, 7) && order.endDate.slice(0, 7) >= today.slice(0, 7);
  const from = period === 'today' ? today : addDays(today, -((fromDateKey(today).getDay() + 6) % 7));
  const to = period === 'today' ? today : addDays(from, 6);
  return order.startDate <= to && order.endDate >= from;
}

const PAGE = 25;

export const OrdersPage: React.FC = () => {
  useDataVersion();
  const location = useLocation();
  const navigate = useNavigate();
  const actions = useOrderActions();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState<Period>('any');
  const [kind, setKind] = useState<Kind>('all');
  const [sortBy, setSortBy] = useState<OrderSort>('urgency');
  const [limit, setLimit] = useState(PAGE);
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [composer, setComposer] = useState<ComposerSeed | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Deep links from global search, alerts, customers, quick actions and PWA shortcuts
  useEffect(() => {
    const state = location.state as OrdersLocationState | null;
    const wantsNew = state?.newOrder || new URLSearchParams(location.search).has('new');
    if (!wantsNew && !state) return;
    if (state?.orderFilter) setFilter(state.orderFilter);
    if (state?.search !== undefined) {
      setSearch(state.search);
      setFilter(state.orderFilter || 'all');
      const match = getOrders().find(order => order.id === state.search);
      if (match) setOpenIds([match.id]);
    }
    if (state?.quoteRequest) setComposer({ quote: state.quoteRequest });
    else if (wantsNew) setComposer({ customer: state?.customer });
    if (state?.returnOrderId) {
      const order = getOrders().find(candidate => candidate.id === state.returnOrderId);
      if (order && order.deliveryStatus !== 'pending' && (order.status === 'active' || order.status === 'partially_returned')) actions.receive(order);
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  useEffect(() => setLimit(PAGE), [filter, search, period, kind, sortBy]);

  const today = toDateKey(new Date());
  const orders = getOrders();
  const term = search.trim().toLowerCase();
  // Counts on the stage cards and chips follow the search, period and type filters.
  const rows: Row[] = orders
    .filter(order => (kind === 'all' || order.type === kind) && inPeriod(order, period, today))
    .filter(order => !term || [
      order.id,
      order.customerName,
      order.customerPhone,
      order.customerEmail,
      order.eventType || '',
      ...(order.additionalPhoneNumbers || []),
      ...order.items.map(item => item.gearName),
    ].join(' ').toLowerCase().includes(term))
    .map(order => ({ order, flags: orderFlags(order) }));
  const activeFilter = [...STAGES, ...SITUATIONS].find(candidate => candidate.id === filter) || STAGES[0];
  const visible = rows.filter(activeFilter.test).sort(sorters[sortBy]);
  const totals = visible.reduce((sum, { order }) => ({
    value: sum.value + order.totalAmount,
    paid: sum.paid + getOrderAmountPaid(order),
    balance: sum.balance + getOrderBalance(order),
  }), { value: 0, paid: 0, balance: 0 });
  const filtersActive = Boolean(term) || period !== 'any' || kind !== 'all' || filter !== 'all';

  const clearFilters = () => {
    setFilter('all');
    setSearch('');
    setPeriod('any');
    setKind('all');
  };
  const toggle = (id: string) => setOpenIds(current => current.includes(id) ? current.filter(open => open !== id) : [...current, id]);

  const handleDelete = async (order: Order) => {
    if (order.missingItems?.length) {
      toast('This order has missing gear and cannot be deleted until its inventory record is resolved.', 'danger');
      return;
    }
    if (!await confirmAction({
      title: 'Delete this order?',
      message: `The order for ${order.customerName} will be permanently deleted.${order.status === 'active' || order.status === 'partially_returned' ? ' Any outstanding rental units will be returned to available stock.' : ''}`,
      confirmLabel: 'Delete order',
      danger: true,
    })) return;
    if (!deleteOrder(order.id)) {
      toast('The order could not be deleted. Refresh the page and try again.', 'danger');
      return;
    }
    toast('Order deleted.');
  };

  const exportOrders = () => downloadCsv(`sdm-orders-${today}.csv`, [
    ['Order ID', 'Type', 'Customer', 'Phone', 'Email', 'Items', 'Start', 'End', 'Status', 'Total', 'Paid', 'Balance'],
    ...visible.map(({ order }) => [
      order.id,
      order.type === 'rental' ? 'Rental' : 'Event booking',
      order.customerName,
      order.customerPhone,
      order.customerEmail,
      order.items.map(item => `${item.gearName} x${item.quantity}`).join('; '),
      order.startDate,
      order.endDate,
      orderStage(order).label,
      order.totalAmount,
      getOrderAmountPaid(order),
      getOrderBalance(order),
    ]),
  ]);

  return (
    <div>
      <AdminPageHeading
        title="Orders"
        subtitle="Every booking, where it stands and what to do next"
        action={(
          <>
            <button type="button" className="admin-button" onClick={() => setGuideOpen(true)}>Status guide</button>
            <button type="button" className="admin-button" onClick={exportOrders} disabled={visible.length === 0}>
              <AdminIcon name="download" className="h-4 w-4" /> Export
            </button>
            <button type="button" className="admin-button-primary" onClick={() => setComposer({})}>
              <AdminIcon name="plus" className="h-4 w-4" /> Create order
            </button>
          </>
        )}
      />

      <nav aria-label="Order lifecycle" className="stage-strip">
        {STAGES.map(stage => {
          const inStage = rows.filter(stage.test);
          const amount = inStage.reduce((sum, { order }) => sum + (stage.id === 'settled' || stage.id === 'all' ? order.totalAmount : getOrderBalance(order)), 0);
          return (
            <button key={stage.id} type="button" className="stage" data-tone={stage.tone} aria-pressed={filter === stage.id} onClick={() => setFilter(stage.id)}>
              <span>{stage.label}</span>
              <strong>{inStage.length}</strong>
              <small>{money(amount)} {stage.id === 'settled' || stage.id === 'all' ? 'value' : 'due'}</small>
            </button>
          );
        })}
      </nav>

      <nav aria-label="Situations" className="situation-row">
        {SITUATIONS.map(situation => {
          const count = rows.filter(situation.test).length;
          if (!count && filter !== situation.id) return null;
          return (
            <button key={situation.id} type="button" className="attention-pill" data-tone={situation.tone} aria-pressed={filter === situation.id} onClick={() => setFilter(filter === situation.id ? 'all' : situation.id)}>
              <i aria-hidden="true" /><strong>{count}</strong><span>{situation.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="admin-toolbar">
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search customer, phone, order ID or gear" aria-label="Search orders" />
        <select value={period} onChange={event => setPeriod(event.target.value as Period)} aria-label="Hire dates">
          <option value="any">Any date</option>
          <option value="today">Today</option>
          <option value="week">This week</option>
          <option value="month">This month</option>
        </select>
        <select value={kind} onChange={event => setKind(event.target.value as Kind)} aria-label="Order type">
          <option value="all">Rentals and events</option>
          <option value="rental">Rentals</option>
          <option value="event_booking">Events</option>
        </select>
        <select value={sortBy} onChange={event => setSortBy(event.target.value as OrderSort)} aria-label="Sort orders">
          <option value="urgency">Most urgent first</option>
          <option value="newest">Newest first</option>
          <option value="return_date">Return date</option>
          <option value="amount">Highest value</option>
          <option value="balance">Highest balance</option>
        </select>
      </div>

      <div className="ord-summary" aria-live="polite">
        <p><strong>{visible.length}</strong> {visible.length === 1 ? 'order' : 'orders'} · {activeFilter.label}</p>
        <p>Value <strong>{money(totals.value)}</strong> · Paid <strong>{money(totals.paid)}</strong> · Balance <strong className={totals.balance > 0 ? 'ui-due' : undefined}>{money(totals.balance)}</strong></p>
        <span className="ml-auto flex gap-3">
          {filtersActive && <button type="button" className="ui-link" onClick={clearFilters}>Clear filters</button>}
          {visible.length > 0 && (
            <button type="button" className="ui-link" onClick={() => setOpenIds(openIds.length ? [] : visible.slice(0, limit).map(row => row.order.id))}>
              {openIds.length ? 'Collapse all' : 'Expand all'}
            </button>
          )}
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="ui-card dash-clear">
          <span aria-hidden="true">✓</span>
          <p>No orders here</p>
          <small>{filtersActive ? 'Try clearing the filters.' : 'Create your first order to get started.'}</small>
        </div>
      ) : (
        <div className="ord-list" key={filter}>
          {visible.slice(0, limit).map(({ order }, index) => (
            <OrderRow
              key={order.id}
              order={order}
              index={index}
              actions={actions}
              open={openIds.includes(order.id)}
              onToggle={() => toggle(order.id)}
              onEdit={target => { if (isOrderEditable(target)) setComposer({ order: target }); }}
              onDelete={handleDelete}
              onInvoice={setInvoiceOrder}
            />
          ))}
        </div>
      )}
      {visible.length > limit && (
        <button type="button" className="admin-button mt-3 w-full" onClick={() => setLimit(limit + PAGE)}>Show more ({visible.length - limit} left)</button>
      )}

      {composer && <OrderComposer seed={composer} onClose={() => setComposer(null)} onInvoice={setInvoiceOrder} />}
      {guideOpen && <StatusGuide onClose={() => setGuideOpen(false)} />}
      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
      {actions.dialogs}
    </div>
  );
};
