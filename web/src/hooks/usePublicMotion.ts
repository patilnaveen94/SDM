import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

const COMPACT_VIEWPORT = '(max-width: 767px)';

function isCompactViewport(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(COMPACT_VIEWPORT).matches;
}

export function usePublicMotion() {
  const [isMobile, setIsMobile] = useState(isCompactViewport);
  const prefersReducedMotion = useReducedMotion();
  const shouldReduceMotion = prefersReducedMotion === true;

  useEffect(() => {
    const query = window.matchMedia(COMPACT_VIEWPORT);
    const updateViewport = () => setIsMobile(query.matches);
    updateViewport();
    query.addEventListener('change', updateViewport);
    return () => query.removeEventListener('change', updateViewport);
  }, []);

  const duration = shouldReduceMotion ? 0 : isMobile ? 0.42 : 0.68;
  const revealDistance = shouldReduceMotion ? 0 : isMobile ? 14 : 28;
  const staggerDelay = (index: number) => (
    shouldReduceMotion ? 0 : Math.min(Math.max(index, 0), 6) * (isMobile ? 0.045 : 0.09)
  );

  return {
    isMobile,
    shouldReduceMotion,
    duration,
    revealDistance,
    staggerDelay,
    canHover: !isMobile && !shouldReduceMotion,
    tapScale: shouldReduceMotion ? 1 : 0.985,
  };
}
