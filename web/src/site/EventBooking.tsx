import React, { useState } from 'react';
import { EventCategory, EventPackage, eventPackages } from '../assetsConfig';
import { submitPublicQuoteRequest } from '../store/dataStore';
import { callUrl, Field, Icon, Reveal, Sheet } from './ui';

export type EventGroup = 'all' | 'wedding' | 'corporate_shoot' | 'documentary' | 'social';

const groups: { key: EventGroup; label: string; categories: [EventCategory, string][] }[] = [
  { key: 'wedding', label: 'Wedding & family', categories: [['wedding', 'Wedding'], ['engagement', 'Engagement'], ['naming_ceremony', 'Naming Ceremony'], ['kids_photoshoot', 'Kids Photoshoot'], ['pre_post_wedding', 'Pre/Post Wedding']] },
  { key: 'corporate_shoot', label: 'Corporate shoot', categories: [['corporate', 'Corporate Event'], ['podcast', 'Podcast'], ['testimonials', 'Testimonials'], ['brand_shoot', 'Brand Shoot'], ['product_shoot', 'Product Shoot'], ['events_vertical', 'Events (Vertical / Social Media)']] },
  { key: 'documentary', label: 'Documentary', categories: [['documentary_news_events', 'News & Events'], ['documentary_add', 'Ads & Promos'], ['documentary_movies', 'Movie Shoot']] },
  { key: 'social', label: 'Social & events', categories: [['social_gathering', 'Social Gathering']] },
];

const groupOf = (category: EventCategory) => groups.find(group => group.categories.some(([value]) => value === category))?.key;

const emptyForm = { name: '', phone: '', email: '', eventType: '', startDate: '', startTime: '', endDate: '', endTime: '', squadDetails: '', equipmentDetails: '', message: '' };

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const EventBooking: React.FC<{ visible: boolean; group: EventGroup; onGroup: (group: EventGroup) => void }> = ({ visible, group, onGroup }) => {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<EventPackage | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState('');

  const shown = group === 'all' ? eventPackages : eventPackages.filter(item => groupOf(item.category) === group);

  const choose = (item: EventPackage | null) => {
    setChosen(item);
    setForm(current => ({ ...current, eventType: item?.category || current.eventType }));
    setOpen(true);
  };
  const close = () => { setOpen(false); setSent(false); setFailure(''); setErrors({}); };

  // A field's error disappears as soon as the visitor edits it.
  const edit = (change: Partial<typeof emptyForm>) => {
    setForm(current => ({ ...current, ...change }));
    setErrors(current => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change))));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!form.eventType) found.eventType = 'Choose a service';
    if (!form.startDate) found.startDate = 'Choose a start date';
    if (!form.startTime) found.startTime = 'Choose a start time';
    if (!form.endDate) found.endDate = 'Choose an end date';
    if (!form.endTime) found.endTime = 'Choose an end time';
    if (form.startDate && form.startTime && form.endDate && form.endTime
      && new Date(`${form.endDate}T${form.endTime}`) <= new Date(`${form.startDate}T${form.startTime}`)) found.endTime = 'The end must be after the start';
    if (!form.name.trim()) found.name = 'Enter your name';
    if (!/^\d{10}$/.test(form.phone)) found.phone = 'Enter a 10-digit mobile number';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = 'Enter a valid email address';
    setErrors(found);
    if (Object.keys(found).length) return;

    setSending(true);
    setFailure('');
    try {
      await submitPublicQuoteRequest({
        requestType: 'event_booking',
        customerName: form.name.trim(),
        customerPhone: form.phone,
        customerEmail: form.email.trim(),
        eventType: form.eventType,
        requestedDate: form.startDate,
        requestedStartTime: form.startTime,
        requestedEndDate: form.endDate,
        requestedEndTime: form.endTime,
        squadDetails: form.squadDetails.trim() || undefined,
        equipmentDetails: form.equipmentDetails.trim() || undefined,
        message: form.message.trim(),
      });
      setSent(true);
      setForm(emptyForm);
      setChosen(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Your request could not be sent. Please try again or call us.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div hidden={!visible}>
      <div className="sd-chips" role="group" aria-label="Kind of shoot">
        <button type="button" aria-pressed={group === 'all'} onClick={() => onGroup('all')}>✦ All shoots</button>
        {groups.map(item => <button key={item.key} type="button" aria-pressed={group === item.key} onClick={() => onGroup(item.key)}>{item.label}</button>)}
      </div>

      <div className="sd-packages">
        {shown.map((item, index) => (
          <Reveal key={item.id} delay={(index % 3) * 0.07}>
            <button type="button" className="sd-package" onClick={() => choose(item)}>
              <span className="sd-package-photo">
                <img src={item.image} alt="" loading="lazy" />
                <span className="sd-focus" aria-hidden="true"><i /><i /><i /><i /></span>
                <small>{item.duration}</small>
              </span>
              <span className="sd-package-body">
                <strong>{item.title}</strong>
                <span>{item.description}</span>
                <span className="sd-tags">{item.features.slice(0, 3).map(feature => <i key={feature}>{feature}</i>)}</span>
                <b>Check availability <Icon name="arrow" /></b>
              </span>
            </button>
          </Reveal>
        ))}
      </div>
      <button type="button" className="sd-btn sd-more" onClick={() => choose(null)}>Something else? Tell us about your shoot</button>

      {open && (
        <Sheet title={sent ? 'Request sent' : chosen?.title || 'Tell us about your shoot'} kicker="Check availability" onClose={close}>
          {sent ? (
            <div className="sd-done" role="status">
              <span><Icon name="check" /></span>
              <h3>Thank you</h3>
              <p>We'll confirm within 24 hours.</p>
              <a href={callUrl} className="sd-btn sd-btn-primary"><Icon name="phone" />Call us</a>
              <button type="button" className="sd-btn" onClick={close}>Close</button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              {chosen && <ul className="sd-specs">{chosen.features.map(feature => <li key={feature}>{feature}</li>)}</ul>}
              <div className="sd-form">
                <Field label="Service" error={errors.eventType} wide>
                  <select value={form.eventType} onChange={event => edit({ eventType: event.target.value })}>
                    <option value="">Choose a service</option>
                    {groups.map(item => (
                      <optgroup key={item.key} label={item.label}>
                        {item.categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </Field>
                <Field half label="From date" error={errors.startDate}><input type="date" min={todayKey()} value={form.startDate} onChange={event => edit({ startDate: event.target.value })} /></Field>
                <Field half label="From time" error={errors.startTime}><input type="time" value={form.startTime} onChange={event => edit({ startTime: event.target.value })} /></Field>
                <Field half label="To date" error={errors.endDate}><input type="date" min={form.startDate || todayKey()} value={form.endDate} onChange={event => edit({ endDate: event.target.value })} /></Field>
                <Field half label="To time" error={errors.endTime}><input type="time" value={form.endTime} onChange={event => edit({ endTime: event.target.value })} /></Field>
                <Field label="Full name" error={errors.name}><input autoComplete="name" value={form.name} onChange={event => edit({ name: event.target.value })} placeholder="Your name" /></Field>
                <Field label="Mobile number" error={errors.phone}><input type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} onChange={event => edit({ phone: event.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="10-digit number" /></Field>
                <Field label="Email" error={errors.email} wide><input type="email" autoComplete="email" value={form.email} onChange={event => edit({ email: event.target.value })} placeholder="you@example.com" /></Field>
                <Field label="Crew needed (optional)" wide><textarea rows={2} value={form.squadDetails} onChange={event => edit({ squadDetails: event.target.value })} placeholder="Team size and roles" /></Field>
                <Field label="Equipment needed (optional)" wide><textarea rows={2} value={form.equipmentDetails} onChange={event => edit({ equipmentDetails: event.target.value })} /></Field>
                <Field label="Anything else (optional)" wide><textarea rows={2} value={form.message} onChange={event => edit({ message: event.target.value })} /></Field>
              </div>
              {Object.keys(errors).length > 0 && <p role="alert" className="sd-error">Please check the highlighted fields.</p>}
              {failure && <p role="alert" className="sd-error">{failure}</p>}
              <button type="submit" className="sd-btn sd-btn-primary sd-btn-block" disabled={sending}>{sending ? 'Sending…' : 'Check availability'}</button>
            </form>
          )}
        </Sheet>
      )}
    </div>
  );
};
