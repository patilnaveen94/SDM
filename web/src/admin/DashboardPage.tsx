import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  addQuoteRequest,
  closeQuoteRequest,
  getCustomerProfiles,
  getGearInventoryBreakdown,
  getOrderBalance,
  getOrderPaymentDateKey,
  getOrderPayments,
  getOrders,
  getQuotations,
  getQuoteRequests,
  isOnlineInquiry,
  QuoteRequest,
  SavedQuotation,
} from '../store/dataStore';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { itemSummary } from './activity';
import { ActionCard } from './ActionCard';
import { AdminIcon } from './AdminIcon';
import { AttentionFlag, AttentionItem, getAttention } from './attention';
import { QuotationModal } from './QuotationModal';
import { useCountUp } from './useCountUp';
import { useDataVersion } from './useDataVersion';
import { useOrderActions } from './useOrderActions';
import { toast } from './ui/feedback';
import { Card, formatDay, money, Segmented, toDateKey, Tone } from './ui/kit';

interface DashboardDetail {
  title: string;
  rows: Array<{ title: string; description: string; value: string }>;
  quotations?: SavedQuotation[];
}

interface ActiveQuotation {
  request: QuoteRequest;
  quotation?: SavedQuotation;
}

type Queue = 'all' | 'overdue' | 'partial' | 'today' | 'payment' | 'out';

const QUEUE_FLAGS: Record<Exclude<Queue, 'all'>, AttentionFlag[]> = {
  overdue: ['overdue'],
  partial: ['partial', 'missing'],
  today: ['handover', 'noshow', 'dueToday', 'eventToday', 'toClose'],
  payment: ['payment'],
  out: ['out'],
};

const FocusTile: React.FC<{
  label: string;
  value: number;
  format?: (value: number) => string;
  hint: string;
  tone: Tone;
  active: boolean;
  urgent?: boolean;
  index: number;
  onClick: () => void;
}> = ({ label, value, format = String, hint, tone, active, urgent, index, onClick }) => {
  const shown = useCountUp(value);
  return (
    <button type="button" className="focus-tile" data-tone={value ? tone : 'success'} data-urgent={urgent && value > 0} aria-pressed={active} onClick={onClick} style={{ '--i': index } as React.CSSProperties}>
      <span className="focus-label"><i aria-hidden="true" />{label}</span>
      <strong>{format(shown)}</strong>
      <small>{value ? hint : 'All clear'}</small>
    </button>
  );
};

export const DashboardPage: React.FC = () => {
  useDataVersion();
  const [, setRefresh] = useState(0);
  const [queue, setQueue] = useState<Queue>('all');
  const [detail, setDetail] = useState<DashboardDetail | null>(null);
  const [activeQuotation, setActiveQuotation] = useState<ActiveQuotation | null>(null);
  const actions = useOrderActions();
  const navigate = useNavigate();
  useBodyScrollLock(Boolean(detail));
  const reload = () => setRefresh(n => n + 1);

  const now = new Date();
  const todayString = toDateKey(now);
  const orders = getOrders();
  const attention = getAttention(orders, now);
  const inventory = getGearInventoryBreakdown();
  const quoteRequests = getQuoteRequests();
  const savedQuotations = getQuotations();
  const enquiries = quoteRequests.filter(request => isOnlineInquiry(request) && !request.convertedOrderId && request.status !== 'closed');
  const customerCount = new Set([...getCustomerProfiles().map(profile => profile.phone), ...orders.map(order => order.customerPhone)]).size;

  const matches = (key: Queue) => (item: AttentionItem) => key === 'all' || QUEUE_FLAGS[key].some(flag => item.flags.includes(flag));
  const queueItems = (queue === 'out' ? attention.items : attention.actionable).filter(matches(queue));
  const queueCount = (key: Queue) => (key === 'out' ? attention.items : attention.actionable).filter(matches(key)).length;
  const todayCount = queueCount('today');

  const payments = orders.flatMap(order => getOrderPayments(order).map(payment => ({ order, payment, day: getOrderPaymentDateKey(payment.paidAt) })));
  const todayPayments = payments.filter(entry => entry.day === todayString);
  const todayCollection = todayPayments.reduce((sum, entry) => sum + entry.payment.amount, 0);
  const trend = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13 + index);
    const key = toDateKey(date);
    return { key, label: String(date.getDate()), amount: payments.filter(entry => entry.day === key).reduce((sum, entry) => sum + entry.payment.amount, 0) };
  });
  const trendTotal = trend.reduce((sum, day) => sum + day.amount, 0);
  const trendPeak = Math.max(1, ...trend.map(day => day.amount));
  const outstanding = orders.reduce((sum, order) => sum + getOrderBalance(order), 0);

  const units = inventory.reduce((sum, item) => ({
    available: sum.available + item.available,
    out: sum.out + item.out,
    blocked: sum.blocked + item.blocked,
    missing: sum.missing + item.missing,
  }), { available: 0, out: 0, blocked: 0, missing: 0 });
  const unitTotal = Math.max(1, units.available + units.out + units.blocked + units.missing);
  const unitRows: Array<{ key: keyof typeof units; label: string; tone: Tone }> = [
    { key: 'available', label: 'Available', tone: 'success' },
    { key: 'out', label: 'Out', tone: 'info' },
    { key: 'blocked', label: 'Reserved today', tone: 'primary' },
    { key: 'missing', label: 'Missing', tone: 'danger' },
  ];

  const upcoming = attention.items
    .filter(item => item.flags.includes('upcoming'))
    .sort((a, b) => `${a.order.startDate} ${a.order.startTime || ''}`.localeCompare(`${b.order.startDate} ${b.order.startTime || ''}`));

  const showInventory = (title: string, key: keyof typeof units) => setDetail({
    title,
    rows: inventory.filter(item => item[key] > 0).map(item => ({
      title: item.gear.name,
      description: `${item.gear.brand} · ${item.gear.category} · ${item.gear.totalStock} total units`,
      value: `${item[key]} unit${item[key] === 1 ? '' : 's'}`,
    })),
  });
  const showTodayCollections = () => setDetail({
    title: "Today's collections",
    rows: todayPayments
      .slice()
      .sort((first, second) => second.payment.paidAt.localeCompare(first.payment.paidAt))
      .map(({ order, payment }) => ({
        title: order.customerName,
        description: `Order ${order.id} · ${itemSummary(order.items)}`,
        value: money(payment.amount),
      })),
  });

  const openSavedQuotation = (quotation: SavedQuotation) => {
    const request = quoteRequests.find(item => item.id === quotation.requestId) || {
      id: quotation.requestId,
      customerName: quotation.customerName,
      customerPhone: quotation.customerPhone,
      customerEmail: quotation.customerEmail,
      eventType: quotation.eventType,
      requestedDate: quotation.requestedDate,
      message: quotation.message,
      createdAt: quotation.createdAt,
    };
    setActiveQuotation({ request, quotation });
    setDetail(null);
  };

  const handleCloseInquiry = (id: string) => {
    if (!closeQuoteRequest(id)) {
      toast('This inquiry could not be closed. It may already be converted or no longer exist.', 'danger');
      return;
    }
    setDetail(null);
    reload();
  };
  const createBlankQuotation = () => {
    const now = new Date();
    const requestedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const quotation = addQuoteRequest({
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      eventType: 'New quotation',
      requestedDate,
      message: '',
    });
    setActiveQuotation({ request: quotation });
  };

  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="dashboard-page">
      <section className="dash-hero">
        <div>
          <p>{formatDay(todayString, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{greeting}</h1>
          <p>{attention.actionable.length ? `${attention.actionable.length} order${attention.actionable.length === 1 ? ' needs' : 's need'} you today.` : 'Nothing is waiting. All gear and payments are on track.'}</p>
        </div>
        <div className="dash-quick">
          <Link to="/admin/orders" state={{ newOrder: true }} className="dash-quick-primary"><AdminIcon name="plus" className="h-4 w-4" /> New order</Link>
          <button type="button" onClick={createBlankQuotation}><AdminIcon name="billing" className="h-4 w-4" /> Quotation</button>
          <Link to="/admin/gear" state={{ newGear: true }}><AdminIcon name="gear" className="h-4 w-4" /> Add gear</Link>
          <Link to="/admin/calendar"><AdminIcon name="calendar" className="h-4 w-4" /> Calendar</Link>
        </div>
      </section>

      <section className="focus-grid" aria-label="Needs attention">
        <FocusTile index={0} label="Overdue returns" value={attention.count.overdue} hint="Call or receive now" tone="danger" urgent active={queue === 'overdue'} onClick={() => setQueue(queue === 'overdue' ? 'all' : 'overdue')} />
        <FocusTile index={1} label="Part returned" value={attention.count.partial + attention.count.missing} hint={attention.count.missing ? `${attention.count.missing} with missing gear` : 'Gear still to come back'} tone="orange" active={queue === 'partial'} onClick={() => setQueue(queue === 'partial' ? 'all' : 'partial')} />
        <FocusTile index={2} label="Payment pending" value={attention.pendingAmount} format={money} hint={`${attention.count.payment} returned order${attention.count.payment === 1 ? '' : 's'}`} tone="violet" active={queue === 'payment'} onClick={() => setQueue(queue === 'payment' ? 'all' : 'payment')} />
        <FocusTile index={3} label="Today's moves" value={todayCount} hint={`${attention.count.handover} going out · ${attention.count.dueToday} due back${attention.count.noshow ? ` · ${attention.count.noshow} missed pick-up` : ''}`} tone="primary" active={queue === 'today'} onClick={() => setQueue(queue === 'today' ? 'all' : 'today')} />
      </section>

      <div className="dash-grid">
        <section aria-label="Action queue" className="min-w-0">
          <div className="ui-bar">
            <h2 className="dash-title">Action queue</h2>
            <Segmented<Queue>
              label="Show"
              value={queue}
              onChange={setQueue}
              options={[
                { value: 'all', label: 'All', count: queueCount('all') },
                { value: 'overdue', label: 'Overdue', count: queueCount('overdue') },
                { value: 'partial', label: 'Part', count: queueCount('partial') },
                { value: 'today', label: 'Today', count: todayCount },
                { value: 'payment', label: 'Payment', count: queueCount('payment') },
                { value: 'out', label: 'All out', count: queueCount('out') },
              ]}
            />
          </div>
          {queueItems.length === 0 ? (
            <div className="ui-card dash-clear">
              <span aria-hidden="true">✓</span>
              <p>All clear</p>
              <small>Nothing in this list needs action.</small>
            </div>
          ) : (
            <div className="act-list" key={queue}>
              {queueItems.map((item, index) => <ActionCard key={item.order.id} item={item} actions={actions} index={index} />)}
            </div>
          )}
        </section>

        <aside className="dash-side">
          <Card title="Money" action={<Link to="/admin/payments" className="ui-link">Payments</Link>}>
            <div className="dash-money">
              <button type="button" onClick={showTodayCollections}><span>Collected today</span><strong>{money(todayCollection)}</strong></button>
              <Link to="/admin/payments"><span>Total outstanding</span><strong>{money(outstanding)}</strong></Link>
            </div>
            <div className="admin-bars mt-3" role="img" aria-label={`Daily collections for the last 14 days, ${money(trendTotal)} in total`}>
              {trend.map((day, index) => (
                <div key={day.key} className="admin-bar" title={`${day.key}: ${money(day.amount)}`}>
                  <div className="admin-bar-track">
                    <div className="admin-bar-fill" style={{ height: `${(day.amount / trendPeak) * 100}%`, '--i': index } as React.CSSProperties} />
                  </div>
                  <span className="admin-bar-label">{day.label}</span>
                </div>
              ))}
            </div>
            <p className="ui-muted mt-2">{money(trendTotal)} in the last 14 days</p>
          </Card>

          {enquiries.length > 0 && (
            <Card title={`New enquiries (${enquiries.length})`} flush>
              <ul className="dash-list">
                {enquiries.map(request => (
                  <li key={request.id}>
                    <p className="ui-strong">{request.customerName || 'Unnamed'} <a href={`tel:${request.customerPhone}`} className="ui-link">{request.customerPhone}</a></p>
                    <p className="ui-muted">
                      {request.requestType === 'rental'
                        ? request.rentalItems?.map(item => `${item.gearName} ×${item.quantity}`).join(', ') || 'Gear rental'
                        : request.eventType}
                      {' · '}{request.requestedDate}{request.requestedEndDate ? ` to ${request.requestedEndDate}` : ''}
                      {typeof request.estimatedTotal === 'number' ? ` · est. ${money(request.estimatedTotal)}` : ''}
                    </p>
                    {[request.squadDetails && `Squad: ${request.squadDetails}`, request.equipmentDetails && `Equipment: ${request.equipmentDetails}`, request.message, request.customerEmail].filter(Boolean).map(line => <p key={String(line)} className="ui-muted">{line}</p>)}
                    <div className="dash-list-actions">
                      <button type="button" className="admin-button admin-button-primary" onClick={() => navigate('/admin/orders', { state: { quoteRequest: request } })}>Convert</button>
                      <button type="button" className="admin-button" onClick={() => setActiveQuotation({ request })}>Quote</button>
                      <button type="button" className="ui-link ui-link-danger" onClick={() => handleCloseInquiry(request.id)}>Close</button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Gear right now" action={<Link to="/admin/inventory" className="ui-link">Stock</Link>}>
            <div className="dash-stack" aria-hidden="true">
              {unitRows.map(row => <i key={row.key} data-tone={row.tone} style={{ width: `${(units[row.key] / unitTotal) * 100}%` }} />)}
            </div>
            <div className="dash-legend">
              {unitRows.map(row => (
                <button key={row.key} type="button" data-tone={row.tone} onClick={() => showInventory(`${row.label} gear`, row.key)}>
                  <i aria-hidden="true" /><span>{row.label}</span><strong>{units[row.key]}</strong>
                </button>
              ))}
            </div>
          </Card>

          {upcoming.length > 0 && (
            <Card title="Advance bookings" action={<button type="button" className="ui-link" onClick={() => navigate('/admin/orders', { state: { orderFilter: 'upcoming' } })}>View all</button>} flush>
              <ul className="dash-list">
                {upcoming.slice(0, 4).map(({ order }) => (
                  <li key={order.id}>
                    <button type="button" className="w-full text-left" onClick={() => actions.view(order)}>
                      <p className="ui-strong">{order.customerName}</p>
                      <p className="ui-muted">{formatDay(order.startDate, { weekday: 'short', day: 'numeric', month: 'short' })} {order.startTime} · {itemSummary(order.items)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="dash-links">
            <button type="button" onClick={() => setDetail({ title: 'Saved quotations', rows: [], quotations: savedQuotations })}>Saved quotations <strong>{savedQuotations.length}</strong></button>
            <Link to="/admin/customers">Customers <strong>{customerCount}</strong></Link>
            <Link to="/admin/gear">Gear models <strong>{inventory.length}</strong></Link>
            <Link to="/admin/reports">Reports <strong>→</strong></Link>
          </div>
        </aside>
      </div>

      {detail && (
        <div className="mobile-dialog-backdrop fixed inset-0 z-50 grid place-items-center overflow-hidden overscroll-none bg-obsidian/85 p-3 backdrop-blur-sm sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) setDetail(null); }}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-detail-title"
            className="mobile-dialog-panel max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-dark-surface p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="dashboard-detail-title" className="modal-title text-lg font-bold">{detail.title}</h2>
              <ModalCloseButton label="Close details" onClick={() => setDetail(null)} />
            </div>
            {detail.rows.length === 0 && !detail.quotations?.length ? (
              <p className="py-8 text-center text-sm text-gray-500">Nothing to show here yet.</p>
            ) : detail.rows.length > 0 ? (
              <div className="space-y-2">
                {detail.rows.map((row, index) => (
                  <div key={`${row.title}-${index}`} className="flex flex-col gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">{row.title}</p>
                      <p className="mt-1 text-xs text-gray-500">{row.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <p className="text-xs font-semibold text-gold sm:text-right">{row.value}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            {detail.quotations?.map(quotation => (
              <div key={quotation.id} className="mt-4 flex flex-col gap-3 rounded-xl border border-blue-300/20 bg-blue-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-gray-300">
                  <span className="font-semibold text-white">{quotation.customerName || 'Unnamed customer'}</span>
                  {' · '}SDM-Q-{quotation.id.toUpperCase()} · {quotation.eventType}
                  {' · '}₹{(quotation.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) - quotation.discount).toLocaleString('en-IN')}
                  {' · '}Updated {new Date(quotation.updatedAt).toLocaleDateString('en-IN')}
                </p>
                <button
                  onClick={() => openSavedQuotation(quotation)}
                  className="rounded-lg border border-blue-300/30 bg-blue-500/10 px-4 py-2 text-xs font-bold text-blue-200 hover:bg-blue-500/20"
                >
                  View / Edit quotation
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
      {activeQuotation && (
        <QuotationModal
          key={activeQuotation.quotation?.id || activeQuotation.request.id}
          request={activeQuotation.request}
          quotation={activeQuotation.quotation}
          onSaved={reload}
          onClose={() => setActiveQuotation(null)}
        />
      )}
      {actions.dialogs}
    </div>
  );
};
