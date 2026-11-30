import React, { useEffect, useState } from 'react';
import { getPublishedUpdates, UpdatePost } from '../store/dataStore';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ModalCloseButton } from './ModalCloseButton';

const DISMISSED_POPUPS_KEY = 'sdm_dismissed_update_popups';

function getDismissedPopupIds(): Set<string> {
  const raw = localStorage.getItem(DISMISSED_POPUPS_KEY);
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.every(value => typeof value === 'string')) return new Set(parsed);
    console.error('Ignoring invalid dismissed announcement list in browser storage.');
  } catch (error) {
    console.error('Could not read dismissed announcements from browser storage:', error);
  }
  return new Set();
}

function getNextPopup(): UpdatePost | null {
  const dismissed = getDismissedPopupIds();
  return getPublishedUpdates().find(post => post.showAsPopup && !dismissed.has(post.id)) || null;
}

export const AnnouncementPopup: React.FC = () => {
  const [post, setPost] = useState<UpdatePost | null>(getNextPopup);
  useBodyScrollLock(Boolean(post));
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const images = post?.images?.length ? post.images : (post?.image ? [post.image] : []);
  const activeImageIndex = Math.min(selectedImageIndex, Math.max(0, images.length - 1));

  useEffect(() => {
    if (!post) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePopup();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [post]);

  const closePopup = () => {
    if (!post) return;
    const dismissed = getDismissedPopupIds();
    dismissed.add(post.id);
    try {
      localStorage.setItem(DISMISSED_POPUPS_KEY, JSON.stringify(Array.from(dismissed).slice(-100)));
      setPost(null);
    } catch (error) {
      console.error('Could not save dismissed announcement state:', error);
      setPost(null);
    }
  };

  if (!post) return null;

  return (
    <div
      className="mobile-dialog-backdrop fixed inset-0 z-[80] grid place-items-center overflow-hidden overscroll-none bg-obsidian/75 p-3 backdrop-blur-sm sm:p-4"
      role="presentation"
      onMouseDown={event => { if (event.target === event.currentTarget) closePopup(); }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="announcement-title" className="mobile-dialog-panel relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/10 bg-dark-surface shadow-2xl">
        <ModalCloseButton label="Close announcement" onClick={closePopup} className="absolute right-3 top-3 z-20 h-11 w-11 ring-4 ring-black/30 backdrop-blur" />
        {images.length > 0 && <img src={images[activeImageIndex]} alt={`Announcement image ${activeImageIndex + 1}`} className="h-40 w-full shrink-0 bg-black/10 p-1 object-contain sm:h-56" />}
        {images.length > 1 && (
          <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-white/5 bg-white/[0.02] p-2">
            {images.map((image, imageIndex) => (
              <button
                key={`${image}-${imageIndex}`}
                type="button"
                onClick={() => setSelectedImageIndex(imageIndex)}
                aria-label={`Show announcement image ${imageIndex + 1}`}
                aria-pressed={imageIndex === activeImageIndex}
                className={`h-10 w-12 shrink-0 overflow-hidden rounded-md border transition ${imageIndex === activeImageIndex ? 'border-gold' : 'border-white/10 opacity-70 hover:opacity-100'}`}
              >
                <img src={image} alt="" className="h-full w-full bg-black/20 p-0.5 object-contain" />
              </button>
            ))}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold">{post.type === 'new_gear' ? 'New at SDM' : 'Announcement'}</p>
          <h2 id="announcement-title" className="modal-title mt-2 font-heading text-2xl font-bold">{post.title}</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-6 text-gray-400">{post.description}</p>
          <button type="button" onClick={closePopup} className="mt-6 min-h-11 w-full rounded-xl bg-gold px-5 py-3 font-semibold text-obsidian transition-colors hover:bg-gold-light">
            Got it
          </button>
        </div>
      </section>
    </div>
  );
};
