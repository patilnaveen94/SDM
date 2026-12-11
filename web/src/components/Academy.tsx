import React, { useState } from 'react';
import { Field, Icon, Reveal, SectionHead, whatsappUrl } from '../site/ui';

const areas = [
  { title: 'Photography & camera craft', text: 'Camera controls, exposure, composition and visual storytelling.', icon: 'camera' },
  { title: 'Cinematography & lighting', text: 'Camera movement, lighting setups and practical production technique.', icon: 'aperture' },
  { title: 'Editing & post-production', text: 'Editing workflows, colour and preparing projects for delivery.', icon: 'play' },
];

const emptyForm = { name: '', phone: '', email: '', interest: '', message: '' };

export const Academy: React.FC = () => {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const choose = (interest: string) => {
    setForm(current => ({ ...current, interest }));
    document.getElementById('academy-query')?.scrollIntoView({ behavior: 'smooth' });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const phone = form.phone.replace(/\D/g, '');
    const found: Record<string, string> = {};
    if (!form.name.trim()) found.name = 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) found.email = 'Enter a valid email address.';
    if (phone.length !== 10) found.phone = 'Enter a 10-digit phone number.';
    if (!form.interest) found.interest = 'Choose an area.';
    if (!form.message.trim()) found.message = 'Add a short message.';
    setErrors(found);
    if (Object.keys(found).length) return;

    const url = whatsappUrl([
      'Hello SDM, I am interested in training.',
      `Name: ${form.name.trim()}`,
      `Email: ${form.email.trim()}`,
      `Phone: ${phone}`,
      `Area of interest: ${form.interest}`,
      `Message: ${form.message.trim()}`,
    ].join('\n'));
    const opened = window.open(url, '_blank');
    if (opened) opened.opener = null;
    else window.location.assign(url);
  };

  return (
    <section id="academy" className="sd-section">
      <div className="sd-wrap">
        <SectionHead kicker="Learn with SDM" title="SDM" accent="Academy.">
          Practical learning for people who want to grow in visual production. Tell us your goal and ask about current training options.
        </SectionHead>
        <div className="sd-courses">
          {areas.map((area, index) => (
            <Reveal key={area.title} delay={index * 0.08}>
              <button type="button" className="sd-course" onClick={() => choose(area.title)}>
                <b>{String(index + 1).padStart(2, '0')}</b>
                <Icon name={area.icon} />
                <strong>{area.title}</strong>
                <span>{area.text}</span>
                <em>Ask about this <Icon name="arrow" /></em>
              </button>
            </Reveal>
          ))}
        </div>

        <Reveal>
          <div id="academy-query" className="sd-card sd-academy-form">
            <h3>Tell us what you want to learn</h3>
            <form onSubmit={submit} noValidate>
              <div className="sd-form">
                <Field label="Your name" error={errors.name}><input autoComplete="name" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></Field>
                <Field label="Phone number" error={errors.phone}><input type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></Field>
                <Field label="Email" error={errors.email}><input type="email" autoComplete="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></Field>
                <Field label="Area of interest" error={errors.interest}>
                  <select value={form.interest} onChange={event => setForm({ ...form, interest: event.target.value })}>
                    <option value="">Choose one</option>
                    {areas.map(area => <option key={area.title} value={area.title}>{area.title}</option>)}
                    <option value="Not sure yet">Not sure yet</option>
                  </select>
                </Field>
                <Field label="What would you like to learn?" error={errors.message} wide><textarea rows={3} value={form.message} onChange={event => setForm({ ...form, message: event.target.value })} /></Field>
              </div>
              <button type="submit" className="sd-btn sd-btn-primary sd-btn-block"><Icon name="chat" />Continue on WhatsApp</button>
              <p className="sd-fine">Your details are added to a WhatsApp message to SDM. No enrolment or payment happens here.</p>
            </form>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
