import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { businessInfo, webNavItems } from '../assetsConfig';
import { ThemeToggle } from './ThemeToggle';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ModalCloseButton } from './ModalCloseButton';
import { usePublicMotion } from '../hooks/usePublicMotion';

export const Navbar: React.FC = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { isMobile, shouldReduceMotion, duration, revealDistance, staggerDelay, canHover, tapScale } = usePublicMotion();
  useBodyScrollLock(isMobileMenuOpen);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 80);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileMenuOpen]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    const target = document.getElementById(href.replace('#', ''));
    if (target) {
      const offset = 80;
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
    }
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      <motion.nav
        initial={shouldReduceMotion ? false : { y: isMobile ? -12 : -60 }}
        animate={{ y: 0 }}
        transition={{ duration, ease: [0.16, 1, 0.3, 1] }}
        className={`public-navigation fixed left-0 right-0 top-0 z-50 transition-all duration-500 ${
          isScrolled
            ? 'bg-black/70 backdrop-blur-2xl border-b border-white/5'
            : 'bg-transparent'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3 md:h-20">
            <motion.a href="#hero" aria-label={`${businessInfo.name}, home`} onClick={(e) => handleNavClick(e, '#hero')} whileHover={canHover ? { scale: 1.02 } : undefined} whileTap={shouldReduceMotion ? undefined : { scale: tapScale }} className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <span className="header-brand-logo h-10 w-[72px] shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black shadow-md sm:h-12 sm:w-[86px]">
                <img src="/sdm-header-logo.png" alt="SDM Productions logo" className="h-full w-full object-contain" />
              </span>
              <span className="block truncate text-sm font-heading font-bold text-white sm:text-base md:text-lg">
                {businessInfo.name}
              </span>
            </motion.a>

            {/* Desktop */}
            <div className="hidden items-center gap-4 lg:flex xl:gap-7 2xl:gap-9">
              {webNavItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item.href)}
                  className="whitespace-nowrap py-3 text-xs font-medium uppercase tracking-wider text-gray-400 transition-colors duration-300 hover:text-white"
                >
                  {item.label}
                </a>
              ))}
              <a
                href={`tel:${businessInfo.phone}`}
                className="px-5 py-2 rounded-full bg-white/10 border border-white/10 text-white text-xs font-semibold uppercase tracking-wider hover:bg-gold hover:text-obsidian hover:border-gold transition-all duration-500"
              >
                Call Now
              </a>
              <ThemeToggle />
            </div>

            {/* Mobile and tablet navigation */}
            <button
              type="button"
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 transition-colors hover:bg-white/10 lg:hidden"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle navigation menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-navigation"
            >
              <div className="flex h-4 w-5 flex-col justify-between">
                <span className={`theme-menu-line h-px w-full bg-white transition-all duration-300 ${isMobileMenuOpen ? 'rotate-45 translate-y-1.5' : ''}`} />
                <span className={`theme-menu-line h-px w-full bg-white transition-all duration-300 ${isMobileMenuOpen ? 'opacity-0' : ''}`} />
                <span className={`theme-menu-line h-px w-full bg-white transition-all duration-300 ${isMobileMenuOpen ? '-rotate-45 -translate-y-1.5' : ''}`} />
              </div>
            </button>
          </div>
        </div>
      </motion.nav>

      {/* Mobile Menu - Full screen overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: isMobile ? Math.min(duration, 0.28) : duration }}
            id="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-label="Main navigation"
            className="fixed inset-0 z-[60] flex flex-col bg-obsidian px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-24 lg:hidden"
          >
            <ModalCloseButton
              label="Close navigation menu"
              onClick={() => setIsMobileMenuOpen(false)}
              className="absolute right-4 top-4 h-11 w-11"
            />
            <div className="mb-8 border-b border-white/10 pb-6">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">Explore SDM</p>
              <p className="mt-2 text-sm text-gray-500">Production, gear rentals and hands-on training.</p>
            </div>
            <nav className="flex flex-col">
              {webNavItems.map((item, i) => (
                <motion.a
                  key={item.href}
                  href={item.href}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: revealDistance * 0.6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration, delay: staggerDelay(i) }}
                  whileTap={shouldReduceMotion ? undefined : { scale: tapScale }}
                  className="flex min-h-14 items-center justify-between border-b border-white/5 py-3 font-heading text-2xl font-medium text-white transition-colors hover:text-gold"
                  onClick={(e) => handleNavClick(e, item.href)}
                >
                  {item.label}<span className="text-base text-gold" aria-hidden="true">↗</span>
                </motion.a>
              ))}
            </nav>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-8">
              <ThemeToggle />
              <div className="flex-1">
                <a href={`tel:${businessInfo.phone}`} className="flex min-h-12 items-center justify-center rounded-full border border-white/15 px-4 text-sm font-semibold text-white">Call us</a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
