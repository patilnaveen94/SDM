import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getLateReturnFees,
  getOrderAmountPaid,
  getOrderBalance,
  getOrderPayments,
  Order,
  recordOrderPayment,
  calculateOrderTotal,
} from '../store/dataStore';
import { getActivityFeed, isOpenOrder, orderRef } from './activity';
import { handOverOrder } from './handOver';
import { orderStage } from './attention';
import { InvoiceModal } from './InvoiceModal';
import { RecordPaymentModal } from './RecordPaymentModal';
import { SquadPanel } from './SquadPanel';
import { ReturnModal } from './ReturnModal';
import { toast } from './ui/feedback';
import { Badge, Drawer, formatDay, formatTime, money } from './ui/kit';

const STEPS = ['Booked', 'Handed over', 'Returned', 'Paid'];

function completedSteps(order: Order): number {
  if (order.status === 'settled') return 4;
  if (order.status === 'returned_pending_payment') return 3;
  return order.deliveryStatus === 'pending' ? 1 : 2;
}

interface OrderDetailDrawerProps {
  order: Order;
  onClose: () => void;
  onChanged?: () => void;
  /** Replaces the default footer, e.g. with the Orders page's edit and delete actions. */
  actions?: React.ReactNode;
}

export const OrderDetailDrawer: React.FC<OrderDetailDrawerProps> = ({ order, onClose, onChanged, actions }) => {
  const navigate = useNavigate();
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const stage = orderStage(order);
  const done = completedSteps(order);
  const lateFees = getLateReturnFees(order);
  const timeline = getActivityFeed([order]);

  const deliver = async () => {
    if (await handOverOrder(order)) onChanged?.();
  };

  const savePayment = (amount: number): boolean => {
    if (!recordOrderPayment(order.id, amount)) return false;
    setPaymentOpen(false);
    toast(`${money(amount)} recorded.`);
    onChanged?.();
    return true;
  };

  const defaultActions = (
    <>
      <button type="button" className="admin-button" onClick={() => setInvoiceOpen(true)}>Invoice</button>
      {order.deliveryStatus === 'pending' && (
        <button type="button" className="admin-button admin-button-primary" onClick={deliver}>Mark handed over</button>
      )}
      {isOpenOrder(order) && order.deliveryStatus !== 'pending' && (
        <button type="button" className="admin-button admin-button-primary" onClick={() => setReturnOpen(true)}>Record return</button>
      )}
      {order.status !== 'settled' && getOrderBalance(order) > 0 && (
        <button type="button" className="admin-button admin-button-primary" onClick={() => setPaymentOpen(true)}>Record payment</button>
      )}
      <button type="button" className="admin-button" onClick={() => { onClose(); navigate('/admin/orders', { state: { search: order.id } }); }}>Open in Orders</button>
    </>
  );

  return (
    <>
      <Drawer
        title={`Order ${orderRef(order)}`}
        subtitle={(
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={stage.tone}>{stage.label}</Badge>
            <span>{order.type === 'rental' ? 'Gear rental' : order.eventType || 'Event booking'} · created {formatDay(order.createdAt)}</span>
          </span>
        )}
        onClose={onClose}
        footer={actions || defaultActions}
        wide
      >
        <ol className="ui-steps">
          {STEPS.map((step, index) => <li key={step} data-done={index < done}>{step}</li>)}
        </ol>

        <div className="ui-section">
          <h3>Customer</h3>
          <p className="ui-strong">{order.customerName}</p>
          <p className="ui-muted">
            {[order.customerPhone, ...(order.additionalPhoneNumbers || []), order.customerEmail, ...(order.additionalEmailAddresses || [])].filter(Boolean).join(' · ')}
          </p>
        </div>

        <div className="ui-section">
          <h3>Schedule</h3>
          <dl className="ui-facts">
            <div><dt>Start</dt><dd>{formatDay(order.startDate)} {order.startTime}</dd></div>
            <div><dt>{order.type === 'rental' ? 'Return due' : 'End'}</dt><dd>{formatDay(order.endDate)} {order.endTime}</dd></div>
            <div><dt>Duration</dt><dd>{order.days} day{order.days === 1 ? '' : 's'}</dd></div>
          </dl>
          {(order.squadDetails || order.equipmentDetails) && (
            <p className="ui-muted mt-2">{[order.squadDetails && `Squad: ${order.squadDetails}`, order.equipmentDetails && `Equipment: ${order.equipmentDetails}`].filter(Boolean).join(' · ')}</p>
          )}
        </div>

        {order.type === 'event_booking' && (
          <div className="ui-section">
            <h3>Squad</h3>
            {order.venue && <p className="ui-muted mb-2">Venue: {order.venue}</p>}
            <SquadPanel order={order} onChanged={onChanged} />
          </div>
        )}

        <div className="ui-section">
          <h3>Items and charges</h3>
          <table className="admin-table ui-compact-table">
            <thead><tr><th>Item</th><th className="is-numeric">Qty</th><th className="is-numeric">Rate</th><th className="is-numeric">Amount</th></tr></thead>
            <tbody>
              {order.items.map((item, index) => (
                <tr key={`${item.gearId}-${index}`}>
                  <td className="admin-cell-title">
                    {item.gearName}
                    <span className="admin-cell-sub">
                      {[item.includedAddon && 'Included accessory', order.returnedItems?.[item.gearId] && `${order.returnedItems[item.gearId]} returned`].filter(Boolean).join(' · ')}
                    </span>
                  </td>
                  <td className="is-numeric">{item.quantity}</td>
                  <td className="is-numeric">{item.includedAddon ? '—' : money(item.dailyRate)}</td>
                  <td className="is-numeric">{item.includedAddon ? 'Free' : money(item.dailyRate * item.quantity * order.days)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="ui-totals">
            <div><dt>Subtotal</dt><dd>{money(calculateOrderTotal(order.items, order.days))}</dd></div>
            {Boolean(order.discountAmount) && <div><dt>Discount</dt><dd>−{money(order.discountAmount || 0)}</dd></div>}
            {lateFees > 0 && <div><dt>Late return fees</dt><dd>{money(lateFees)}</dd></div>}
            <div className="ui-total"><dt>Total</dt><dd>{money(order.totalAmount)}</dd></div>
            <div><dt>Paid ({getOrderPayments(order).length} payment{getOrderPayments(order).length === 1 ? '' : 's'})</dt><dd>{money(getOrderAmountPaid(order))}</dd></div>
            <div className="ui-total"><dt>Balance</dt><dd className={getOrderBalance(order) > 0 ? 'ui-due' : undefined}>{money(getOrderBalance(order))}</dd></div>
          </dl>
        </div>

        {(order.missingItems?.length || 0) > 0 && (
          <div className="ui-section ui-alert">
            <h3>Missing gear</h3>
            <p>{order.missingItems?.map(item => `${item.gearName} ×${item.quantity}`).join(', ')}</p>
            {order.missingNote && <p className="ui-muted">{order.missingNote}</p>}
          </div>
        )}

        {order.notes && (
          <div className="ui-section">
            <h3>Notes</h3>
            <p className="whitespace-pre-line">{order.notes}</p>
          </div>
        )}

        <div className="ui-section">
          <h3>History</h3>
          <ul className="ui-timeline">
            {timeline.map(event => (
              <li key={event.id} data-tone={event.tone}>
                <p>{event.title}</p>
                <span>{event.detail}</span>
                <time dateTime={event.at}>{formatDay(event.at)}, {formatTime(event.at)}</time>
              </li>
            ))}
          </ul>
        </div>
      </Drawer>
      {returnOpen && <ReturnModal order={order} onClose={() => setReturnOpen(false)} onSaved={onChanged} />}
      {invoiceOpen && <InvoiceModal order={order} onClose={() => setInvoiceOpen(false)} />}
      {paymentOpen && <RecordPaymentModal order={order} onClose={() => setPaymentOpen(false)} onSave={savePayment} />}
    </>
  );
};
