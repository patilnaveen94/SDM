import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { businessInfo } from '../assetsConfig';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export const callUrl = `tel:+91${businessInfo.phone}`;
export const whatsappUrl = (message?: string) =>
  `https://wa.me/91${businessInfo.whatsapp}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
export const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`SDM Camera Rentals ${businessInfo.address}`)}`;

const paths: Record<string, React.ReactNode> = {
  camera: <><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7H7l1.6-2.4h6.8L17 7h2.5A1.5 1.5 0 0 1 21 8.500v9a1.5 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z" /><circle cx="12" cy="13" r="3.8" /></>,
  aperture: <><circle cx="12" cy="12" r="9" /><path d="m14.3 8 5.2 9M9.7 8h10.4M7.4 12l5.2-9M9.7 16 4.5 7M14.3 16H3.9M16.6 12l-5.2 9" /></>,
  calendar: <><rect x="3.500" y="5" width="17" height="15.500" rx="2" /><path d="M3.500 10h17M8 3v4M16 3v4" /></>,
  home: <path d="m3 11 9-7 9 7M5.500 9.500V20h13V9.500" />,
  phone: <path d="M5 4h4l1.500 4.500-2.200 1.600a12 12 0 0 0 5.600 5.600l1.600-2.200L20 15v4a1.500 1.500 0 0 1-1.600 1.500C10.200 20 4 13.800 3.500 5.600A1.500 1.500 0 0 1 5 4z" />,
  chat: <path d="M4 20l1.300-4A8 8 0 1 1 8 18.700zM9 9.500c0 3 2.500 5.500 5.500 5.500l1-1.500-2-1-1 1c-1-.500-2-1.500-2.500-2.500l1-1-1-2z" />,
  mail: <><rect x="3" y="5.500" width="18" height="13" rx="2" /><path d="m3.500 7 8.500 6.500L20.500 7" /></>,
  pin: <><path d="M12 21s7-6 7-11.500a7 7 0 1 0-14 0C5 15 12 21 12 21z" /><circle cx="12" cy="9.500" r="2.500" /></>,
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.500 4.500 4.500L19 7.500" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  search: <><circle cx="11" cy="11" r="6.500" /><path d="m16 16 4.500 4.500" /></>,
  bag: <><path d="M5 8h14l-1 12H6z" /><path d="M9 9V7a3 3 0 0 1 6 0v2" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h10" />,
  play: <path d="M8 5.500v13l11-6.500z" />,
};

export const Icon: React.FC<{ name: keyof typeof paths | string; className?: string }> = ({ name, className = '' }) => (
  <svg viewBox="0 0 24 24" className={`sd-icon ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths[name]}
  </svg>
);

/** Fades content up the first time it scrolls into view. */
export const Reveal: React.FC<{ children: React.ReactNode; delay?: number; className?: string }> = ({ children, delay = 0, className }) => {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
};

export const SectionHead: React.FC<{ kicker: string; title: string; accent: string; children?: React.ReactNode }> = ({ kicker, title, accent, children }) => (
  <Reveal className="sd-head">
    <p className="sd-kicker"><Icon name="aperture" />{kicker}</p>
    <h2>{title} <em>{accent}</em></h2>
    {children && <p className="sd-lead">{children}</p>}
  </Reveal>
);

/** Bottom sheet on phones, centred dialog on larger screens. */
export const Sheet: React.FC<{
  title: string;
  kicker?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, kicker, onClose, footer, children }) => {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useBodyScrollLock(true);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, []);

  return createPortal(
    <div className="site sd-sheet-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="sd-sheet">
        <header>
          <div className="min-w-0">
            {kicker && <p className="sd-kicker">{kicker}</p>}
            <h2>{title}</h2>
          </div>
          <button type="button" className="sd-round" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </header>
        <div className="sd-sheet-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
};

export const Field: React.FC<{ label: string; error?: string; wide?: boolean; half?: boolean; children: React.ReactNode }> = ({ label, error, wide, half, children }) => (
  <label className={`sd-field${wide ? ' sd-wide' : ''}${half ? ' sd-half' : ''}`}>
    <span>{label}</span>
    {children}
    {error && <small role="alert">{error}</small>}
  </label>
);
