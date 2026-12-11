import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { getMediaConfig } from '../store/mediaStore';
import { Icon, Reveal, SectionHead } from '../site/ui';
import { ModalCloseButton } from './ModalCloseButton';

const labels: Record<string, string> = { wedding: 'Weddings', corporate: 'Corporate', rental_gear: 'Gear', videos: 'Videos' };

export const Portfolio: React.FC = () => {
  const items = getMediaConfig().portfolioItems;
  const [filter, setFilter] = useState('all');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  useBodyScrollLock(openIndex !== null);

  const categories = Array.from(new Set(items.map(item => item.category)));
  const shown = filter === 'all' ? items : items.filter(item => item.category === filter);
  const open = openIndex === null ? null : shown[openIndex];
  const move = (step: number) => setOpenIndex(index => index === null ? null : (index + step + shown.length) % shown.length);

  // Nothing to show until the admin adds work in Media.
  if (!items.length) return null;

  return (
    <section id="portfolio" className="sd-section">
      <div className="sd-wrap">
        <SectionHead kicker="Our work" title="Straight from the" accent="contact sheet." />
        {categories.length > 1 && (
          <div className="sd-chips" role="group" aria-label="Kind of work">
            {['all', ...categories].map(value => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? 'All' : labels[value] || value}</button>
            ))}
          </div>
        )}
        <div className="sd-contact-sheet">
          {shown.map((item, index) => (
            <Reveal key={item.id} delay={(index % 3) * 0.07}>
              <button type="button" onClick={() => setOpenIndex(index)} aria-label={`View ${item.title}`}>
                <img src={item.thumbnail} alt={item.title} loading="lazy" />
                <span className="sd-focus" aria-hidden="true"><i /><i /><i /><i /></span>
                {item.type === 'video' && <span className="sd-play"><Icon name="play" /></span>}
                <span className="sd-caption"><strong>{item.title}</strong><small>{item.description}</small></span>
              </button>
            </Reveal>
          ))}
        </div>
      </div>

      {open && createPortal(
        <div
          className="site sd-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={open.title}
          tabIndex={-1}
          ref={node => { if (node && !node.contains(document.activeElement)) node.focus(); }}
          onKeyDown={event => {
            if (event.key === 'Escape') setOpenIndex(null);
            if (event.key === 'ArrowLeft') move(-1);
            if (event.key === 'ArrowRight') move(1);
          }}
          onClick={event => { if (event.target === event.currentTarget) setOpenIndex(null); }}
        >
          {open.type === 'video'
            ? <video key={open.id} src={open.fullUrl} autoPlay controls playsInline />
            : <img key={open.id} src={open.fullUrl} alt={open.title} />}
          <p><strong>{open.title}</strong>{open.description}</p>
          <ModalCloseButton label="Close preview" onClick={() => setOpenIndex(null)} className="absolute right-4 top-4 h-11 w-11" />
          {shown.length > 1 && (
            <div>
              <button type="button" className="sd-round" onClick={() => move(-1)} aria-label="Previous">‹</button>
              <button type="button" className="sd-round" onClick={() => move(1)} aria-label="Next">›</button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </section>
  );
};
