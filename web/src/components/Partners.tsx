import React from 'react';
import { getActivePartners } from '../store/dataStore';
import { SectionHead } from '../site/ui';

export const Partners: React.FC = () => {
  const partners = getActivePartners();
  if (!partners.length) return null;

  return (
    <section id="partners" className="sd-section sd-section-alt">
      <div className="sd-wrap">
        <SectionHead kicker="Trusted by" title="Associated" accent="partners." />
        <div className="sd-partners">
          {partners.map(partner => {
            const content = (
              <>
                {partner.logo ? <img src={partner.logo} alt="" loading="lazy" /> : <span aria-hidden="true">🤝</span>}
                <strong>{partner.name}</strong>
                {partner.description && <small>{partner.description}</small>}
              </>
            );
            return partner.website
              ? <a key={partner.id} href={partner.website} target="_blank" rel="noopener noreferrer">{content}</a>
              : <div key={partner.id}>{content}</div>;
          })}
        </div>
      </div>
    </section>
  );
};
