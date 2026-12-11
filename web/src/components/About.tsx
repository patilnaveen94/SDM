import React, { useState } from 'react';
import { businessInfo } from '../assetsConfig';
import { getMediaConfig } from '../store/mediaStore';
import { callUrl, Icon, Reveal, SectionHead } from '../site/ui';

const tabs = ['Films', 'Experience', 'Clients', 'Expertise'] as const;

export const About: React.FC = () => {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Films');
  const { founder } = businessInfo;
  const media = getMediaConfig();

  return (
    <section id="about" className="sd-section">
      <div className="sd-wrap">
        <SectionHead kicker="Behind the lens" title="The vision behind" accent="every frame." />
        <div className="sd-about">
          <Reveal>
            <figure className="sd-portrait">
              <img src={media.founderImage} alt={founder.name} loading="lazy" />
              <figcaption>
                <strong>{founder.name}</strong>
                <span>{founder.title}</span>
              </figcaption>
            </figure>
          </Reveal>

          <Reveal delay={0.1} className="min-w-0">
            <p className="sd-bio">{founder.bio}</p>
            <div className="sd-chips" role="group" aria-label="More about the founder">
              {tabs.map(value => <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>{value}</button>)}
            </div>

            <div className="sd-panel" key={tab}>
              {tab === 'Films' && (
                <ul className="sd-films">
                  {founder.filmography.map((film, index) => (
                    <li key={film.title}><b>{String(index + 1).padStart(2, '0')}</b><span><strong>{film.title}</strong><small>{film.role}</small></span></li>
                  ))}
                </ul>
              )}
              {tab === 'Experience' && (
                <ol className="sd-timeline">
                  {founder.workHistory.map(position => (
                    <li key={`${position.role}-${position.organization}`}>
                      <strong>{position.role}</strong>
                      <small>{position.organization}{position.period ? ` · ${position.period}` : ''}</small>
                      <p>{position.description}</p>
                    </li>
                  ))}
                </ol>
              )}
              {tab === 'Clients' && (
                <ul className="sd-clients">
                  {founder.clientele.map(group => (
                    <li key={group.category}><small>{group.category}</small><strong>{group.organizations.join(' · ')}</strong><span>{group.relationship}</span></li>
                  ))}
                </ul>
              )}
              {tab === 'Expertise' && (
                <>
                  <ul className="sd-ticks">{founder.credentials.map(value => <li key={value}><Icon name="check" />{value}</li>)}</ul>
                  {founder.services.map(service => (
                    <div key={service.category}>
                      <h3>{service.category}</h3>
                      <ul className="sd-specs">{service.offerings.map(value => <li key={value}>{value}</li>)}</ul>
                    </div>
                  ))}
                </>
              )}
            </div>
            <a href={callUrl} className="sd-btn sd-btn-primary sd-about-call"><Icon name="phone" />Talk to us</a>
          </Reveal>
        </div>
      </div>
    </section>
  );
};
