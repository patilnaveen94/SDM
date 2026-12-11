import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useScroll } from 'framer-motion';
import { businessInfo } from '../assetsConfig';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { getMediaConfig } from '../store/mediaStore';
import { callUrl, Icon, whatsappUrl } from '../site/ui';
import { ThemeToggle } from './ThemeToggle';

export const Navbar: React.FC = () => {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('hero');
  const { scrollYProgress } = useScroll();
  useBodyScrollLock(open);

  const links = [
    { id: 'booking', label: 'Rent & book' },
    ...(getMediaConfig().portfolioItems.length ? [{ id: 'portfolio', label: 'Our work' }] : []),
    { id: 'about', label: 'About' },
    { id: 'academy', label: 'Academy' },
    { id: 'testimonials', label: 'Reviews' },
    { id: 'contact', label: 'Contact' },
  ];

  useEffect(() => {
    const onScroll = () => {
      setSolid(window.scrollY > 40);
      // The last section whose top has passed the upper third of the screen is the current one.
      const line = window.innerHeight / 3;
      const current = Array.from(document.querySelectorAll<HTMLElement>('.sd-main > section[id], footer[id]'))
        .filter(section => section.getBoundingClientRect().top <= line)
        .pop();
      setActive(current?.id || 'hero');
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <nav className="sd-nav" data-solid={solid || open} aria-label="Main">
        <div className="sd-wrap">
          <a href="#hero" className="sd-brand" aria-label={`${businessInfo.name}, home`}>
            <img src="/sdm-header-logo.png" alt="" />
            <span>{businessInfo.name}</span>
          </a>
          <div className="sd-nav-links">
            {links.map(link => (
              <a key={link.id} href={`#${link.id}`} aria-current={active === link.id ? 'true' : undefined}>{link.label}</a>
            ))}
          </div>
          <ThemeToggle compact />
          <a href={callUrl} className="sd-btn sd-btn-primary sd-nav-call"><Icon name="phone" />Call now</a>
          <button type="button" className="sd-round sd-nav-menu" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
        <motion.i className="sd-progress" style={{ scaleX: scrollYProgress }} aria-hidden="true" />
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            className="sd-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            initial={{ clipPath: 'circle(0% at 92% 4%)' }}
            animate={{ clipPath: 'circle(150% at 92% 4%)' }}
            exit={{ clipPath: 'circle(0% at 92% 4%)' }}
            transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
          >
            {links.map((link, index) => (
              <motion.a
                key={link.id}
                href={`#${link.id}`}
                onClick={event => {
                  event.preventDefault();
                  setOpen(false);
                  // Closing the menu restores the old scroll position first, so move afterwards.
                  window.setTimeout(() => document.getElementById(link.id)?.scrollIntoView({ behavior: 'smooth' }), 80);
                }}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + index * 0.05 }}
              >
                <small>{String(index + 1).padStart(2, '0')}</small>{link.label}<Icon name="arrow" />
              </motion.a>
            ))}
            <div className="sd-menu-actions">
              <a href={callUrl} className="sd-btn sd-btn-primary"><Icon name="phone" />Call</a>
              <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="sd-btn"><Icon name="chat" />WhatsApp</a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
