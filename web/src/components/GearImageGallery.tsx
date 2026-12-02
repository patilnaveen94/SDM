import React, { ReactNode, useRef } from 'react';
import { motion } from 'framer-motion';
import { usePublicMotion } from '../hooks/usePublicMotion';

interface GearImageGalleryProps {
  images: string[];
  currentIndex: number;
  label: string;
  onChange: (index: number) => void;
  stageClassName?: string;
  thumbnailRailClassName?: string;
  activeThumbnailClassName?: string;
  stageOverlay?: ReactNode;
  fallback?: ReactNode;
}

export const GearImageGallery: React.FC<GearImageGalleryProps> = ({
  images,
  currentIndex,
  label,
  onChange,
  stageClassName = '',
  thumbnailRailClassName = '',
  activeThumbnailClassName = 'border-gold',
  stageOverlay,
  fallback,
}) => {
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const { shouldReduceMotion, duration } = usePublicMotion();
  if (images.length === 0) {
    return (
      <div className={`relative isolate overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 ${stageClassName}`}>
        {fallback}
        {stageOverlay}
      </div>
    );
  }

  const activeIndex = Math.min(Math.max(currentIndex, 0), images.length - 1);
  const changeBy = (amount: number) => {
    if (images.length > 1) onChange((activeIndex + amount + images.length) % images.length);
  };
  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
      changeBy(deltaX < 0 ? 1 : -1);
    }
  };

  return (
    <div className="overflow-hidden">
      <div
        role="region"
        aria-label={`${label} photo gallery`}
        aria-roledescription="carousel"
        tabIndex={0}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            changeBy(-1);
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            changeBy(1);
          }
        }}
        onTouchStart={event => {
          const touch = event.touches[0];
          if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY };
        }}
        onTouchEnd={handleTouchEnd}
        className={`relative isolate touch-pan-y overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold ${stageClassName}`}
      >
        <motion.img
          key={`${images[activeIndex]}-${activeIndex}`}
          src={images[activeIndex]}
          alt={`${label} photo ${activeIndex + 1} of ${images.length}`}
          draggable={false}
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.99 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: shouldReduceMotion ? 0 : Math.min(duration, 0.28), ease: 'easeOut' }}
          className="h-full w-full select-none bg-black/10 p-2 object-contain sm:p-4"
        />
        {stageOverlay}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => changeBy(-1)}
              aria-label={`Previous ${label} photo`}
              className={`absolute left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/55 text-2xl leading-none text-white shadow-lg backdrop-blur transition ${shouldReduceMotion ? '' : 'active:scale-95'} sm:hover:bg-black/80`}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              onClick={() => changeBy(1)}
              aria-label={`Next ${label} photo`}
              className={`absolute right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/55 text-2xl leading-none text-white shadow-lg backdrop-blur transition ${shouldReduceMotion ? '' : 'active:scale-95'} sm:hover:bg-black/80`}
            >
              <span aria-hidden="true">›</span>
            </button>
            <span className="absolute bottom-3 right-3 z-20 rounded-full border border-white/10 bg-black/60 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
              {activeIndex + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className={`scrollbar-hide flex gap-2 overflow-x-auto border-t border-white/10 bg-black/25 px-3 py-2.5 ${thumbnailRailClassName}`} aria-label={`${label} photo thumbnails`}>
          {images.map((image, imageIndex) => (
            <button
              key={`${image}-${imageIndex}`}
              type="button"
              onClick={() => onChange(imageIndex)}
              aria-label={`Show ${label} photo ${imageIndex + 1}`}
              aria-pressed={imageIndex === activeIndex}
              className={`h-14 w-[4.5rem] shrink-0 overflow-hidden rounded-lg border-2 bg-black/20 transition duration-150 ${shouldReduceMotion ? '' : 'active:scale-95'} ${imageIndex === activeIndex ? activeThumbnailClassName : 'border-white/10 opacity-70 sm:hover:opacity-100'}`}
            >
              <img src={image} alt="" loading="lazy" className="h-full w-full p-1 object-contain" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
