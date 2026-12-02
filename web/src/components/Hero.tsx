import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { businessInfo } from '../assetsConfig';
import { getMediaConfig } from '../store/mediaStore';
import { usePublicMotion } from '../hooks/usePublicMotion';

export const Hero: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const media = getMediaConfig();
  const { isMobile, shouldReduceMotion, duration, revealDistance, staggerDelay, canHover, tapScale } = usePublicMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start'],
  });

  const scale = useTransform(scrollYProgress, [0, 1], [1, 1.2]);
  const opacity = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const textY = useTransform(scrollYProgress, [0, 1], [0, -150]);

  return (
    <section
      id="hero"
      data-theme-contrast="true"
      ref={containerRef}
      className="relative min-h-[100svh] w-full overflow-hidden"
    >
      {/* Video Background with scroll zoom */}
      <motion.div style={{ scale: isMobile || shouldReduceMotion ? 1 : scale }} className="absolute inset-0">
        <video
          autoPlay
          loop
          muted
          playsInline
          className={`h-[100svh] min-h-[620px] w-full ${media.heroVideoUrl ? 'object-cover' : 'bg-black object-contain'}`}
          poster={media.heroFallbackImage}
        >
          <source src={media.heroVideoUrl} type="video/mp4" />
        </video>
      </motion.div>

      {/* Dark gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-obsidian" />

      {/* Content */}
      <motion.div
        style={{ y: isMobile || shouldReduceMotion ? 0 : textY, opacity: isMobile || shouldReduceMotion ? 1 : opacity }}
        className="relative z-10 flex min-h-[100svh] flex-col items-center justify-center px-5 pb-24 pt-28 text-center sm:px-8"
      >
        {/* Small badge */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: revealDistance * 0.5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration, delay: staggerDelay(0) }}
          className="mb-6 rounded-full border border-gold/30 bg-black/30 px-4 py-2 backdrop-blur-sm sm:mb-8"
        >
          <span className="text-gold text-xs font-medium tracking-widest uppercase">
            <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-gold align-middle" />
            Premium visual production · Bengaluru
          </span>
        </motion.div>

        <motion.h1
          initial={shouldReduceMotion ? false : { opacity: 0, y: revealDistance * 1.5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration, delay: staggerDelay(1), ease: [0.16, 1, 0.3, 1] }}
          className="max-w-6xl text-[clamp(3.25rem,12vw,8.5rem)] font-heading font-bold leading-[0.94] tracking-tight"
        >
          <span className="block text-white">{businessInfo.name.split(' ')[0]}</span>
          <span className="mt-1 block text-gold-gradient sm:mt-2">
            {businessInfo.name.split(' ').slice(1).join(' ')}
          </span>
        </motion.h1>

        <motion.p
          initial={shouldReduceMotion ? false : { opacity: 0, y: revealDistance }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration, delay: staggerDelay(2), ease: [0.16, 1, 0.3, 1] }}
          className="mt-5 max-w-2xl text-sm font-light leading-7 tracking-wide text-gray-200/80 sm:mt-7 sm:text-lg sm:leading-8"
        >
          {businessInfo.tagline}
        </motion.p>

        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: revealDistance }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration, delay: staggerDelay(3), ease: [0.16, 1, 0.3, 1] }}
          className="mt-8 flex w-full max-w-md flex-col gap-3 sm:mt-10 sm:w-auto sm:max-w-none sm:flex-row sm:gap-4"
        >
          <motion.a
            href="#booking"
            className="group relative min-h-12 overflow-hidden rounded-full bg-gold px-8 py-3.5 text-center text-base font-bold text-obsidian sm:px-9 sm:py-4 sm:text-lg"
            whileHover={canHover ? { scale: 1.03 } : undefined}
            whileTap={shouldReduceMotion ? undefined : { scale: tapScale }}
            transition={{ duration: 0.16 }}
          >
            <span className="relative z-10">Explore gear &amp; services <span aria-hidden="true">→</span></span>
            <div className="absolute inset-0 origin-left scale-x-0 bg-gold-light transition-transform duration-500 sm:group-hover:scale-x-100" />
          </motion.a>
          <motion.a
            href="#academy"
            className="min-h-12 rounded-full border border-white/25 bg-black/15 px-8 py-3.5 text-center text-base font-semibold text-white backdrop-blur-sm transition-all duration-300 hover:border-gold hover:text-gold sm:px-9 sm:py-4 sm:text-lg"
            whileHover={canHover ? { scale: 1.03 } : undefined}
            whileTap={shouldReduceMotion ? undefined : { scale: tapScale }}
            transition={{ duration: 0.16 }}
          >
            Join the Academy
          </motion.a>
        </motion.div>

        {/* Scroll indicator */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1 }}
          transition={{ duration, delay: staggerDelay(5) }}
          className="absolute bottom-6"
        >
          <motion.div
            animate={shouldReduceMotion ? undefined : { y: [0, 4, 0] }}
            transition={{ repeat: Infinity, duration: isMobile ? 2.4 : 2, ease: 'easeInOut' }}
            className="flex flex-col items-center gap-2"
          >
            <a href="#about" className="text-[9px] font-medium uppercase tracking-[2px] text-gray-300/80 sm:text-[10px] sm:tracking-[3px]">
              Scroll to explore
            </a>
            <span className="text-sm text-gold" aria-hidden="true">↓</span>
          </motion.div>
        </motion.div>
      </motion.div>
    </section>
  );
};
