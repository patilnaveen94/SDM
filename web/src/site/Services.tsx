import React, { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { eventPackages } from '../assetsConfig';
import { Icon, Reveal, SectionHead } from './ui';

const strip = ['Weddings', 'Cinema cameras', 'Brand films', 'Drones', 'Documentaries', 'Anamorphic lenses', 'Podcasts', 'Lighting', 'Product shoots', 'Academy'];

/** A moving film strip of everything SDM does. */
export const FilmStrip: React.FC = () => (
  <div className="sd-film" aria-hidden="true">
    <div>
      {[...strip, ...strip].map((label, index) => <span key={index}><Icon name="aperture" />{label}</span>)}
    </div>
  </div>
);

const Counter: React.FC<{ value: number; suffix?: string; label: string }> = ({ value, suffix = '', label }) => {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (reduce) { setCount(value); return; }
    if (!seen) return;
    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / 1100));
      setCount(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [seen, reduce, value]);

  return <div ref={ref}><strong>{count}{suffix}</strong><span>{label}</span></div>;
};

const imageOf = (category: string) => eventPackages.find(item => item.category === category)?.image || '';

const browse = (tab: 'rental' | 'events', group?: string) =>
  window.dispatchEvent(new CustomEvent('sdm:browse', { detail: { tab, group } }));

const services = [
  { title: 'Gear rentals', text: 'Cameras, lenses, drones, lights and audio by the day.', image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=1200&q=80', action: () => browse('rental'), big: true },
  { title: 'Weddings & family', text: 'Ceremonies, portraits and pre-wedding films.', image: imageOf('wedding'), action: () => browse('events', 'wedding') },
  { title: 'Corporate & brand', text: 'Events, podcasts, products and testimonials.', image: imageOf('corporate'), action: () => browse('events', 'corporate_shoot') },
  { title: 'Films & documentary', text: 'Movie shoots, ads and news coverage.', image: imageOf('documentary_movies'), action: () => browse('events', 'documentary') },
  { title: 'SDM Academy', text: 'Learn camera, lighting and editing.', image: imageOf('podcast'), action: () => document.getElementById('academy')?.scrollIntoView({ behavior: 'smooth' }) },
];

export const Services: React.FC = () => (
  <section id="services" className="sd-section">
    <div className="sd-wrap">
      <SectionHead kicker="What we do" title="Everything your shoot needs," accent="in one place." />
      <div className="sd-bento">
        {services.map((service, index) => (
          <Reveal key={service.title} delay={index * 0.07} className={service.big ? 'sd-bento-big' : undefined}>
            <button type="button" className="sd-tile" onClick={service.action}>
              <img src={service.image} alt="" loading="lazy" />
              <span className="sd-focus" aria-hidden="true"><i /><i /><i /><i /></span>
              <span className="sd-tile-text">
                <strong>{service.title}</strong>
                <small>{service.text}</small>
              </span>
              <span className="sd-tile-go"><Icon name="arrow" /></span>
            </button>
          </Reveal>
        ))}
      </div>
      <Reveal className="sd-stats">
        <Counter value={13} suffix="+" label="Years behind the camera" />
        <Counter value={4} label="Feature film credits" />
        <Counter value={6} suffix="+" label="Client organisations" />
        <Counter value={3} label="Production specialities" />
      </Reveal>
    </div>
  </section>
);
