import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  calculateOrderTotal,
  getLateReturnFees,
  getOrderPayments,
  isOrderEditable,
  Order,
} from '../store/dataStore';
import { getActivityFeed, itemSummary, orderRef } from './activity';
import { AdminIcon } from './AdminIcon';
import { describeOrder, flagMeta, unitProgress } from './attention';
import { whatsAppLink } from './customerDirectory';
import { customerDocumentLabels, getOrderDocuments } from './orderDocuments';
import { OrderActions } from './useOrderActions';
import { Avatar, Badge, formatDay, formatTime, money } from './ui/kit';
import { SquadPanel } from './SquadPanel';

interface OrderRowProps {
  order: Order;
  actions: OrderActions;
  open: boolean;
  index: number;
  onToggle: () => void;
  onEdit: (order: Order) => void;
  onDelete: (order: Order) => void;
  onInvoice: (order: Order) => void;
}

const day = (value: string) => formatDay(value, { day: 'numeric', month: 'short' });
const mask = (value: string) => `${'•'.repeat(Math.max(0, value.length - 4))}${value.slice(-4)}`;

export const OrderRow: React.FC<OrderRowProps> = ({ order, actions, open, index, onToggle, onEdit, onDelete, onInvoice }) => {
  const [showDocuments, setShowDocuments] = useState(false);
  const summary = describeOrder(order);
  const progress = unitProgress(order);
  const items = itemSummary(order.items) || order.eventType || 'Booking';
  const paidPercent = order.totalAmount > 0 ? (summary.paid / order.totalAmount) * 100 : 100;
  const documents = getOrderDocuments(order);
  const extraFlags = summary.flags.slice(1).filter(flag => flag !== 'out' && flag !== 'upcoming');
  const returning = summary.flags.includes('partial') || summary.flags.includes('missing');
  const panelId = `order-panel-${order.id}`;

  return (
    <article className="ord" data-tone={summary.tone} data-open={open} style={{ '--i': Math.min(index, 12) } as React.CSSProperties}>
      <div className="ord-row" onClick={onToggle}>
        <div className="ord-who">
          <Avatar name={order.customerName} />
          <div className="min-w-0">
            <p className="ord-name">{order.customerName}</p>
            <p className="ord-sub">{orderRef(order)} · {order.customerPhone}</p>
          </div>
        </div>
        <div className="ord-gear">
          <p title={items}>{order.type === 'event_booking' && <Badge tone="violet">{order.eventType || 'Event'}</Badge>} {items}</p>
          <p className="ord-sub">
            {progress.total} unit{progress.total === 1 ? '' : 's'}
            {returning ? ` · ${progress.returned} back` : ''} · {order.days} day{order.days === 1 ? '' : 's'}
          </p>
          {returning && <span className="act-progress"><i style={{ width: `${progress.total ? (progress.returned / progress.total) * 100 : 0}%` }} /></span>}
        </div>
        <div className="ord-when">
          <p>{day(order.startDate)} → {day(order.endDate)}</p>
          <p className="ord-sub">{order.startTime || '—'} → {order.endTime || '—'}</p>
        </div>
        <div className="ord-status">
          <span className="flex flex-wrap gap-1">
            <Badge tone={summary.tone}>{summary.label}</Badge>
            {extraFlags.map(flag => <Badge key={flag} tone={flagMeta[flag].tone}>{flagMeta[flag].label}</Badge>)}
          </span>
          <p className="ord-headline">{summary.headline}</p>
        </div>
        <div className="ord-money">
          <p><strong>{money(order.totalAmount)}</strong> <Badge tone={summary.money.tone}>{summary.money.label}</Badge></p>
          <span className="ord-meter" aria-hidden="true"><i style={{ width: `${paidPercent}%` }} /></span>
          <p className="ord-sub">{summary.balance > 0 ? `${money(summary.balance)} due` : 'Nothing due'}</p>
        </div>
        <div className="ord-actions" onClick={event => event.stopPropagation()}>
          {summary.step && (
            <button type="button" className="act-primary" disabled={summary.stepDisabled} onClick={() => actions[summary.step!](order)}>{summary.stepLabel}</button>
          )}
          <button type="button" className="act-icon" onClick={() => onInvoice(order)} aria-label={`Invoice for ${order.customerName}`} title="Invoice">
            <AdminIcon name="billing" className="h-4 w-4" />
          </button>
          <button type="button" className="act-icon ord-chevron" onClick={onToggle} aria-expanded={open} aria-controls={panelId} aria-label={`${open ? 'Hide' : 'Show'} details for ${order.customerName}`}>▾</button>
        </div>
      </div>

      {open && (
        <div id={panelId} className="ord-panel">
          <p className="ord-next"><strong>Next:</strong> {summary.next}</p>
          <div className="ord-columns">
            <section>
              <h3>Items and money</h3>
              <ul className="ord-lines">
                {order.items.map((item, line) => (
                  <li key={`${item.gearId}-${line}`}>
                    <span>
                      {item.gearName} ×{item.quantity}
                      {order.returnedItems?.[item.gearId] ? <small> · {order.returnedItems[item.gearId]} back</small> : null}
                      {order.missingItems?.some(missing => missing.gearId === item.gearId) ? <small className="ord-bad"> · missing</small> : null}
                    </span>
                    <span>{item.includedAddon ? 'Included' : money(item.dailyRate * item.quantity * order.days)}</span>
                  </li>
                ))}
              </ul>
              <dl className="ui-totals">
                <div><dt>Subtotal</dt><dd>{money(calculateOrderTotal(order.items, order.days))}</dd></div>
                {Boolean(order.discountAmount) && <div><dt>Discount</dt><dd>−{money(order.discountAmount || 0)}</dd></div>}
                {getLateReturnFees(order) > 0 && <div><dt>Late fees</dt><dd>{money(getLateReturnFees(order))}</dd></div>}
                <div className="ui-total"><dt>Total</dt><dd>{money(order.totalAmount)}</dd></div>
                {getOrderPayments(order).map(payment => (
                  <div key={payment.paidAt}><dt>Paid {day(payment.paidAt)}</dt><dd>{money(payment.amount)}</dd></div>
                ))}
                <div className="ui-total"><dt>Balance</dt><dd className={summary.balance > 0 ? 'ui-due' : undefined}>{money(summary.balance)}</dd></div>
              </dl>
            </section>
            <section>
              <h3>Customer</h3>
              <p className="ui-strong">{order.customerName}</p>
              {[order.customerPhone, ...(order.additionalPhoneNumbers || [])].filter(Boolean).map(phone => (
                <p key={phone} className="ord-contact">
                  <span>{phone}</span>
                  <a href={`tel:${phone}`} className="ui-link">Call</a>
                  <a href={whatsAppLink(phone)} target="_blank" rel="noreferrer" className="ui-link">WhatsApp</a>
                </p>
              ))}
              {[order.customerEmail, ...(order.additionalEmailAddresses || [])].filter(Boolean).map(email => (
                <p key={email}><a href={`mailto:${email}`} className="ui-link">{email}</a></p>
              ))}
              {documents.length > 0 && (
                <>
                  <h3 className="mt-3">
                    ID documents
                    <button type="button" className="ui-link ml-2" onClick={() => setShowDocuments(shown => !shown)}>{showDocuments ? 'Hide' : 'Show'}</button>
                  </h3>
                  {documents.map((document, position) => (
                    <p key={`${document.type}-${position}`} className="ui-muted">
                      {document.customName || customerDocumentLabels[document.type]}: {showDocuments ? document.number : mask(document.number)}
                      {document.issuer ? ` · ${document.issuer}` : ''}
                    </p>
                  ))}
                </>
              )}
              {(order.squadDetails || order.equipmentDetails) && (
                <p className="ui-muted mt-2">{[order.squadDetails && `Squad: ${order.squadDetails}`, order.equipmentDetails && `Equipment: ${order.equipmentDetails}`].filter(Boolean).join(' · ')}</p>
              )}
              {order.type === 'event_booking' && (
                <>
                  <h3 className="mt-3">Squad</h3>
                  {order.venue && <p className="ui-muted">Venue: {order.venue}</p>}
                  <SquadPanel order={order} />
                </>
              )}
              {order.notes && <><h3 className="mt-3">Notes</h3><p className="whitespace-pre-line">{order.notes}</p></>}
            </section>
            <section>
              <h3>History</h3>
              <ul className="ui-timeline">
                {getActivityFeed([order]).map(event => (
                  <li key={event.id} data-tone={event.tone}>
                    <p>{event.title}</p>
                    <span>{event.detail}</span>
                    <time dateTime={event.at}>{formatDay(event.at)}, {formatTime(event.at)}</time>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="ord-tools">
            {summary.canTakePayment && <button type="button" className="admin-button admin-button-primary" onClick={() => actions.collect(order)}>Record payment</button>}
            <button type="button" className="admin-button" onClick={() => onInvoice(order)}>Invoice</button>
            {isOrderEditable(order) && <button type="button" className="admin-button" onClick={() => onEdit(order)}>Edit order</button>}
            <Link to="/admin/orders" state={{ newOrder: true, customer: { name: order.customerName, phone: order.customerPhone, email: order.customerEmail } }} className="admin-button">Repeat customer: new order</Link>
            <button
              type="button"
              className="admin-button admin-button-danger"
              disabled={Boolean(order.missingItems?.length)}
              title={order.missingItems?.length ? 'Resolve missing gear before deleting this order.' : 'Permanently delete this order.'}
              onClick={() => onDelete(order)}
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </article>
  );
};
