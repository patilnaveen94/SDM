import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { businessInfo } from '../assetsConfig';
import { getMediaConfig } from '../store/mediaStore';
import { Icon, whatsappUrl } from '../site/ui';

const words = ['Frame it.', 'Light it.', 'Shoot it.'];

const pad = (value: number) => String(value).padStart(2, '0');

/** A running camera timecode for the viewfinder. */
const Timecode: React.FC = () => {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span>{pad(Math.floor(seconds / 3600))}:{pad(Math.floor(seconds / 60) % 60)}:{pad(seconds % 60)}</span>;
};

export const Hero: React.FC = () => {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const media = getMediaConfig();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0.1]);

  return (
    <section id="hero" ref={ref} className="sd-hero">
      <motion.div className="sd-hero-media" style={{ y: reduce ? 0 : y }}>
        {media.heroVideoUrl ? (
          <video autoPlay loop muted playsInline preload="metadata" poster={media.heroFallbackImage}>
            <source src={media.heroVideoUrl} type="video/mp4" />
          </video>
        ) : null}
        {/* Sits behind the video, so it shows whenever the video cannot play. */}
        <span style={{ backgroundImage: `url("${media.heroFallbackImage}")` }} />
      </motion.div>
      <div className="sd-hero-shade" />
      <div className="sd-leak sd-leak-a" />
      <div className="sd-leak sd-leak-b" />
      {!reduce && <div className="sd-flash" aria-hidden="true" />}

      <div className="sd-viewfinder" aria-hidden="true">
        <i /><i /><i /><i />
        <p className="sd-hud sd-hud-top"><b />REC <Timecode /></p>
        <p className="sd-hud sd-hud-bottom"><span>ISO 400</span><span>f/1.4</span><span>1/250</span><span>24 fps</span></p>
      </div>

      <motion.div className="sd-hero-content sd-wrap" style={{ opacity: reduce ? 1 : fade }}>
        <motion.p className="sd-chip" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Icon name="pin" />Camera rentals &amp; production · Rajajinagar, Bengaluru
        </motion.p>
        <h1>
          {words.map((word, index) => (
            <motion.span
              key={word}
              initial={reduce ? false : { opacity: 0, filter: 'blur(18px)', y: 24 }}
              animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
              transition={{ duration: 0.8, delay: 0.3 + index * 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {word}
            </motion.span>
          ))}
        </h1>
        <motion.p className="sd-hero-text" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }}>
          <strong>{businessInfo.name}</strong> — cinema cameras, lenses, drones and lights on rent, with a crew that shoots weddings, brands and films.
        </motion.p>
        <motion.div className="sd-hero-actions" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.15 }}>
          <button type="button" className="sd-btn sd-btn-primary sd-btn-lg" onClick={() => window.dispatchEvent(new CustomEvent('sdm:browse', { detail: { tab: 'rental' } }))}>
            <Icon name="camera" />Rent gear
          </button>
          <button type="button" className="sd-btn sd-btn-glass sd-btn-lg" onClick={() => window.dispatchEvent(new CustomEvent('sdm:browse', { detail: { tab: 'events' } }))}>
            <Icon name="calendar" />Book a shoot
          </button>
          <a className="sd-hero-chat" href={whatsappUrl('Hello SDM, I would like to know more about your services.')} target="_blank" rel="noopener noreferrer">
            or chat with us on WhatsApp <Icon name="arrow" />
          </a>
        </motion.div>
      </motion.div>
    </section>
  );
};
