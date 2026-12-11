import React from 'react';
import { MotionConfig } from 'framer-motion';
import { About } from '../components/About';
import { Academy } from '../components/Academy';
import { AnnouncementPopup } from '../components/AnnouncementPopup';
import { BookingEngine } from '../components/BookingEngine';
import { Footer } from '../components/Footer';
import { Hero } from '../components/Hero';
import { Navbar } from '../components/Navbar';
import { Partners } from '../components/Partners';
import { Portfolio } from '../components/Portfolio';
import { Testimonials } from '../components/Testimonials';
import { FilmStrip, Services } from '../site/Services';
import { callUrl, Icon, whatsappUrl } from '../site/ui';
import '../site/site.css';

/** App-style bar so the main actions are always under the thumb on phones. */
const MobileBar: React.FC = () => (
  <nav className="sd-bar" aria-label="Quick actions">
    <a href="#hero"><Icon name="home" />Home</a>
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('sdm:browse', { detail: { tab: 'rental' } }))}><Icon name="camera" />Gear</button>
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('sdm:browse', { detail: { tab: 'events' } }))}><Icon name="calendar" />Book</button>
    <a href={callUrl}><Icon name="phone" />Call</a>
    <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer"><Icon name="chat" />Chat</a>
  </nav>
);

export const PublicSite: React.FC = () => (
  <MotionConfig reducedMotion="user">
    <div className="site">
      <Navbar />
      <main className="sd-main">
        <Hero />
        <FilmStrip />
        <Services />
        <BookingEngine />
        <Portfolio />
        <About />
        <Testimonials />
        <Academy />
        <Partners />
      </main>
      <Footer />
      <MobileBar />
      <AnnouncementPopup />
    </div>
  </MotionConfig>
);
