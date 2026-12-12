import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { categoryInfo } from '../admin/gearMeta';
import { GearImageGallery } from '../components/GearImageGallery';
import { fetchPublicAvailability, fetchPublicCalendar } from '../store/backend';
import { dayRange, describeStock, nextFreeWindow, StockCalendar, StockStatus } from '../store/publicStock';
import { calculateDays, GearItem, getGearInventory, submitPublicQuoteRequest } from '../store/dataStore';
import { callUrl, Field, Icon, Reveal, Sheet, whatsappUrl } from './ui';

type Tier = 'all' | 'professional' | 'hobbyist';
type Sort = 'featured' | 'low' | 'high';
const PAGE = 8;

const rupees = (value: number) => `₹${value.toLocaleString('en-IN')}`;

/** 'busy' items can still be asked for: they may well be free on the visitor's dates. */
const stateOf = (item: GearItem) => !item.available ? 'off' : item.totalStock - item.currentlyRented > 0 ? 'free' : 'busy';
const stateText = { free: 'Available', busy: 'Check your dates', off: 'Not on rent' };

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const emptyForm = { name: '', phone: '', email: '', startDate: '', endDate: '', message: '' };

const Stepper: React.FC<{ name: string; value: number; max: number; onChange: (value: number) => void }> = ({ name, value, max, onChange }) => (
  <span className="sd-stepper">
    <button type="button" onClick={() => onChange(value - 1)} disabled={value <= 0} aria-label={`Remove one ${name}`}>−</button>
    <b aria-live="polite">{value}</b>
    <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`Add one ${name}`}>+</button>
  </span>
);

export const GearShop: React.FC<{ visible: boolean }> = ({ visible }) => {
  const [category, setCategory] = useState('all');
  const [tier, setTier] = useState<Tier>('all');
  const [sort, setSort] = useState<Sort>('featured');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [detailId, setDetailId] = useState<string | null>(null);
  const [imageIndex, setImageIndex] = useState(0);
  const [cartOpen, setCartOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState('');
  const [wanted, setWanted] = useState(1);
  const [stock, setStock] = useState<{ key: string; free: Record<string, number> | null } | null>(null);

  const [calendar, setCalendar] = useState<StockCalendar | null>(null);
  const [adding, setAdding] = useState(false);
  const [find, setFind] = useState('');

  useEffect(() => {
    let current = true;
    fetchPublicCalendar().then(result => { if (current) setCalendar(result); });
    return () => { current = false; };
  }, [cartOpen]);

  const period = form.startDate && form.endDate && form.startDate >= todayKey() && form.endDate >= form.startDate
    ? `${form.startDate}|${form.endDate}` : '';

  useEffect(() => {
    if (!period) return;
    let current = true;
    const [start, end] = period.split('|');
    fetchPublicAvailability(start, end).then(free => { if (current) setStock({ key: period, free }); });
    return () => { current = false; };
  }, [period, cartOpen]);

  const gear = getGearInventory().filter(item => item.publiclyVisible !== false);
  const categories = Array.from(new Set(gear.map(item => item.category)));
  const term = search.trim().toLowerCase();
  const shown = gear
    .filter(item => (category === 'all' || item.category === category)
      && (tier === 'all' || (tier === 'hobbyist' ? item.rentalTier === 'hobbyist' : item.rentalTier !== 'hobbyist'))
      && `${item.name} ${item.brand} ${item.category}`.toLowerCase().includes(term))
    .sort((a, b) => sort === 'low' ? a.dailyRate - b.dailyRate : sort === 'high' ? b.dailyRate - a.dailyRate : 0);

  const lines = gear.filter(item => cart[item.id]).map(item => ({ item, quantity: cart[item.id] }));
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const perDay = lines.reduce((sum, line) => sum + line.item.dailyRate * line.quantity, 0);
  const days = form.startDate && form.endDate && form.endDate >= form.startDate ? calculateDays(form.startDate, form.endDate) : 0;
  const detail = gear.find(item => item.id === detailId);

  // Counts for the chosen dates, once the server has answered for exactly those dates.
  const answered = Boolean(period) && stock?.key === period;
  const free = answered ? stock!.free : null;
  const checking = Boolean(period) && !answered;
  const limitFor = (item: GearItem) => !item.available ? 0 : free ? Math.min(free[item.id] ?? 0, item.totalStock) : item.totalStock;
  const short = lines.filter(line => line.quantity > limitFor(line.item));
  const range = period ? dayRange(form.startDate, form.endDate) : '';

  /** What to tell the visitor about one item, for their dates if chosen and for today if not. */
  const statusOf = (item: GearItem): StockStatus => {
    if (!item.available) return { state: 'off', short: stateText.off, long: 'This item is not on rent at the moment.' };
    if (free) {
      const count = limitFor(item);
      if (count > 0) return { state: 'free', short: `${count} available`, long: `${count} available on ${range}.` };
      return { state: 'off', short: 'Booked on your dates', long: `Not available on ${range}.` };
    }
    return (calendar && describeStock(calendar, item.id))
      || { state: stateOf(item), short: stateText[stateOf(item)], long: stateOf(item) === 'busy' ? 'Out right now. Send your dates and we will confirm.' : 'Available now.' };
  };
  const shortText = (item: GearItem) => limitFor(item) === 0
    ? `${item.name} is not available on ${range}.`
    : `Only ${limitFor(item)} of ${item.name} ${limitFor(item) === 1 ? 'is' : 'are'} available on ${range}.`;
  // Earliest dates of the same length when the whole kit is free together.
  const suggestion = calendar && period && short.length
    ? nextFreeWindow(calendar, lines.map(line => ({ gearId: line.item.id, quantity: line.quantity })), Math.round((Date.parse(form.endDate) - Date.parse(form.startDate)) / 86400000) + 1, form.startDate) : null;
  const findTerm = find.trim().toLowerCase();
  const others = gear
    .filter(item => !cart[item.id] && item.available && `${item.name} ${item.brand} ${item.category}`.toLowerCase().includes(findTerm))
    .sort((a, b) => Number(limitFor(b) > 0) - Number(limitFor(a) > 0));

  const setQuantity = (item: GearItem, quantity: number) => setCart(current => {
    const next = { ...current };
    // Lowering is always allowed, even when the kit holds more than is free.
    const value = quantity > (current[item.id] || 0) ? Math.min(quantity, limitFor(item)) : quantity;
    if (value < 1) delete next[item.id];
    else next[item.id] = value;
    return next;
  });
  /** Removing something from the kit opens the list, so a replacement is one tap away. */
  const changeInKit = (item: GearItem, quantity: number) => {
    setQuantity(item, quantity);
    if (quantity < 1) setAdding(true);
  };
  const showDetail = (item: GearItem) => { setImageIndex(0); setWanted(cart[item.id] || 1); setDetailId(item.id); };
  const closeCart = () => { setCartOpen(false); setSent(false); setFailure(''); setAdding(false); setFind(''); };

  // A field's error disappears as soon as the visitor edits it.
  const edit = (change: Partial<typeof emptyForm>) => {
    setForm(current => ({ ...current, ...change }));
    setErrors(current => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change))));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!lines.length) found.cart = 'Add at least one item';
    if (!form.startDate) found.startDate = 'Choose a pick-up date';
    else if (form.startDate < todayKey()) found.startDate = 'Choose today or a later date';
    if (!form.endDate) found.endDate = 'Choose a return date';
    else if (form.startDate && form.endDate < form.startDate) found.endDate = 'Return must be on or after pick-up';
    if (!form.name.trim()) found.name = 'Enter your name';
    if (!/^\d{10}$/.test(form.phone)) found.phone = 'Enter a 10-digit mobile number';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = 'Enter a valid email address';
    setErrors(found);
    if (Object.keys(found).length) return;

    setSending(true);
    setFailure('');
    try {
      // Someone else may have booked since the page loaded, so ask again before sending.
      const latest = await fetchPublicAvailability(form.startDate, form.endDate);
      if (latest) {
        setStock({ key: period, free: latest });
        const missing = lines.filter(line => line.quantity > Math.min(latest[line.item.id] ?? 0, line.item.totalStock));
        if (missing.length) {
          setFailure('Some items are no longer available in that quantity. Please adjust your kit or change the dates.');
          return;
        }
      }
      await submitPublicQuoteRequest({
        requestType: 'rental',
        customerName: form.name.trim(),
        customerPhone: form.phone,
        customerEmail: form.email.trim(),
        eventType: 'Gear Rental',
        requestedDate: form.startDate,
        requestedEndDate: form.endDate,
        rentalItems: lines.map(({ item, quantity }) => ({ gearId: item.id, gearName: item.name, quantity, dailyRate: item.dailyRate })),
        estimatedTotal: perDay * days,
        message: form.message.trim(),
      });
      setSent(true);
      setCart({});
      setForm(emptyForm);
    } catch (error) {
      // Supabase errors are plain objects with a message.
      setFailure((error as { message?: string } | null)?.message || 'Your request could not be sent. Please try again or call us.');
    } finally {
      setSending(false);
    }
  };

  const addButton = (item: GearItem) => cart[item.id]
    ? <Stepper name={item.name} value={cart[item.id]} max={limitFor(item)} onChange={value => setQuantity(item, value)} />
    : (
      <button type="button" className="sd-add" disabled={limitFor(item) === 0} onClick={() => setQuantity(item, 1)} aria-label={`Add ${item.name}`}>
        <Icon name="plus" />
        <span>Add</span>
      </button>
    );

  return (
    <div hidden={!visible}>
      <div className="sd-toolbar">
        <label className="sd-search">
          <Icon name="search" />
          <input type="search" value={search} onChange={event => { setSearch(event.target.value); setLimit(PAGE); }} placeholder="Search cameras, lenses, drones…" aria-label="Search gear" />
        </label>
        <select value={tier} onChange={event => { setTier(event.target.value as Tier); setLimit(PAGE); }} aria-label="Who is it for">
          <option value="all">All levels</option>
          <option value="professional">Professional</option>
          <option value="hobbyist">Casual hire</option>
        </select>
        <select value={sort} onChange={event => setSort(event.target.value as Sort)} aria-label="Sort gear">
          <option value="featured">Featured</option>
          <option value="low">Price: low to high</option>
          <option value="high">Price: high to low</option>
        </select>
      </div>
      {categories.length > 1 && (
        <div className="sd-chips" role="group" aria-label="Category">
          {['all', ...categories].map(value => (
            <button key={value} type="button" aria-pressed={category === value} onClick={() => { setCategory(value); setLimit(PAGE); }}>
              {value === 'all' ? '✦ Everything' : `${categoryInfo(value as GearItem['category']).emoji} ${categoryInfo(value as GearItem['category']).label}`}
            </button>
          ))}
        </div>
      )}
      {tier !== 'all' && (
        <p className="sd-note">
          {tier === 'professional'
            ? 'Professional: cinema-grade equipment for commercial productions, films and large events. Proof of experience is required.'
            : 'Casual hire: for one-day shoots, hobby projects and family functions. No experience required.'}
        </p>
      )}

      {shown.length === 0 ? (
        <div className="sd-empty">
          <Icon name="camera" />
          <p>{gear.length ? 'No gear matches that search.' : 'Our gear list is being updated.'}</p>
          <a className="sd-btn" href={whatsappUrl('Hello SDM, I am looking for some gear to rent.')} target="_blank" rel="noopener noreferrer">Ask us on WhatsApp</a>
        </div>
      ) : (
        <div className="sd-gear-grid">
          {shown.slice(0, limit).map((item, index) => (
            <Reveal key={item.id} delay={(index % 4) * 0.06}>
              <article className="sd-gear" data-added={Boolean(cart[item.id])}>
                <button type="button" className="sd-gear-photo" onClick={() => showDetail(item)} aria-label={`View ${item.name}`}>
                  {item.image ? <img src={item.image} alt="" loading="lazy" /> : <span>{categoryInfo(item.category).emoji}</span>}
                  <span className="sd-focus" aria-hidden="true"><i /><i /><i /><i /></span>
                </button>
                <span className="sd-state" data-state={statusOf(item).state}>{statusOf(item).short}</span>
                <div className="sd-gear-body">
                  <small>{item.brand}</small>
                  <h3><button type="button" onClick={() => showDetail(item)}>{item.name}</button></h3>
                  <div>
                    <p><strong>{rupees(item.dailyRate)}</strong><small>/day</small></p>
                    {addButton(item)}
                  </div>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      )}
      {shown.length > limit && (
        <button type="button" className="sd-btn sd-more" onClick={() => setLimit(limit + PAGE)}>Show more gear ({shown.length - limit})</button>
      )}

      {createPortal(
        <AnimatePresence>
          {count > 0 && !cartOpen && !detail && (
            <motion.div className="site sd-cartbar-holder" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }}>
              <button type="button" className="sd-cartbar" onClick={() => setCartOpen(true)} aria-label={`Open rental enquiry, ${count} items`}>
                <span className="sd-cartbar-count">{count}</span>
                <span><strong>Your kit</strong><small>{rupees(perDay)} / day</small></span>
                <span className="sd-cartbar-go">{short.length ? 'Check availability' : period ? 'Review kit' : 'Pick dates'} <Icon name="arrow" /></span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {detail && (
        <Sheet
          title={detail.name}
          kicker={`${detail.brand} · ${categoryInfo(detail.category).label}`}
          onClose={() => setDetailId(null)}
          footer={(
            <>
              <p className="sd-price"><strong>{rupees(detail.dailyRate)}</strong><small>/day per item</small></p>
              {limitFor(detail) > 0 && <Stepper name={detail.name} value={Math.min(wanted, limitFor(detail))} max={limitFor(detail)} onChange={setWanted} />}
              <button
                type="button"
                className="sd-btn sd-btn-primary"
                disabled={limitFor(detail) === 0 && !cart[detail.id]}
                onClick={() => {
                  const value = Math.min(wanted, limitFor(detail));
                  setCart(current => {
                    const next = { ...current };
                    if (value < 1) delete next[detail.id]; else next[detail.id] = value;
                    return next;
                  });
                  setDetailId(null);
                }}
              >
                {limitFor(detail) === 0 ? (cart[detail.id] ? 'Remove from kit' : 'Not available') : wanted === 0 ? 'Remove from kit' : cart[detail.id] ? 'Update kit' : 'Add to kit'}
              </button>
            </>
          )}
        >
          <div className="sd-gallery" data-theme-contrast="true">
            <GearImageGallery
              images={detail.images?.length ? detail.images : detail.image ? [detail.image] : []}
              currentIndex={imageIndex}
              label={detail.name}
              onChange={setImageIndex}
              stageClassName="h-60 md:h-80"
              fallback={<div className="absolute inset-0 grid place-items-center text-6xl">{categoryInfo(detail.category).emoji}</div>}
            />
          </div>
          <p><span className="sd-state sd-state-inline" data-state={statusOf(detail).state}>{statusOf(detail).short}</span></p>
          <p className="sd-note">{statusOf(detail).long}</p>
          {detail.description && <p className="sd-text">{detail.description}</p>}
          {detail.specs.length > 0 && (
            <ul className="sd-specs">{detail.specs.map(spec => <li key={spec}>{spec}</li>)}</ul>
          )}
        </Sheet>
      )}

      {cartOpen && (
        <Sheet title={sent ? 'Request received' : 'Your rental kit'} kicker="Rental enquiry" onClose={closeCart}>
          {sent ? (
            <div className="sd-done" role="status">
              <span><Icon name="check" /></span>
              <h3>Your enquiry has been sent</h3>
              <p>We will review your gear and dates and update you by email. Need help sooner? Call us.</p>
              <a href={callUrl} className="sd-btn sd-btn-primary"><Icon name="phone" />Call us</a>
              <button type="button" className="sd-btn" onClick={closeCart}>Close</button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <ul className="sd-cart">
                {lines.map(({ item, quantity }) => (
                  <li key={item.id}>
                    <span className="sd-cart-thumb">{item.image ? <img src={item.image} alt="" /> : categoryInfo(item.category).emoji}</span>
                    <span className="min-w-0 flex-1"><strong>{item.name}</strong><small>{rupees(item.dailyRate)} / day</small></span>
                    <Stepper name={item.name} value={quantity} max={limitFor(item)} onChange={value => changeInKit(item, value)} />
                    {quantity <= limitFor(item) && <span className="sd-line-status" data-state={statusOf(item).state}>{statusOf(item).long}</span>}
                    {quantity > limitFor(item) && (
                      <span role="alert" className="sd-short">
                        {shortText(item)}
                        <button type="button" onClick={() => changeInKit(item, limitFor(item))}>{limitFor(item) ? `Use ${limitFor(item)}` : 'Remove'}</button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {!lines.length && <p className="sd-note">Your kit is empty. Add an item below.</p>}
              {errors.cart && <p role="alert" className="sd-error">{errors.cart}</p>}
              <button type="button" className="sd-btn sd-addmore" aria-expanded={adding || !lines.length} onClick={() => setAdding(!adding)}>
                <Icon name={adding || !lines.length ? 'close' : 'plus'} />{adding || !lines.length ? 'Hide item list' : 'Add more items'}
              </button>
              {(adding || !lines.length) && (
                <div className="sd-picker">
                  <input type="search" value={find} onChange={event => setFind(event.target.value)} placeholder="Search gear to add…" aria-label="Search gear to add" />
                  <ul>
                    {others.map(item => (
                      <li key={item.id}>
                        <span>
                          <strong>{item.name}</strong>
                          <small>{rupees(item.dailyRate)} / day</small>
                          <em data-state={statusOf(item).state}>{statusOf(item).long}</em>
                        </span>
                        <button type="button" className="sd-add" disabled={limitFor(item) === 0} onClick={() => { setQuantity(item, 1); setErrors(current => ({ ...current, cart: '' })); }} aria-label={`Add ${item.name} to kit`}>
                          <Icon name="plus" />Add
                        </button>
                      </li>
                    ))}
                    {!others.length && <li className="sd-note">No other items to add.</li>}
                  </ul>
                </div>
              )}
              <div className="sd-form">
                <Field half label="Pick-up date" error={errors.startDate}><input type="date" min={todayKey()} value={form.startDate} onChange={event => edit({ startDate: event.target.value })} /></Field>
                <Field half label="Return date" error={errors.endDate}><input type="date" min={form.startDate || todayKey()} value={form.endDate} onChange={event => edit({ endDate: event.target.value })} /></Field>
                <Field label="Full name" error={errors.name}><input autoComplete="name" value={form.name} onChange={event => edit({ name: event.target.value })} placeholder="Your name" /></Field>
                <Field label="Mobile number" error={errors.phone}><input type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} onChange={event => edit({ phone: event.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="10-digit number" /></Field>
                <Field label="Email" error={errors.email} wide><input type="email" autoComplete="email" value={form.email} onChange={event => edit({ email: event.target.value })} placeholder="you@example.com" /></Field>
                <Field label="About your shoot (optional)" wide><textarea rows={2} value={form.message} onChange={event => edit({ message: event.target.value })} /></Field>
              </div>
              {period && (
                <p role="status" className="sd-note">
                  {checking ? 'Checking availability…' : !free ? 'Live availability is not reachable right now. We will confirm it with you.' : short.length ? '' : `✓ Everything in your kit is free for ${range}.`}
                </p>
              )}
              {suggestion && (
                <button type="button" className="sd-btn sd-suggest" onClick={() => edit({ startDate: suggestion.start, endDate: suggestion.end })}>
                  Your whole kit is free {dayRange(suggestion.start, suggestion.end)}. Use these dates
                </button>
              )}
              <div className="sd-estimate">
                <span>{days ? `${days} day${days === 1 ? '' : 's'}` : 'Pick dates for an estimate'}</span>
                <strong>{days ? `${rupees(perDay * days)} estimated` : `${rupees(perDay)} / day`}</strong>
                <small>This is an enquiry, not a confirmed booking. We confirm availability and the final price.</small>
              </div>
              {failure && <p role="alert" className="sd-error">{failure}</p>}
              <button type="submit" className="sd-btn sd-btn-primary sd-btn-block" disabled={sending || checking || short.length > 0}>
                {sending ? 'Sending…' : checking ? 'Checking availability…' : short.length ? 'Fix availability to continue' : 'Send rental enquiry'}
              </button>
            </form>
          )}
        </Sheet>
      )}
    </div>
  );
};
