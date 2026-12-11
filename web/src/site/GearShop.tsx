import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { categoryInfo } from '../admin/gearMeta';
import { GearImageGallery } from '../components/GearImageGallery';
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

  const setQuantity = (item: GearItem, quantity: number) => setCart(current => {
    const next = { ...current };
    if (quantity < 1) delete next[item.id];
    else next[item.id] = Math.min(quantity, Math.max(1, item.totalStock));
    return next;
  });
  const toggle = (item: GearItem) => setQuantity(item, cart[item.id] ? 0 : 1);
  const showDetail = (item: GearItem) => { setImageIndex(0); setDetailId(item.id); };
  const closeCart = () => { setCartOpen(false); setSent(false); setFailure(''); };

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
      setFailure(error instanceof Error ? error.message : 'Your request could not be sent. Please try again or call us.');
    } finally {
      setSending(false);
    }
  };

  const addButton = (item: GearItem) => (
    <button
      type="button"
      className="sd-add"
      data-added={Boolean(cart[item.id])}
      disabled={stateOf(item) === 'off' && !cart[item.id]}
      onClick={() => toggle(item)}
      aria-pressed={Boolean(cart[item.id])}
      aria-label={`${cart[item.id] ? 'Remove' : 'Add'} ${item.name}`}
    >
      <Icon name={cart[item.id] ? 'check' : 'plus'} />
      <span>{cart[item.id] ? 'Added' : 'Add'}</span>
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
                <span className="sd-state" data-state={stateOf(item)}>{stateText[stateOf(item)]}</span>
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
                <span className="sd-cartbar-go">Pick dates <Icon name="arrow" /></span>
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
              <button
                type="button"
                className="sd-btn sd-btn-primary"
                disabled={stateOf(detail) === 'off' && !cart[detail.id]}
                onClick={() => { toggle(detail); setDetailId(null); }}
              >
                {cart[detail.id] ? 'Remove from kit' : stateOf(detail) === 'off' ? 'Not on rent' : 'Add to kit'}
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
          <p><span className="sd-state sd-state-inline" data-state={stateOf(detail)}>{stateText[stateOf(detail)]}</span></p>
          {stateOf(detail) === 'busy' && <p className="sd-note">Booked right now. Send us your dates and we will confirm.</p>}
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
                    <span className="sd-stepper">
                      <button type="button" onClick={() => setQuantity(item, quantity - 1)} aria-label={`Remove one ${item.name}`}>−</button>
                      <b>{quantity}</b>
                      <button type="button" onClick={() => setQuantity(item, quantity + 1)} disabled={quantity >= item.totalStock} aria-label={`Add one ${item.name}`}>+</button>
                    </span>
                  </li>
                ))}
              </ul>
              {!lines.length && <p className="sd-note">Your kit is empty.</p>}
              {errors.cart && <p role="alert" className="sd-error">{errors.cart}</p>}
              <div className="sd-form">
                <Field half label="Pick-up date" error={errors.startDate}><input type="date" min={todayKey()} value={form.startDate} onChange={event => edit({ startDate: event.target.value })} /></Field>
                <Field half label="Return date" error={errors.endDate}><input type="date" min={form.startDate || todayKey()} value={form.endDate} onChange={event => edit({ endDate: event.target.value })} /></Field>
                <Field label="Full name" error={errors.name}><input autoComplete="name" value={form.name} onChange={event => edit({ name: event.target.value })} placeholder="Your name" /></Field>
                <Field label="Mobile number" error={errors.phone}><input type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} onChange={event => edit({ phone: event.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="10-digit number" /></Field>
                <Field label="Email" error={errors.email} wide><input type="email" autoComplete="email" value={form.email} onChange={event => edit({ email: event.target.value })} placeholder="you@example.com" /></Field>
                <Field label="About your shoot (optional)" wide><textarea rows={2} value={form.message} onChange={event => edit({ message: event.target.value })} /></Field>
              </div>
              <div className="sd-estimate">
                <span>{days ? `${days} day${days === 1 ? '' : 's'}` : 'Pick dates for an estimate'}</span>
                <strong>{days ? `${rupees(perDay * days)} estimated` : `${rupees(perDay)} / day`}</strong>
                <small>This is an enquiry, not a confirmed booking. We confirm availability and the final price.</small>
              </div>
              {failure && <p role="alert" className="sd-error">{failure}</p>}
              <button type="submit" className="sd-btn sd-btn-primary sd-btn-block" disabled={sending}>{sending ? 'Sending…' : 'Send rental enquiry'}</button>
            </form>
          )}
        </Sheet>
      )}
    </div>
  );
};
