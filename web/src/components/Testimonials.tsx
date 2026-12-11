import React, { useEffect, useState } from 'react';
import { getPublishedTestimonials, submitTestimonial, Testimonial } from '../store/testimonialStore';
import { Field, Icon, Reveal, SectionHead, Sheet } from '../site/ui';

const emptyForm = { name: '', phone: '', testimony: '', photo: null as File | null };

export const Testimonials: React.FC = () => {
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [loadError, setLoadError] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [preview, setPreview] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getPublishedTestimonials()
      .then(records => { if (active) setTestimonials(records); })
      .catch(failure => {
        console.error('Unable to load approved testimonials:', failure);
        if (active) setLoadError('Customer stories are temporarily unavailable.');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!form.photo) { setPreview(''); return; }
    const url = URL.createObjectURL(form.photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [form.photo]);

  const close = () => { setOpen(false); setSent(false); setError(''); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const phone = form.phone.replace(/\D/g, '');
    if (phone.length < 10 || phone.length > 15) return setError('Enter a valid phone number (10–15 digits).');
    if (!form.photo) return setError('A photo is required to submit your story.');
    setSending(true);
    try {
      await submitTestimonial({ customerName: form.name, customerPhone: phone, testimony: form.testimony, photo: form.photo });
      setForm(emptyForm);
      setSent(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Your story could not be submitted. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="testimonials" className="sd-section sd-section-alt">
      <div className="sd-wrap">
        <SectionHead kicker="Reviews" title="Stories from" accent="our customers.">
          Worked with SDM? Share your experience. Our team reviews every story before it appears here.
        </SectionHead>
        {loadError && <p role="status" className="sd-note">{loadError}</p>}
        {testimonials.length > 0 && (
          <div className="sd-polaroids">
            {testimonials.map((item, index) => (
              <Reveal key={item.id} delay={(index % 3) * 0.08}>
                <figure className="sd-polaroid">
                  <img src={item.photoUrl} alt="" loading="lazy" />
                  <blockquote>“{item.testimony}”</blockquote>
                  <figcaption>{item.customerName}</figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        )}
        <button type="button" className="sd-btn sd-btn-primary sd-more" onClick={() => setOpen(true)}><Icon name="camera" />Share your story</button>
      </div>

      {open && (
        <Sheet title="Share your story" kicker="Reviews" onClose={close}>
          {sent ? (
            <div className="sd-done" role="status">
              <span><Icon name="check" /></span>
              <h3>Thank you</h3>
              <p>Your story has been sent for review and will appear on the website only if approved.</p>
              <button type="button" className="sd-btn" onClick={close}>Close</button>
            </div>
          ) : (
            <form onSubmit={submit}>
              <p className="sd-note">Your phone number stays private with SDM. Your photo and story become public only after approval.</p>
              <div className="sd-form">
                <Field label="Your name"><input required minLength={2} maxLength={100} autoComplete="name" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></Field>
                <Field label="Phone number (private)"><input required type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></Field>
                <Field label="Your story" wide><textarea required minLength={10} maxLength={2000} rows={4} value={form.testimony} onChange={event => setForm({ ...form, testimony: event.target.value })} /></Field>
                <Field label="Your photo (JPG, PNG or WebP, up to 5 MB)" wide><input required type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setForm({ ...form, photo: event.target.files?.[0] || null })} /></Field>
              </div>
              {preview && <img src={preview} alt="Selected photo preview" className="sd-preview" />}
              {error && <p role="alert" className="sd-error">{error}</p>}
              <button type="submit" className="sd-btn sd-btn-primary sd-btn-block" disabled={sending}>{sending ? 'Submitting…' : 'Submit for approval'}</button>
            </form>
          )}
        </Sheet>
      )}
    </section>
  );
};
