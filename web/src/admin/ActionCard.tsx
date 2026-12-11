import React from 'react';
import { getOutstandingOrderItems } from '../store/dataStore';
import { itemSummary, orderRef } from './activity';
import { AdminIcon } from './AdminIcon';
import { AttentionItem, describeOrder, flagMeta, unitProgress } from './attention';
import { whatsAppLink } from './customerDirectory';
import { OrderActions } from './useOrderActions';
import { Avatar, Badge, formatDay, money } from './ui/kit';

export const ActionCard: React.FC<{ item: AttentionItem; actions: OrderActions; index?: number; done?: boolean }> = ({ item, actions, index = 0, done }) => {
  const { order, flags } = item;
  const lead = flags[0];
  const summary = describeOrder(order);
  const tone = done ? 'success' : summary.tone;
  const { balance } = summary;
  const progress = unitProgress(order);
  const outstanding = itemSummary(getOutstandingOrderItems(order));
  const items = flags.includes('out') ? outstanding : itemSummary(order.items) || order.eventType || 'Booking';
  const due = `${formatDay(order.endDate, { day: 'numeric', month: 'short' })}${order.endTime ? `, ${order.endTime}` : ''}`;
  const headline = done ? 'Done' : summary.headline;

  const message = lead === 'payment' ? `Hi ${order.customerName}, a balance of ${money(balance)} is pending for order ${orderRef(order)}. Thank you.`
    : lead === 'overdue' || lead === 'partial' || lead === 'missing' ? `Hi ${order.customerName}, the following gear was due back on ${due}: ${outstanding}. Please return it or call us.`
    : lead === 'handover' ? `Hi ${order.customerName}, your gear for order ${orderRef(order)} is ready for pick-up.`
    : lead === 'dueToday' ? `Hi ${order.customerName}, a reminder that your rented gear is due back today${order.endTime ? ` by ${order.endTime}` : ''}.`
    : `Hi ${order.customerName},`;

  return (
    <article className="act" data-tone={tone} data-done={done} style={{ '--i': Math.min(index, 10) } as React.CSSProperties}>
      <button type="button" className="act-main" onClick={() => actions.view(order)} aria-label={`Open order ${orderRef(order)} for ${order.customerName}`}>
        <Avatar name={order.customerName} />
        <span className="act-text">
          <span className="act-title">
            <strong>{order.customerName}</strong>
            {!done && flags.filter(flag => flag !== 'out' && flag !== 'upcoming').map(flag => <Badge key={flag} tone={flagMeta[flag].tone}>{flagMeta[flag].label}</Badge>)}
          </span>
          <span className="act-headline">{headline}</span>
          <span className="act-items">{orderRef(order)} · {items}</span>
          {!done && (flags.includes('partial') || flags.includes('missing')) && (
            <span className="act-progress" role="img" aria-label={`${progress.returned} of ${progress.total} units returned`}>
              <i style={{ width: `${progress.total ? (progress.returned / progress.total) * 100 : 0}%` }} />
            </span>
          )}
          {!done && order.missingNote && <span className="act-note">Missing: {order.missingNote}</span>}
        </span>
      </button>
      <div className="act-actions">
        {order.customerPhone && (
          <>
            <a className="act-icon" href={`tel:${order.customerPhone}`} aria-label={`Call ${order.customerName}`} title="Call">
              <AdminIcon name="phone" className="h-4 w-4" />
            </a>
            <a className="act-icon" href={`${whatsAppLink(order.customerPhone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${order.customerName}`} title="WhatsApp with a ready message">
              <AdminIcon name="chat" className="h-4 w-4" />
            </a>
          </>
        )}
        {done ? <span className="act-done">✓</span>
          : summary.step && (
            <button type="button" className="act-primary" disabled={summary.stepDisabled} onClick={() => actions[summary.step!](order)}>{summary.stepLabel}</button>
          )}
      </div>
    </article>
  );
};
