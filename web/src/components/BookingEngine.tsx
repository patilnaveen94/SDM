import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { EventBooking, EventGroup } from '../site/EventBooking';
import { GearShop } from '../site/GearShop';
import { Icon, SectionHead } from '../site/ui';

type Tab = 'rental' | 'events';

const steps = {
  rental: ['Pick your gear', 'Choose dates and send', 'We confirm, you collect'],
  events: ['Choose a shoot', 'Share date and details', 'We confirm and plan it'],
};

export const BookingEngine: React.FC = () => {
  const [tab, setTab] = useState<Tab>('rental');
  const [group, setGroup] = useState<EventGroup>('all');
  const section = useRef<HTMLElement>(null);

  // The hero and service tiles open the right part of this section.
  useEffect(() => {
    const browse = (event: Event) => {
      const detail = (event as CustomEvent<{ tab: Tab; group?: EventGroup }>).detail;
      setTab(detail.tab);
      setGroup(detail.group || 'all');
      section.current?.scrollIntoView({ behavior: 'smooth' });
    };
    window.addEventListener('sdm:browse', browse);
    return () => window.removeEventListener('sdm:browse', browse);
  }, []);

  return (
    <section id="booking" ref={section} className="sd-section sd-section-alt">
      <div className="sd-wrap">
        <SectionHead kicker="Rent & book" title="Build your kit or" accent="book the crew.">
          Send a free enquiry. No payment is needed here.
        </SectionHead>
        <div className="sd-tabs" role="group" aria-label="Rent gear or book a shoot">
          {(['rental', 'events'] as Tab[]).map(value => (
            <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>
              {tab === value && <motion.span layoutId="sd-tab" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <Icon name={value === 'rental' ? 'camera' : 'calendar'} />
              {value === 'rental' ? 'Rent gear' : 'Book a shoot'}
            </button>
          ))}
        </div>
        <ol className="sd-steps">
          {steps[tab].map((step, index) => <li key={step}><b>{index + 1}</b>{step}</li>)}
        </ol>
        <GearShop visible={tab === 'rental'} />
        <EventBooking visible={tab === 'events'} group={group} onGroup={setGroup} />
      </div>
    </section>
  );
};
