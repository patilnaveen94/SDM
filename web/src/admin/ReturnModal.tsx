import React, { useState } from 'react';
import {
  calculateLateReturnCharge,
  estimateExtension,
  getExtensionProblem,
  getOrderAmountPaid,
  getOrderBalance,
  getOrderReturnDeadline,
  getOutstandingOrderItems,
  Order,
  processReturn,
} from '../store/dataStore';
import { InvoiceModal } from './InvoiceModal';
import { Drawer } from './ui/kit';
import { toast } from './ui/feedback';

export function formatLateDuration(lateHours: number): string {
  const totalMinutes = Math.floor(lateHours * 60);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  return [
    days ? `${days} day${days === 1 ? '' : 's'}` : '',
    hours ? `${hours} hour${hours === 1 ? '' : 's'}` : '',
    minutes ? `${minutes} min` : '',
  ].filter(Boolean).join(' ') || 'less than a minute';
}

type Plan = 'keep' | 'extend' | 'missing';

const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;
const pad = (value: number) => String(value).padStart(2, '0');
const when = (date: string, time?: string) =>
  `${new Date(`${date}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}${time ? `, ${time}` : ''}`;
const units = (count: number) => `${count} item${count === 1 ? '' : 's'}`;

export const ReturnModal: React.FC<{ order: Order; onClose: () => void; onSaved?: () => void }> = ({ order, onClose, onSaved }) => {
  const outstanding = getOutstandingOrderItems(order);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [damaged, setDamaged] = useState(false);
  const [damageAmount, setDamageAmount] = useState('');
  const [damageNote, setDamageNote] = useState('');
  const [plan, setPlan] = useState<Plan>('keep');
  const [newEnd, setNewEnd] = useState(() => {
    // One day beyond whichever is later: the current return time or now.
    const next = new Date(Math.max(getOrderReturnDeadline(order).getTime() || 0, Date.now()) + 86400000);
    return { date: `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`, time: order.endTime || '18:00' };
  });
  const [extensionAmount, setExtensionAmount] = useState<string | null>(null);
  const [chargeLate, setChargeLate] = useState(true);
  const [payment, setPayment] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ order: Order; returned: string; pending: string } | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  const returnedItems = outstanding
    .map(item => ({ gearId: item.gearId, quantity: quantities[item.gearId] || 0 }))
    .filter(item => item.quantity > 0);
  const returningCount = returnedItems.reduce((sum, item) => sum + item.quantity, 0);
  const remaining = outstanding.flatMap(item => {
    const quantity = item.quantity - (quantities[item.gearId] || 0);
    return quantity > 0 ? [{ ...item, quantity }] : [];
  });
  const remainingCount = remaining.reduce((sum, item) => sum + item.quantity, 0);
  const outstandingCount = returningCount + remainingCount;
  const overdue = getOrderReturnDeadline(order).getTime() < Date.now();

  const extending = plan === 'extend' && remainingCount > 0 && order.type === 'rental';
  const estimate = extending ? estimateExtension(order, remaining, newEnd.date, newEnd.time) : { periods: 0, amount: 0 };
  const extensionCharge = extending ? Math.max(0, Number(extensionAmount ?? estimate.amount) || 0) : 0;
  const extensionProblem = extending ? getExtensionProblem(order, remaining, newEnd.date, newEnd.time) : '';

  const late = calculateLateReturnCharge(order, returnedItems);
  const lateCharge = chargeLate ? late.amount : 0;
  const damageCharge = damaged && returningCount ? Math.max(0, Number(damageAmount) || 0) : 0;

  const paid = getOrderAmountPaid(order);
  const newTotal = order.totalAmount + lateCharge + damageCharge + extensionCharge;
  const balance = Math.max(0, getOrderBalance(order) + lateCharge + damageCharge + extensionCharge);
  const collect = Number(payment) || 0;

  const nothingToSave = returningCount === 0 && !extending && !(plan === 'missing' && remainingCount);
  const action = returningCount === 0
    ? plan === 'missing' ? 'Record as missing' : 'Extend rental'
    : remainingCount === 0 ? 'Complete return' : `Receive ${units(returningCount)}`;

  const setQuantity = (gearId: string, quantity: number, max: number) => {
    setQuantities(current => ({ ...current, [gearId]: Math.min(max, Math.max(0, quantity)) }));
    setExtensionAmount(null);
    setError('');
  };
  const everything = () => { setQuantities(Object.fromEntries(outstanding.map(item => [item.gearId, item.quantity]))); setError(''); };

  const names = (items: Array<{ gearId: string; quantity: number }>) =>
    items.map(item => `${order.items.find(line => line.gearId === item.gearId)?.gearName || 'item'} ×${item.quantity}`).join(', ');

  const submit = () => {
    if (extensionProblem) return setError(extensionProblem);
    if (damaged && damageCharge > 0 && !damageNote.trim()) return setError('Describe the damage, so it can be shown on the invoice.');
    if (collect < 0 || collect > balance + 0.005) return setError(`You can collect up to ${money(balance)}.`);
    const pendingText = names(remaining);
    const updated = processReturn(order.id, {
      returnedItems,
      recordMissingItems: plan === 'missing' && remainingCount > 0,
      note: note.trim() || (returningCount ? `Returned ${names(returnedItems)}.` : plan === 'missing' ? `Missing: ${pendingText}.` : 'Rental extended.'),
      lateReturnCharge: lateCharge,
      lateHours: lateCharge ? late.lateHours : 0,
      damageCharge,
      damageNote: damaged && returningCount ? damageNote : '',
      extension: extending ? { endDate: newEnd.date, endTime: newEnd.time, amount: extensionCharge } : undefined,
      payment: collect,
    });
    if (!updated) return setError('This could not be saved. Refresh the page and try again.');
    setSaved({ order: updated, returned: names(returnedItems), pending: pendingText });
    toast(remainingCount ? 'Saved. The order stays open.' : 'Gear received.');
  };

  const close = () => { onClose(); if (saved) onSaved?.(); };

  const summaryText = saved ? [
    `Hello ${saved.order.customerName}, your SDM rental #${saved.order.id.slice(-6).toUpperCase()}:`,
    saved.returned && `Received: ${saved.returned}`,
    saved.pending && `Still with you: ${saved.pending} (due ${when(saved.order.endDate, saved.order.endTime)})`,
    `Total ${money(saved.order.totalAmount)}, paid ${money(getOrderAmountPaid(saved.order))}, balance ${money(getOrderBalance(saved.order))}.`,
  ].filter(Boolean).join('\n') : '';

  return (
    <>
      <Drawer
        title={saved ? 'Return recorded' : 'Receive gear'}
        subtitle={`${order.customerName} · #${order.id.slice(-6).toUpperCase()} · due ${when(order.endDate, order.endTime)}`}
        onClose={close}
        footer={saved ? (
          <button type="button" className="admin-button admin-button-primary rt-grow" onClick={close}>Done</button>
        ) : (
          <>
            <button type="button" className="admin-button" onClick={close}>Cancel</button>
            <button type="button" className="admin-button admin-button-primary rt-grow" disabled={nothingToSave} onClick={submit}>{action}</button>
          </>
        )}
      >
        {saved ? (
          <div className="rt-done" role="status">
            <span aria-hidden="true">✓</span>
            <h3>{getOutstandingOrderItems(saved.order).length && saved.order.status !== 'settled' && saved.order.status !== 'returned_pending_payment' ? 'Order stays open' : 'All gear is back'}</h3>
            <dl className="rt-bill">
              {saved.returned && <div><dt>Received now</dt><dd>{saved.returned}</dd></div>}
              {saved.pending && <div><dt>Still with customer</dt><dd>{saved.pending}<small>Due {when(saved.order.endDate, saved.order.endTime)}</small></dd></div>}
              <div><dt>Invoice total</dt><dd>{money(saved.order.totalAmount)}</dd></div>
              <div><dt>Paid</dt><dd>{money(getOrderAmountPaid(saved.order))}</dd></div>
              <div className="rt-total"><dt>Balance due</dt><dd>{money(getOrderBalance(saved.order))}</dd></div>
            </dl>
            <div className="rt-actions">
              <button type="button" className="admin-button" onClick={() => setInvoiceOpen(true)}>View invoice</button>
              <a className="admin-button" target="_blank" rel="noopener noreferrer" href={`https://wa.me/91${saved.order.customerPhone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(summaryText)}`}>Send summary on WhatsApp</a>
            </div>
          </div>
        ) : (
          <div className="rt">
            <section>
              <header>
                <h3><b>1</b> What came back?</h3>
                <button type="button" className="ui-link" onClick={everything}>Everything is back</button>
              </header>
              <ul>
                {outstanding.map(item => {
                  const value = quantities[item.gearId] || 0;
                  const taken = order.items.find(line => line.gearId === item.gearId)?.quantity || item.quantity;
                  return (
                    <li key={item.gearId} className="rt-line" data-on={value > 0}>
                      <span>
                        <strong>{item.gearName}</strong>
                        <small>{taken} taken · {taken - item.quantity} returned before · {item.quantity} with customer</small>
                      </span>
                      <span className="rt-stepper">
                        <button type="button" aria-label={`Return one less ${item.gearName}`} disabled={value === 0} onClick={() => setQuantity(item.gearId, value - 1, item.quantity)}>−</button>
                        <output aria-label={`${item.gearName} returning now`}>{value}</output>
                        <button type="button" aria-label={`Return one more ${item.gearName}`} disabled={value >= item.quantity} onClick={() => setQuantity(item.gearId, value + 1, item.quantity)}>+</button>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {returningCount > 0 && (
                <>
                  <label className="rt-check"><input type="checkbox" checked={damaged} onChange={event => { setDamaged(event.target.checked); setError(''); }} /> Something came back damaged</label>
                  {damaged && (
                    <div className="rt-fields">
                      <label>Damage charge (₹)<input type="number" min={0} inputMode="decimal" value={damageAmount} onChange={event => { setDamageAmount(event.target.value); setError(''); }} /></label>
                      <label>What is damaged<input value={damageNote} onChange={event => { setDamageNote(event.target.value); setError(''); }} placeholder="E.g. scratched front element" /></label>
                    </div>
                  )}
                </>
              )}
            </section>

            {remainingCount > 0 && (
              <section>
                <header><h3><b>2</b> The other {units(remainingCount)} of {outstandingCount}</h3></header>
                <div className="rt-plans" role="radiogroup" aria-label="What happens to the remaining gear">
                  {([
                    ['keep', overdue ? 'Still to come back' : 'Returns as agreed', overdue ? 'Already late. The late fee is added when it arrives.' : `Due ${when(order.endDate, order.endTime)}. No extra charge.`],
                    ...(order.type === 'rental' ? [['extend', 'Extend the rental', 'Set a new return time and charge for it.']] : []),
                    ['missing', 'Report missing', 'Keeps the order open and flags the gear.'],
                  ] as Array<[Plan, string, string]>).map(([value, title, hint]) => (
                    <button key={value} type="button" role="radio" aria-checked={plan === value} onClick={() => { setPlan(value); setError(''); }}>
                      <strong>{title}</strong>
                      <small>{hint}</small>
                    </button>
                  ))}
                </div>
                {extending && (
                  <>
                    <div className="rt-fields">
                      <label>New return date<input type="date" min={order.endDate} value={newEnd.date} onChange={event => { setNewEnd({ ...newEnd, date: event.target.value }); setExtensionAmount(null); setError(''); }} /></label>
                      <label>Time<input type="time" value={newEnd.time} onChange={event => { setNewEnd({ ...newEnd, time: event.target.value }); setExtensionAmount(null); setError(''); }} /></label>
                      <label>Extension charge (₹)<input type="number" min={0} inputMode="decimal" value={extensionAmount ?? String(estimate.amount)} onChange={event => setExtensionAmount(event.target.value)} /></label>
                    </div>
                    {extensionProblem
                      ? <p role="alert" className="ui-error">{extensionProblem}</p>
                      : <p className="rt-ok">✓ Free until then. {estimate.periods} extra {order.rentalHoursPerPeriod ? `${order.rentalHoursPerPeriod}-hour period` : 'day'}{estimate.periods === 1 ? '' : 's'} at the agreed rate is {money(estimate.amount)}. You can change the charge.</p>}
                  </>
                )}
              </section>
            )}

            <section>
              <header><h3><b>{remainingCount > 0 ? 3 : 2}</b> Billing</h3></header>
              {late.amount > 0 && (
                <label className="rt-check rt-late">
                  <input type="checkbox" checked={chargeLate} onChange={event => setChargeLate(event.target.checked)} />
                  {formatLateDuration(late.lateHours)} late. Charge a late fee of {money(late.amount)}
                </label>
              )}
              <dl className="rt-bill">
                <div><dt>Current invoice</dt><dd>{money(order.totalAmount)}</dd></div>
                {lateCharge > 0 && <div><dt>Late fee</dt><dd>+ {money(lateCharge)}</dd></div>}
                {extensionCharge > 0 && <div><dt>Extension</dt><dd>+ {money(extensionCharge)}</dd></div>}
                {damageCharge > 0 && <div><dt>Damage</dt><dd>+ {money(damageCharge)}</dd></div>}
                <div><dt>New total</dt><dd>{money(newTotal)}</dd></div>
                <div><dt>Already paid</dt><dd>− {money(paid)}</dd></div>
                <div className="rt-total"><dt>Balance due</dt><dd>{money(balance)}</dd></div>
              </dl>
              {balance > 0 && (
                <div className="rt-fields">
                  <label>Collect now (₹, optional)<input type="number" min={0} max={balance} inputMode="decimal" value={payment} onChange={event => { setPayment(event.target.value); setError(''); }} /></label>
                  <button type="button" className="admin-button" onClick={() => setPayment(String(balance))}>Full balance</button>
                </div>
              )}
              <div className="rt-fields">
                <label>Note (optional)<input value={note} onChange={event => setNote(event.target.value)} placeholder="Condition, who handed it over…" /></label>
              </div>
              {error && <p role="alert" className="ui-error">{error}</p>}
            </section>
          </div>
        )}
      </Drawer>
      {invoiceOpen && saved && <InvoiceModal order={saved.order} onClose={() => setInvoiceOpen(false)} />}
    </>
  );
};
