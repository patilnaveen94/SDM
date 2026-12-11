import { useEffect, useRef, useState } from 'react';

/** Animates a headline number towards its latest value. */
export function useCountUp(target: number, duration = 700): number {
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [value, setValue] = useState(reduced ? target : 0);
  const from = useRef(value);

  useEffect(() => {
    if (reduced) {
      setValue(target);
      return;
    }
    const start = from.current;
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const next = progress === 1 ? target : Math.round(start + (target - start) * (1 - (1 - progress) ** 3));
      from.current = next;
      setValue(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, reduced]);

  return value;
}
