import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CustomerDocument, deleteCustomerProfile, getCustomerProfiles, getOrderBalance, saveCustomerProfile } from '../store/dataStore';
import { getActivityFeed, itemSummary, orderRef } from './activity';
import { orderStage } from './attention';
import { CustomerSummary, customerTags, whatsAppLink } from './customerDirectory';
import { confirmAction, toast } from './ui/feedback';
import { Avatar, Badge, Drawer, EmptyState, formatDay, formatTime, money, Segmented, Stat } from './ui/kit';

type ProfileTab = 'overview' | 'orders' | 'timeline';

const maskNumber = (value: string) => value.length <= 4 ? '••••' : `••••${value.slice(-4)}`;

export const CustomerProfileDrawer: React.FC<{
  customer: CustomerSummary;
  onClose: () => void;
  onChanged: () => void;
  onOpenOrder: (orderId: string) => void;
}> = ({ customer, onClose, onChanged, onOpenOrder }) => {
  const navigate = useNavigate();
  const profile = getCustomerProfiles().find(item => (item.phone || item.id) === customer.key);
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(customer.name);
  const [email, setEmail] = useState(customer.email);
  const [notes, setNotes] = useState(profile?.notes || '');
  const [revealed, setRevealed] = useState(false);

  const documents: CustomerDocument[] = profile?.documents?.length
    ? profile.documents
    : customer.orders.find(order => order.customerDocuments?.length)?.customerDocuments || [];
  const gearCounts = new Map<string, number>();
  customer.orders.forEach(order => order.items.forEach(item => {
    if (!item.includedAddon) gearCounts.set(item.gearName, (gearCounts.get(item.gearName) || 0) + item.quantity);
  }));
  const favourites = Array.from(gearCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const firstOrder = customer.orders.reduce((first, order) => !first || order.createdAt < first ? order.createdAt : first, '');
  const average = customer.orders.length ? customer.billed / customer.orders.length : 0;

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !customer.phone) return;
    saveCustomerProfile({ ...(profile || { documents }), name: name.trim(), phone: customer.phone, email: email.trim(), notes: notes.trim() });
    setEditing(false);
    toast('Customer profile saved.');
    onChanged();
  };

  const removeProfile = async () => {
    if (!profile) return;
    const accepted = await confirmAction({
      title: 'Delete saved profile?',
      message: `Notes and saved details for ${customer.name} will be removed. Their orders are kept.`,
      confirmLabel: 'Delete profile',
      danger: true,
    });
    if (!accepted) return;
    deleteCustomerProfile(profile.id);
    toast('Saved profile deleted.');
    onChanged();
    if (customer.orders.length === 0) onClose();
  };

  return (
    <Drawer
      wide
      onClose={onClose}
      title={<span className="flex items-center gap-3"><Avatar name={customer.name} large /><span className="min-w-0 truncate">{customer.name}</span></span>}
      subtitle={(
        <span className="flex flex-wrap items-center gap-2">
          {customerTags(customer).map(tag => <Badge key={tag.label} tone={tag.tone}>{tag.label}</Badge>)}
          <span>{[customer.phone, customer.email].filter(Boolean).join(' · ')}</span>
        </span>
      )}
      footer={(
        <>
          <button type="button" className="admin-button admin-button-primary" onClick={() => navigate('/admin/orders', { state: { newOrder: true, customer: { name: customer.name, phone: customer.phone, email: customer.email } } })}>New order</button>
          {customer.phone && <a className="admin-button" href={`tel:${customer.phone}`}>Call</a>}
          {customer.phone && <a className="admin-button" href={whatsAppLink(customer.phone)} target="_blank" rel="noreferrer">WhatsApp</a>}
          {customer.email && <a className="admin-button" href={`mailto:${customer.email}`}>Email</a>}
        </>
      )}
    >
      <div className="ui-stats ui-stats-tight">
        <Stat label="Lifetime billed" value={money(customer.billed)} />
        <Stat label="Balance due" value={money(customer.outstanding)} tone={customer.outstanding > 0 ? 'warning' : 'success'} />
        <Stat label="Orders" value={customer.orders.length} />
        <Stat label="Average order" value={money(Math.round(average))} />
      </div>

      <Segmented
        label="Customer sections"
        value={tab}
        onChange={setTab}
        options={[{ value: 'overview', label: 'Overview' }, { value: 'orders', label: 'Orders', count: customer.orders.length }, { value: 'timeline', label: 'Timeline' }]}
      />

      {tab === 'overview' && (
        <>
          <div className="ui-section">
            <div className="ui-section-head">
              <h3>Profile and notes</h3>
              {!editing && customer.phone && <button type="button" className="ui-link" onClick={() => setEditing(true)}>Edit</button>}
            </div>
            {editing ? (
              <form onSubmit={save} className="ui-form">
                <label>Name<input required value={name} onChange={event => setName(event.target.value)} /></label>
                <label>Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
                <label className="ui-form-wide">Internal notes<textarea rows={4} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Preferences, deposit terms, things to watch for" /></label>
                <div className="ui-form-wide flex gap-2">
                  <button type="submit" className="admin-button admin-button-primary">Save</button>
                  <button type="button" className="admin-button" onClick={() => setEditing(false)}>Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <p className="whitespace-pre-line">{profile?.notes || <span className="ui-muted">No notes yet.</span>}</p>
                <dl className="ui-facts mt-3">
                  <div><dt>Customer since</dt><dd>{formatDay(firstOrder)}</dd></div>
                  <div><dt>Last order</dt><dd>{formatDay(customer.lastOrderAt)}</dd></div>
                  <div><dt>Collected</dt><dd>{money(customer.collected)}</dd></div>
                </dl>
              </>
            )}
          </div>

          <div className="ui-section">
            <h3>Most rented</h3>
            {favourites.length === 0 ? <p className="ui-muted">No rentals yet.</p> : (
              <ul className="ui-rows">
                {favourites.map(([gear, count]) => <li key={gear}><span>{gear}</span><strong>×{count}</strong></li>)}
              </ul>
            )}
          </div>

          <div className="ui-section">
            <div className="ui-section-head">
              <h3>Identity documents</h3>
              {documents.length > 0 && <button type="button" className="ui-link" aria-pressed={revealed} onClick={() => setRevealed(!revealed)}>{revealed ? 'Hide numbers' : 'Show numbers'}</button>}
            </div>
            {documents.length === 0 ? <p className="ui-muted">None on file.</p> : (
              <ul className="ui-rows">
                {documents.map((document, index) => (
                  <li key={`${document.type}-${index}`}>
                    <span className="capitalize">{document.customName || document.type.replace(/_/g, ' ')}</span>
                    <strong>{revealed ? document.number : maskNumber(document.number)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {profile && <button type="button" className="ui-link ui-link-danger" onClick={removeProfile}>Delete saved profile</button>}
        </>
      )}

      {tab === 'orders' && (customer.orders.length === 0 ? <EmptyState title="No orders yet" /> : (
        <ul className="ui-schedule">
          {customer.orders.map(order => (
            <li key={order.id}>
              <button type="button" onClick={() => onOpenOrder(order.id)} data-tone={orderStage(order).tone}>
                <span className="min-w-0 flex-1">
                  <strong>{orderRef(order)} · {formatDay(order.startDate)}</strong>
                  <span>{itemSummary(order.items) || order.eventType}</span>
                </span>
                <span className="text-right">
                  <strong>{money(order.totalAmount)}</strong>
                  <Badge tone={orderStage(order).tone}>{getOrderBalance(order) > 0 ? `${money(getOrderBalance(order))} due` : orderStage(order).label}</Badge>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ))}

      {tab === 'timeline' && (customer.orders.length === 0 ? <EmptyState title="No history yet" /> : (
        <ul className="ui-timeline">
          {getActivityFeed(customer.orders).map(event => (
            <li key={event.id} data-tone={event.tone}>
              <button type="button" onClick={() => onOpenOrder(event.order.id)}>
                <p>{event.title} · {orderRef(event.order)}</p>
                <span>{event.detail}</span>
                <time dateTime={event.at}>{formatDay(event.at)}, {formatTime(event.at)}</time>
              </button>
            </li>
          ))}
        </ul>
      ))}
    </Drawer>
  );
};
