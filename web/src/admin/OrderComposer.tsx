import React, { useEffect, useState } from 'react';
import {
  calculateDays,
  calculateEndDateTime,
  calculateOrderDays,
  calculateOrderTotal,
  createAvailabilityChecker,
  createOrder,
  CustomerDocument,
  CustomerDocumentType,
  CustomerProfile,
  GearItem,
  getCustomerProfiles,
  getGearInventory,
  getOrderAmountPaid,
  markQuoteRequestConverted,
  Order,
  OrderItem,
  QuoteRequest,
  saveCustomerProfile,
  searchCustomersByName,
  SquadMember,
  updateOrder,
} from '../store/dataStore';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { orderRef } from './activity';
import { AdminIcon } from './AdminIcon';
import { dayRange, holder, lineWarnings } from './availabilityText';
import { whatsAppLink } from './customerDirectory';
import { categoryInfo } from './gearMeta';
import { SquadPanel } from './SquadPanel';
import { SquadPicker } from './SquadPicker';
import { customerDocumentLabels, getOrderDocuments, getProfileDocuments } from './orderDocuments';
import { confirmAction, toast } from './ui/feedback';
import { addDays, formatDay, money, toDateKey } from './ui/kit';

const DEFAULT_TIME = '10:00';

export interface ComposerSeed {
  order?: Order;
  quote?: QuoteRequest;
  customer?: { name: string; phone: string; email: string };
}

function initialForm({ order, quote, customer }: ComposerSeed) {
  const blank = {
    type: 'rental' as Order['type'],
    name: customer?.name || '',
    phone: customer?.phone || '',
    email: customer?.email || '',
    phones: [] as string[],
    emails: [] as string[],
    documents: [] as CustomerDocument[],
    startDate: '',
    startTime: DEFAULT_TIME,
    endDate: '',
    endTime: DEFAULT_TIME,
    items: [] as OrderItem[],
    eventType: '',
    squad: '',
    crew: [] as SquadMember[],
    venue: '',
    equipment: '',
    notes: '',
    discount: 0,
    paid: 0,
  };
  if (order) {
    return {
      ...blank,
      type: order.type,
      name: order.customerName,
      phone: order.customerPhone,
      email: order.customerEmail,
      phones: order.additionalPhoneNumbers || [],
      emails: order.additionalEmailAddresses || [],
      documents: getOrderDocuments(order),
      startDate: order.startDate,
      startTime: order.startTime || DEFAULT_TIME,
      endDate: order.endDate,
      endTime: order.endTime || order.startTime || DEFAULT_TIME,
      items: order.items.map(item => ({ ...item })),
      eventType: order.eventType || '',
      squad: order.squadDetails || '',
      crew: (order.squad || []).map(member => ({ ...member })),
      venue: order.venue || '',
      equipment: order.equipmentDetails || '',
      notes: order.notes || '',
      discount: order.discountAmount || 0,
      paid: getOrderAmountPaid(order),
    };
  }
  if (quote) {
    const rental = quote.requestType === 'rental';
    return {
      ...blank,
      type: (rental ? 'rental' : 'event_booking') as Order['type'],
      name: quote.customerName,
      phone: quote.customerPhone,
      email: quote.customerEmail,
      items: rental ? quote.rentalItems || [] : [],
      startDate: quote.requestedDate,
      startTime: quote.requestedStartTime || (rental ? DEFAULT_TIME : ''),
      endDate: rental
        ? quote.requestedEndDate && quote.requestedEndDate > quote.requestedDate
          ? quote.requestedEndDate
          : calculateEndDateTime(quote.requestedDate, DEFAULT_TIME, 24).endDate
        : quote.requestedEndDate || quote.requestedDate,
      endTime: quote.requestedEndTime || (rental ? DEFAULT_TIME : ''),
      eventType: quote.eventType,
      squad: quote.squadDetails || '',
      equipment: quote.equipmentDetails || '',
      notes: quote.message,
    };
  }
  return blank;
}

const nowTime = () => new Date().toTimeString().slice(0, 5);

const Step: React.FC<{ number: number; title: string; done: boolean; children: React.ReactNode }> = ({ number, title, done, children }) => (
  <section className="oc-step" data-done={done} style={{ '--i': number } as React.CSSProperties}>
    <header><span aria-hidden="true">{done ? '✓' : number}</span><h3>{title}</h3></header>
    {children}
  </section>
);

const Stepper: React.FC<{ name: string; value: number; max: number; onChange: (change: number) => void; onRemove: () => void }> = ({ name, value, max, onChange, onRemove }) => (
  <span className="oc-stepper">
    <button type="button" aria-label={value <= 1 ? `Remove ${name}` : `Decrease ${name} quantity`} onClick={() => value <= 1 ? onRemove() : onChange(-1)}>{value <= 1 ? '×' : '−'}</button>
    <span aria-label={`${name} quantity`}>{value}</span>
    <button type="button" aria-label={`Increase ${name} quantity`} disabled={value >= max} onClick={() => onChange(1)}>+</button>
  </span>
);

export const OrderComposer: React.FC<{ seed: ComposerSeed; onClose: () => void; onInvoice: (order: Order) => void }> = ({ seed, onClose, onInvoice }) => {
  const [current, setCurrent] = useState(seed);
  const [form, setForm] = useState(() => initialForm(seed));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [gearSearch, setGearSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [suggestions, setSuggestions] = useState<CustomerProfile[]>([]);
  const [remember, setRemember] = useState(true);
  const [created, setCreated] = useState<Order | null>(null);
  useBodyScrollLock(true);

  const editing = current.order;
  const quoteId = current.quote?.id;
  const gear = getGearInventory();
  const rental = form.type === 'rental';

  const set = (changes: Partial<typeof form>) => {
    setForm(previous => ({ ...previous, ...changes }));
    setDirty(true);
    setError('');
  };

  const close = async () => {
    if (dirty && !created && !await confirmAction({ title: 'Discard this order?', message: 'What you have entered will be lost.', confirmLabel: 'Discard', danger: true })) return;
    onClose();
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const layers = document.querySelectorAll('[aria-modal="true"]');
      if (event.key === 'Escape' && layers.length === 1) close();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const days = rental
    ? form.startDate && form.endDate && form.startTime && form.endTime
      ? calculateOrderDays({ ...form, rentalHoursPerPeriod: 24 })
      : 0
    : form.startDate && form.endDate ? calculateDays(form.startDate, form.endDate) : 0;
  const subtotal = calculateOrderTotal(form.items, days);
  const discount = Math.min(Math.max(0, form.discount), subtotal);
  const total = subtotal - discount;
  const paid = Math.min(Math.max(0, form.paid), total);
  const balance = Math.max(0, total - paid);

  const datesChosen = Boolean(form.startDate && form.endDate && form.startTime && form.endTime && days > 0
    && new Date(`${form.endDate}T${form.endTime}`) > new Date(`${form.startDate}T${form.startTime}`));
  const period = datesChosen ? { startDate: form.startDate, startTime: form.startTime, endDate: form.endDate, endTime: form.endTime } : null;
  const checkGear = createAvailabilityChecker(editing?.id);
  const checks = new Map(gear.map(item => [item.id, checkGear(item.id, period)]));
  const sameDates = editing?.type === 'rental'
    && editing.startDate === form.startDate && editing.startTime === form.startTime
    && editing.endDate === form.endDate && editing.endTime === form.endTime;
  const heldByThisOrder = (gearId: string) => editing?.type === 'rental'
    ? editing.items.filter(line => line.gearId === gearId).reduce((sum, line) => sum + line.quantity, 0)
    : 0;
  /** The most units this order may take. Events do not take stock, so only rentals are limited by dates. */
  const available = (item: GearItem) => {
    if (!rental) return item.totalStock;
    const free = checks.get(item.id)?.free ?? 0;
    return sameDates ? Math.max(free, heldByThisOrder(item.id)) : free;
  };

  const addItem = (item: GearItem) => set({ items: [...form.items, { gearId: item.id, gearName: item.name, quantity: 1, dailyRate: item.dailyRate }] });
  const changeQuantity = (gearId: string, change: number) => {
    const item = gear.find(candidate => candidate.id === gearId);
    if (!item) return;
    const maximum = Math.max(1, available(item));
    set({ items: form.items.map(line => line.gearId === gearId ? { ...line, quantity: Math.min(Math.max(1, line.quantity + change), maximum) } : line) });
  };
  const removeItem = (gearId: string) => set({ items: form.items.filter(line => line.gearId !== gearId && line.bundleWithGearId !== gearId) });
  const bundle = (cameraId: string, accessory: GearItem) => {
    const line = { gearId: accessory.id, gearName: accessory.name, quantity: 1, dailyRate: 0, includedAddon: true, bundleWithGearId: cameraId };
    set({
      items: form.items.some(item => item.gearId === accessory.id)
        ? form.items.map(item => item.gearId === accessory.id ? { ...item, dailyRate: 0, includedAddon: true, bundleWithGearId: cameraId } : item)
        : [...form.items, line],
    });
  };

  const setStart = (startDate: string, startTime = form.startTime) => {
    const changes: Partial<typeof form> = { startDate, startTime };
    if (rental && startDate && startTime) {
      // Keep the chosen number of days when the pick-up moves.
      const periods = form.startDate && days ? days : 1;
      const back = calculateEndDateTime(startDate, startTime, 24 * periods);
      changes.endDate = back.endDate;
      changes.endTime = back.endTime;
    }
    set(changes);
  };
  const setLength = (length: number) => {
    if (!form.startDate) return;
    if (!rental) {
      set({ endDate: addDays(form.startDate, length - 1) });
      return;
    }
    const back = calculateEndDateTime(form.startDate, form.startTime || DEFAULT_TIME, 24 * length);
    set({ endDate: back.endDate, endTime: back.endTime });
  };

  const typeName = (value: string) => {
    set({ name: value });
    setSuggestions(value.length >= 2 ? searchCustomersByName(value) : []);
  };
  const fill = (profile: CustomerProfile) => {
    set({
      name: profile.name,
      phone: profile.phone,
      email: profile.email,
      phones: profile.additionalPhoneNumbers || [],
      emails: profile.additionalEmailAddresses || [],
      documents: getProfileDocuments(profile),
    });
    setSuggestions([]);
  };
  const recent = getCustomerProfiles().slice().sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated)).slice(0, 4);
  const setDocument = (index: number, changes: Partial<CustomerDocument>) =>
    set({ documents: form.documents.map((document, position) => position === index ? { ...document, ...changes } : document) });

  const customerReady = Boolean(form.name.trim() && form.phone.trim());
  const scheduleReady = datesChosen;
  const maximumFor = (gearId: string) => {
    const item = gear.find(candidate => candidate.id === gearId);
    return item ? available(item) : 0;
  };
  const short = rental ? form.items.find(line => line.quantity > maximumFor(line.gearId)) : undefined;
  const range = period ? dayRange(period.startDate, period.endDate) : '';
  const warnings = !period ? [] : form.items.flatMap(line => {
    const check = checks.get(line.gearId);
    if (!check) return [];
    if (rental) return line.quantity <= maximumFor(line.gearId) ? lineWarnings(line, check) : [];
    return line.quantity > check.free ? [`${line.gearName}: also booked for rental ${range} (${check.clashes.map(holder).join('; ')}).`] : [];
  });
  const gearReady = form.items.length > 0 && !short;
  const missing = [
    !customerReady && 'customer name and phone',
    !scheduleReady && (rental ? 'a valid pick-up and return' : 'a valid event start and end'),
    !form.items.length && 'at least one item',
    short && `enough quantity of ${short.gearName}${range ? ` ${range}` : ''}`,
    !rental && !form.eventType.trim() && 'the event type',
  ].filter(Boolean) as string[];

  const save = async () => {
    if (missing.length) {
      setError(`Still needed: ${missing.join(', ')}.`);
      return;
    }
    if (warnings.length && !await confirmAction({
      title: 'Check before saving',
      message: warnings.join('\n'),
      confirmLabel: editing ? 'Save anyway' : 'Book anyway',
    })) return;
    const documents = form.documents
      .filter(document => document.number.trim())
      .map(document => ({
        ...document,
        number: document.number.trim(),
        issuer: document.issuer?.trim() || undefined,
        customName: document.customName?.trim() || undefined,
      }));
    const numberOf = (type: CustomerDocumentType) => documents.find(document => document.type === type)?.number;
    const phones = form.phones.map(value => value.trim()).filter(Boolean);
    const emails = form.emails.map(value => value.trim()).filter(Boolean);
    const details = {
      type: form.type,
      customerName: form.name,
      customerPhone: form.phone,
      customerEmail: form.email,
      additionalPhoneNumbers: phones,
      additionalEmailAddresses: emails,
      customerDocuments: documents,
      customerAadhaar: numberOf('aadhaar'),
      customerPan: numberOf('pan'),
      items: form.items,
      startDate: form.startDate,
      startTime: form.startTime,
      endDate: form.endDate,
      endTime: form.endTime,
      eventType: rental ? undefined : form.eventType,
      squadDetails: rental ? undefined : form.squad.trim() || undefined,
      squad: rental ? undefined : form.crew,
      venue: rental ? undefined : form.venue.trim() || undefined,
      equipmentDetails: rental ? undefined : form.equipment.trim() || undefined,
      notes: form.notes || undefined,
      discountAmount: discount,
      rentalHoursPerPeriod: rental ? 24 as const : undefined,
    };

    if (editing) {
      if (!updateOrder(editing.id, details)) {
        setError('The order could not be updated. Check that the order is still active and enough gear is available.');
        return;
      }
      toast('Order updated.');
      onClose();
      return;
    }
    const order = createOrder({ ...details, amountPaid: paid });
    if (remember) {
      // Only filled-in fields are written, so saving never blanks details already on file.
      saveCustomerProfile({
        name: form.name.trim(),
        phone: form.phone,
        email: form.email || getCustomerProfiles().find(profile => profile.phone === form.phone)?.email || '',
        ...(phones.length ? { additionalPhoneNumbers: phones } : {}),
        ...(emails.length ? { additionalEmailAddresses: emails } : {}),
        ...(documents.length ? { documents } : {}),
        ...(numberOf('aadhaar') ? { aadhaar: numberOf('aadhaar') } : {}),
        ...(numberOf('pan') ? { pan: numberOf('pan') } : {}),
      });
    }
    if (quoteId) {
      if (!markQuoteRequestConverted(quoteId, order.id)) {
        toast('The order was created, but the inquiry could not be marked as converted. Please update the inquiry from the dashboard.', 'danger');
      }
      if (form.email.trim()) {
        const body = [
          `Hi ${form.name},`,
          '',
          'Your gear rental order is approved.',
          `Order: ${order.id}`,
          `Gear: ${form.items.map(item => `${item.gearName} ×${item.quantity}`).join(', ')}`,
          `Rental dates: ${form.startDate} ${form.startTime} to ${form.endDate} ${form.endTime}`,
          `Order total: ${money(order.totalAmount)}`,
          `Amount paid: ${money(order.amountPaid || 0)}`,
          `Balance due: ${money(order.totalAmount - (order.amountPaid || 0))}`,
          '',
          'Please contact us if you have any questions.',
        ].join('\n');
        window.open(`mailto:${form.email.trim()}?subject=${encodeURIComponent(`Your SDM rental order ${order.id} is approved`)}&body=${encodeURIComponent(body)}`, '_blank');
      }
    }
    setCreated(order);
  };

  const startAnother = () => {
    setCurrent({});
    setForm(initialForm({}));
    setDirty(false);
    setCreated(null);
  };

  const categories = Array.from(new Set(gear.filter(item => item.category !== 'accessory').map(item => item.category)));
  const term = gearSearch.trim().toLowerCase();
  const catalogue = gear.filter(item => item.category !== 'accessory'
    && (category === 'all' || item.category === category)
    && `${item.name} ${item.brand} ${item.category} ${item.serialNumber || ''}`.toLowerCase().includes(term));
  const accessories = gear.filter(item => item.category === 'accessory');
  const cameras = form.items.filter(line => gear.find(item => item.id === line.gearId)?.category === 'camera');
  const title =editing ? `Edit order ${orderRef(editing)}` : quoteId ? 'Enquiry to order' : 'New order';

  if (created) {
    const message = `Hi ${created.customerName}, your order ${orderRef(created)} is confirmed. Pick-up ${formatDay(created.startDate)} ${created.startTime}, return ${formatDay(created.endDate)} ${created.endTime}. Total ${money(created.totalAmount)}, paid ${money(created.amountPaid || 0)}. Thank you.`;
    return (
      <div className="oc-backdrop">
        <div role="dialog" aria-modal="true" aria-labelledby="order-form-title" className="oc-success">
          <span className="oc-success-mark" aria-hidden="true">✓</span>
          <h2 id="order-form-title">Order created</h2>
          <p>{orderRef(created)} · {created.customerName} · {money(created.totalAmount)}</p>
          {Boolean(created.squad?.length) && <SquadPanel order={created} />}
          <div>
            <button type="button" className="admin-button" onClick={() => onInvoice(created)}>Invoice</button>
            <a className="admin-button" href={`${whatsAppLink(created.customerPhone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">WhatsApp confirmation</a>
            <button type="button" className="admin-button" onClick={startAnother}>Another order</button>
            <button type="button" className="admin-button admin-button-primary" onClick={onClose}>Done</button>
          </div>
        </div>
      </div>
    );
  }

  const submitLabel = editing ? 'Save changes' : quoteId ? 'Convert to order' : 'Create order';

  return (
    <div className="oc-backdrop">
      <div role="dialog" aria-modal="true" aria-labelledby="order-form-title" className="oc">
        <header className="oc-header">
          <div className="min-w-0">
            <h2 id="order-form-title">{title}</h2>
            <p>{editing ? 'Payment and return history are kept.' : quoteId ? 'Check the request, then convert it.' : 'Customer, dates, gear. The total updates as you go.'}</p>
          </div>
          <div className="ui-segmented ml-auto" role="group" aria-label="Order type">
            <button type="button" aria-pressed={rental} onClick={() => set({ type: 'rental' })}>Rental</button>
            <button type="button" aria-pressed={!rental} onClick={() => set({ type: 'event_booking' })}>Event</button>
          </div>
          <button type="button" className="admin-icon-button" aria-label="Close create order" onClick={close}><AdminIcon name="close" /></button>
        </header>

        <div className="oc-body">
          <div className="oc-main">
            <Step number={1} title="Customer" done={customerReady}>
              {!form.name && recent.length > 0 && (
                <div className="oc-chips" aria-label="Recent customers">
                  {recent.map(profile => <button key={profile.id} type="button" onClick={() => fill(profile)}>{profile.name}</button>)}
                </div>
              )}
              <div className="oc-grid">
                <label className="oc-field oc-suggest">
                  Name *
                  <input placeholder="Customer Name *" value={form.name} autoComplete="off" onChange={event => typeName(event.target.value)} onBlur={() => setTimeout(() => setSuggestions([]), 150)} />
                  {suggestions.length > 0 && (
                    <span className="oc-suggestions">
                      {suggestions.map(profile => (
                        <button key={profile.id} type="button" onMouseDown={event => event.preventDefault()} onClick={() => fill(profile)}>
                          <strong>{profile.name}</strong>
                          <small>{[profile.phone, profile.email].filter(Boolean).join(' · ')}</small>
                        </button>
                      ))}
                    </span>
                  )}
                </label>
                <label className="oc-field">Primary phone *<input type="tel" inputMode="tel" placeholder="Phone number" value={form.phone} onChange={event => set({ phone: event.target.value })} /></label>
                <label className="oc-field">Primary email<input type="email" placeholder="Email address" value={form.email} onChange={event => set({ email: event.target.value })} /></label>
              </div>
              {(['phones', 'emails'] as const).map(key => form[key].map((value, index) => (
                <div key={`${key}-${index}`} className="oc-inline">
                  <label className="oc-field">
                    {key === 'phones' ? 'Additional phone' : 'Additional email'} {index + 1}
                    <input type={key === 'phones' ? 'tel' : 'email'} value={value} onChange={event => set({ [key]: form[key].map((entry, position) => position === index ? event.target.value : entry) })} />
                  </label>
                  <button type="button" className="ui-link ui-link-danger" onClick={() => set({ [key]: form[key].filter((_, position) => position !== index) })}>Remove</button>
                </div>
              )))}
              {form.documents.map((document, index) => (
                <div key={`document-${index}`} className="oc-document">
                  <label className="oc-field">
                    Document type
                    <select value={document.type} onChange={event => {
                      const type = event.target.value as CustomerDocumentType;
                      setDocument(index, { type, customName: type === 'other' ? document.customName : undefined });
                    }}>
                      {Object.entries(customerDocumentLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                    </select>
                  </label>
                  {document.type === 'other' && <label className="oc-field">Document name<input value={document.customName || ''} onChange={event => setDocument(index, { customName: event.target.value })} /></label>}
                  <label className="oc-field">Number<input value={document.number} onChange={event => setDocument(index, { number: event.target.value })} /></label>
                  <label className="oc-field">Issued by<input value={document.issuer || ''} onChange={event => setDocument(index, { issuer: event.target.value })} /></label>
                  <button type="button" className="ui-link ui-link-danger" onClick={() => set({ documents: form.documents.filter((_, position) => position !== index) })}>Remove</button>
                </div>
              ))}
              <div className="oc-chips">
                <button type="button" onClick={() => set({ phones: [...form.phones, ''] })}>+ Phone</button>
                <button type="button" onClick={() => set({ emails: [...form.emails, ''] })}>+ Email</button>
                <button type="button" onClick={() => set({ documents: [...form.documents, { type: 'aadhaar', number: '' }] })}>+ ID document</button>
              </div>
              {!rental && (
                <div className="oc-grid">
                  <label className="oc-field">Event type *<input placeholder="Wedding, corporate…" value={form.eventType} onChange={event => set({ eventType: event.target.value })} /></label>
                  <label className="oc-field">Venue<input placeholder="Hall name and area" value={form.venue} onChange={event => set({ venue: event.target.value })} /></label>
                  <label className="oc-field">Crew requirement<textarea rows={2} value={form.squad} onChange={event => set({ squad: event.target.value })} /></label>
                  <label className="oc-field">Equipment required<textarea rows={2} value={form.equipment} onChange={event => set({ equipment: event.target.value })} /></label>
                </div>
              )}
            </Step>

            <Step number={2} title={rental ? 'Pick-up and return' : 'Event dates'} done={scheduleReady}>
              <div className="oc-chips">
                <button type="button" onClick={() => setStart(toDateKey(new Date()), nowTime())}>Pick-up now</button>
                <button type="button" onClick={() => setStart(toDateKey(new Date()), form.startTime || DEFAULT_TIME)}>Today</button>
                <button type="button" onClick={() => setStart(addDays(toDateKey(new Date()), 1), form.startTime || DEFAULT_TIME)}>Tomorrow</button>
              </div>
              <div className="oc-grid oc-grid-4">
                <label className="oc-field">{rental ? 'Pick-up date *' : 'Start date *'}<input id="order-start-date" type="date" value={form.startDate} onChange={event => setStart(event.target.value)} /></label>
                <label className="oc-field">Time *<input id="order-start-time" type="time" value={form.startTime} onChange={event => setStart(form.startDate, event.target.value)} /></label>
                <label className="oc-field">{rental ? 'Return date *' : 'End date *'}<input id="order-return-date" type="date" min={form.startDate || undefined} value={form.endDate} onChange={event => set({ endDate: event.target.value })} /></label>
                <label className="oc-field">Time *<input id="order-return-time" type="time" value={form.endTime} onChange={event => set({ endTime: event.target.value })} /></label>
              </div>
              <div className="oc-chips">
                {[1, 2, 3, 5, 7].map(length => (
                  <button key={length} type="button" disabled={!form.startDate} aria-pressed={days === length} onClick={() => setLength(length)}>{length === 7 ? '1 week' : `${length} day${length === 1 ? '' : 's'}`}</button>
                ))}
              </div>
              {rental && <p className="ui-muted">Priced in 24-hour periods. Late returns can be charged by the hour.</p>}
              {current.quote && <p className="ui-muted">Customer requested: {current.quote.requestedDate}{current.quote.requestedEndDate ? ` to ${current.quote.requestedEndDate}` : ''}</p>}
            </Step>

            <Step number={3} title="Gear" done={gearReady}>
              {rental && <p className={period ? 'oc-period-note' : 'ui-muted'}>{period ? `Showing what is free ${range}, ${form.startTime} to ${form.endTime}.` : 'Choose the dates above to see what is free on them.'}</p>}
              <input type="search" className="oc-search" value={gearSearch} onChange={event => setGearSearch(event.target.value)} placeholder="Search gear by name, brand, serial or category" aria-label="Search gear" />
              <div className="oc-chips oc-chips-scroll">
                <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>All</button>
                {categories.map(value => (
                  <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)}>{categoryInfo(value).emoji} {categoryInfo(value).label}</button>
                ))}
              </div>
              <div className="oc-gear">
                {catalogue.map(item => {
                  const line = form.items.find(selected => selected.gearId === item.id);
                  const free = available(item);
                  const check = checks.get(item.id);
                  const booked = rental && !free;
                  return (
                    <div key={item.id} className="oc-item" data-selected={Boolean(line)} data-empty={!free && !line}>
                      <span className="ui-thumb">{item.image ? <img src={item.image} alt="" loading="lazy" /> : categoryInfo(item.category).emoji}</span>
                      <span className="min-w-0 flex-1">
                        <strong title={item.name}>{item.name}</strong>
                        <small>{money(item.dailyRate)}/day · {!rental || !period ? `${item.totalStock} unit${item.totalStock === 1 ? '' : 's'}` : free ? `${free} of ${item.totalStock} free` : <span className="ord-bad">none free</span>}</small>
                        {booked && (
                          <small className="oc-why">
                            {period ? `Not available ${range}: ` : 'Not available: '}
                            {check?.clashes.length ? check.clashes.map(holder).join('; ') : 'marked as rented on the gear record'}
                          </small>
                        )}
                      </span>
                      {line
                        ? <Stepper name={item.name} value={line.quantity} max={free} onChange={change => changeQuantity(item.id, change)} onRemove={() => removeItem(item.id)} />
                        : <button type="button" className="oc-add" disabled={!free} onClick={() => addItem(item)} aria-label={`Add ${item.name}`}>{free ? 'Add' : 'Booked'}</button>}
                    </div>
                  );
                })}
                {catalogue.length === 0 && <p className="ui-muted">{gear.length ? 'No gear matches.' : 'No gear yet. Add items in the Gear Catalogue first.'}</p>}
              </div>
              {cameras.length > 0 && accessories.length > 0 && (
                <div className="oc-bundle">
                  <p className="ui-strong">Free camera accessories</p>
                  {cameras.map(camera => (
                    <div key={camera.gearId}>
                      <p className="ui-muted">With {camera.gearName}</p>
                      <div className="oc-chips">
                        {accessories.map(accessory => {
                          const line = form.items.find(item => item.gearId === accessory.id);
                          if (line?.bundleWithGearId && line.bundleWithGearId !== camera.gearId) return null;
                          return line?.includedAddon ? (
                            <span key={accessory.id} className="oc-bundled">
                              {accessory.name}
                              <Stepper name={accessory.name} value={line.quantity} max={available(accessory)} onChange={change => changeQuantity(accessory.id, change)} onRemove={() => removeItem(accessory.id)} />
                            </span>
                          ) : (
                            <button key={accessory.id} type="button" disabled={!available(accessory)} onClick={() => bundle(camera.gearId, accessory)}>+ {accessory.name}</button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Step>

            {!rental && (
              <Step number={4} title="Squad" done={form.crew.length > 0}>
                {form.squad && <p className="ui-muted">Requirement: {form.squad}</p>}
                <SquadPicker squad={form.crew} onChange={crew => set({ crew })} period={form.startDate ? { startDate: form.startDate, endDate: form.endDate || form.startDate } : null} days={days} excludeOrderId={editing?.id} />
                <p className="ui-muted">You can send each person their WhatsApp message from the order after saving.</p>
              </Step>
            )}

            <label className="oc-field">Notes<textarea rows={2} placeholder="Anything the team should know" value={form.notes} onChange={event => set({ notes: event.target.value })} /></label>
          </div>

          <aside className="oc-summary" aria-label="Order summary">
            <h3>Summary</h3>
            {scheduleReady && (
              <p className="oc-period">
                <strong>{days} {rental ? '× 24 hr' : `day${days === 1 ? '' : 's'}`}</strong>
                <span>{formatDay(form.startDate, { weekday: 'short', day: 'numeric', month: 'short' })} {form.startTime} → {formatDay(form.endDate, { weekday: 'short', day: 'numeric', month: 'short' })} {form.endTime}</span>
              </p>
            )}
            {form.items.length === 0 ? <p className="ui-muted">No gear added yet.</p> : (
              <ul>
                {form.items.map(line => (
                  <li key={line.gearId}>
                    <span className="min-w-0 flex-1">
                      <strong>{line.gearName}</strong>
                      <small>{line.includedAddon ? `×${line.quantity} · included free` : `${money(line.dailyRate)} × ${line.quantity}${days ? ` × ${days}` : ''}`}</small>
                      {rental && line.quantity > maximumFor(line.gearId) && (
                        <small className="ord-bad">
                          {maximumFor(line.gearId) ? `Only ${maximumFor(line.gearId)} available` : 'Quantity not available'} {range}
                          {checks.get(line.gearId)?.clashes.length ? `: ${checks.get(line.gearId)!.clashes.map(holder).join('; ')}` : ''}
                        </small>
                      )}
                    </span>
                    <span>{line.includedAddon ? '—' : days ? money(line.dailyRate * line.quantity * days) : `${money(line.dailyRate * line.quantity)}/day`}</span>
                    <button type="button" aria-label={`Remove ${line.gearName} from summary`} onClick={() => removeItem(line.gearId)}>×</button>
                  </li>
                ))}
              </ul>
            )}
            {warnings.length > 0 && (
              <div className="oc-warning" role="status">
                <strong>⚠ Please check</strong>
                {warnings.map(warning => <p key={warning}>{warning}</p>)}
              </div>
            )}
            <label className="oc-field">Discount (₹)<input id="order-discount" type="number" min={0} step="0.01" placeholder="0" value={form.discount || ''} onChange={event => set({ discount: Math.max(0, Number(event.target.value) || 0) })} /></label>
            {editing ? (
              <p className="ui-muted">Paid to date {money(getOrderAmountPaid(editing))}. Record more from the order itself.</p>
            ) : (
              <>
                <label className="oc-field">Amount paid now (₹)<input id="order-amount-paid" type="number" min={0} step="0.01" placeholder="0" value={form.paid || ''} onChange={event => set({ paid: Math.max(0, Number(event.target.value) || 0) })} /></label>
                <div className="oc-chips">
                  <button type="button" aria-pressed={!form.paid} onClick={() => set({ paid: 0 })}>Nothing</button>
                  <button type="button" disabled={!total} aria-pressed={total > 0 && form.paid === Math.round(total / 2)} onClick={() => set({ paid: Math.round(total / 2) })}>Half</button>
                  <button type="button" disabled={!total} aria-pressed={total > 0 && form.paid === total} onClick={() => set({ paid: total })}>Full</button>
                </div>
              </>
            )}
            <dl className="oc-totals">
              <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
              {discount > 0 && <div><dt>Discount</dt><dd>−{money(discount)}</dd></div>}
              <div className="oc-total"><dt>Total</dt><dd>{money(total)}</dd></div>
              {!editing && <div><dt>Balance after this</dt><dd className={balance > 0 ? 'ui-due' : undefined}>{money(balance)}</dd></div>}
            </dl>
            {!editing && (
              <label className="oc-check"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} /> Save customer for next time</label>
            )}
          </aside>
        </div>

        <footer className="oc-footer">
          <p>
            {error ? <span role="alert" className="ord-bad">{error}</span>
              : missing.length ? <span className="ui-muted">Still needed: {missing.join(', ')}</span>
              : warnings.length ? <span className="oc-caution">⚠ {warnings.length} thing{warnings.length === 1 ? '' : 's'} to check in the summary</span>
              : <span className="oc-ready">✓ Ready to save</span>}
          </p>
          <span className="oc-footer-total"><small>Total</small><strong>{money(total)}</strong></span>
          <button type="button" className="admin-button" onClick={close}>Cancel</button>
          <button type="button" className="admin-button admin-button-primary" onClick={save}>{submitLabel}</button>
        </footer>
      </div>
    </div>
  );
};
