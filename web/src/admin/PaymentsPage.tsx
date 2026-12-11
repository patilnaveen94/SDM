import React, { useState } from 'react';
import { useDataVersion } from './useDataVersion';
import { useNavigate } from 'react-router-dom';
import { downloadCsv } from '../lib/csv';
import {
  getOrderBalance,
  getOrderPaymentDateKey,
  getOrderPayments,
  getOrders,
  Order,
  recordOrderPayment,
} from '../store/dataStore';
import { AdminIcon } from './AdminIcon';
import { AdminMetricCard } from './AdminMetricCard';
import { AdminPageHeading } from './AdminPageHeading';
import { InvoiceModal } from './InvoiceModal';
import { RecordPaymentModal } from './RecordPaymentModal';

type PaymentsView = 'receivables' | 'ledger';

const money = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Whole days since the hire or event ended; zero or less means it is not past its end date. */
function daysPastEnd(order: Order, today: string): number {
  return Math.round((new Date(`${today}T00:00:00`).getTime() - new Date(`${order.endDate}T00:00:00`).getTime()) / 86400000);
}

function ageLabel(days: number): string {
  if (days <= 0) return 'Not yet due';
  return `${days} day${days === 1 ? '' : 's'}`;
}

export const PaymentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [, setRefresh] = useState(0);
  const [view, setView] = useState<PaymentsView>('receivables');
  const [search, setSearch] = useState('');
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const now = new Date();
  const today = getOrderPaymentDateKey(now.toISOString());
  const month = today.slice(0, 7);
  const [from, setFrom] = useState(`${month}-01`);
  const [to, setTo] = useState(today);

  useDataVersion();
  const orders = getOrders();
  const term = search.trim().toLowerCase();
  const matches = (order: Order) => !term || `${order.customerName} ${order.customerPhone} ${order.id}`.toLowerCase().includes(term);

  const open = orders.filter(order => getOrderBalance(order) > 0);
  const payments = orders.flatMap(order => getOrderPayments(order).map(payment => ({ order, payment, date: getOrderPaymentDateKey(payment.paidAt) })));
  const receivables = open.filter(matches).sort((a, b) => daysPastEnd(b, today) - daysPastEnd(a, today));
  const ledger = payments
    .filter(entry => entry.date >= from && entry.date <= to && matches(entry.order))
    .sort((a, b) => b.payment.paidAt.localeCompare(a.payment.paidAt));

  const totalOpen = open.reduce((sum, order) => sum + getOrderBalance(order), 0);
  const overThirty = open.filter(order => daysPastEnd(order, today) > 30).reduce((sum, order) => sum + getOrderBalance(order), 0);
  const collectedToday = payments.filter(entry => entry.date === today).reduce((sum, entry) => sum + entry.payment.amount, 0);
  const collectedMonth = payments.filter(entry => entry.date.startsWith(month)).reduce((sum, entry) => sum + entry.payment.amount, 0);
  const ledgerTotal = ledger.reduce((sum, entry) => sum + entry.payment.amount, 0);

  const handleRecordPayment = (amount: number): boolean => {
    if (!paymentOrder || !recordOrderPayment(paymentOrder.id, amount)) return false;
    setPaymentOrder(null);
    setRefresh(value => value + 1);
    return true;
  };

  const exportView = () => {
    if (view === 'receivables') {
      downloadCsv(`sdm-receivables-${today}.csv`, [
        ['Order ID', 'Customer', 'Phone', 'End date', 'Days past end', 'Total', 'Balance'],
        ...receivables.map(order => [order.id, order.customerName, order.customerPhone, order.endDate, Math.max(0, daysPastEnd(order, today)), order.totalAmount, getOrderBalance(order)]),
      ]);
      return;
    }
    downloadCsv(`sdm-payments-${from}-to-${to}.csv`, [
      ['Date', 'Order ID', 'Customer', 'Phone', 'Amount'],
      ...ledger.map(entry => [entry.date, entry.order.id, entry.order.customerName, entry.order.customerPhone, entry.payment.amount]),
    ]);
  };

  return (
    <div>
      <AdminPageHeading
        title="Payments"
        subtitle="Money owed and money received"
        action={(
          <button type="button" onClick={exportView} disabled={(view === 'receivables' ? receivables.length : ledger.length) === 0}>
            <AdminIcon name="download" className="h-4 w-4" /> Export CSV
          </button>
        )}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminMetricCard label="Collected today" value={money(collectedToday)} tone="success" />
        <AdminMetricCard label="Collected this month" value={money(collectedMonth)} tone="info" />
        <AdminMetricCard label="Outstanding" value={money(totalOpen)} detail={`${open.length} open order${open.length === 1 ? '' : 's'}`} tone="warning" />
        <AdminMetricCard label="Over 30 days" value={money(overThirty)} detail="Past the end date" tone={overThirty > 0 ? 'danger' : 'success'} />
      </div>

      <div className="admin-chip-row" role="group" aria-label="Payment view">
        <button type="button" className="admin-filter-button" aria-pressed={view === 'receivables'} onClick={() => setView('receivables')}>
          Receivables <span className="admin-filter-count">{open.length}</span>
        </button>
        <button type="button" className="admin-filter-button" aria-pressed={view === 'ledger'} onClick={() => setView('ledger')}>
          Payment ledger
        </button>
      </div>

      <div className="admin-toolbar">
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search customer, phone or order ID" aria-label="Search payments" />
        {view === 'ledger' && (
          <>
            <input type="date" value={from} max={to} onChange={event => setFrom(event.target.value)} aria-label="From date" className="px-3 text-sm" />
            <input type="date" value={to} min={from} onChange={event => setTo(event.target.value)} aria-label="To date" className="px-3 text-sm" />
          </>
        )}
      </div>

      <div className="admin-panel admin-table-wrap">
        {view === 'receivables' ? (
          receivables.length === 0 ? <p className="admin-empty">No outstanding balances.</p> : (
            <table className="admin-table admin-table-stack">
              <thead>
                <tr><th>Customer</th><th>Ended</th><th>Age</th><th className="is-numeric">Total</th><th className="is-numeric">Balance</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {receivables.map(order => (
                  <tr key={order.id}>
                    <td className="admin-cell-title">{order.customerName}<span className="admin-cell-sub">{order.customerPhone} · #{order.id.slice(-6)}</span></td>
                    <td data-label="Ends">{order.endDate}</td>
                    <td data-label="Age" className={daysPastEnd(order, today) > 30 ? 'text-red-400' : undefined}>{ageLabel(daysPastEnd(order, today))}</td>
                    <td data-label="Total" className="is-numeric">{money(order.totalAmount)}</td>
                    <td data-label="Balance" className="is-numeric admin-cell-title">{money(getOrderBalance(order))}</td>
                    <td data-label="Actions">
                      <span className="flex flex-wrap justify-end gap-2 md:justify-start">
                        <button type="button" className="admin-button" onClick={() => setInvoiceOrder(order)}>Invoice</button>
                        {order.status === 'returned_pending_payment' ? (
                          <button type="button" className="admin-button admin-button-primary" onClick={() => setPaymentOrder(order)}>Record payment</button>
                        ) : (
                          // Payments are only accepted once the return is recorded, so send the user to the order.
                          <button type="button" className="admin-button" onClick={() => navigate('/admin/orders', { state: { search: order.id } })}>Open order</button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : ledger.length === 0 ? <p className="admin-empty">No payments in this period.</p> : (
          <table className="admin-table admin-table-stack">
            <thead>
              <tr><th>Customer</th><th>Received</th><th className="is-numeric">Amount</th><th>Invoice</th></tr>
            </thead>
            <tbody>
              {ledger.map((entry, index) => (
                <tr key={`${entry.order.id}-${entry.payment.paidAt}-${index}`}>
                  <td className="admin-cell-title">{entry.order.customerName}<span className="admin-cell-sub">{entry.order.customerPhone} · #{entry.order.id.slice(-6)}</span></td>
                  <td data-label="Received">{new Date(entry.payment.paidAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                  <td data-label="Amount" className="is-numeric admin-cell-title">{money(entry.payment.amount)}</td>
                  <td data-label="Invoice"><button type="button" className="admin-button" onClick={() => setInvoiceOrder(entry.order)}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {view === 'ledger' && ledger.length > 0 && (
        <p className="mt-3 text-right text-sm text-gray-400">Total received in period: <strong className="text-white">{money(ledgerTotal)}</strong></p>
      )}

      {paymentOrder && <RecordPaymentModal order={paymentOrder} onClose={() => setPaymentOrder(null)} onSave={handleRecordPayment} />}
      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </div>
  );
};
