import { useEffect } from 'react';

let activeLocks = 0;
let lockedScrollY = 0;
let previousBodyStyles: Pick<CSSStyleDeclaration, 'overflow' | 'position' | 'top' | 'left' | 'right' | 'width'> = {
  overflow: '',
  position: '',
  top: '',
  left: '',
  right: '',
  width: '',
};
let previousDocumentOverflow = '';
let previousDocumentScrollBehavior = '';
let previousVisualViewportStyles = { height: '', offsetTop: '' };
let removeVisualViewportListeners: (() => void) | null = null;

export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;

    const body = document.body;
    const root = document.documentElement;

    if (activeLocks === 0) {
      lockedScrollY = window.scrollY;
      previousBodyStyles = {
        overflow: body.style.overflow,
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        right: body.style.right,
        width: body.style.width,
      };
      previousDocumentOverflow = root.style.overflow;
      previousDocumentScrollBehavior = root.style.scrollBehavior;
      previousVisualViewportStyles = {
        height: root.style.getPropertyValue('--mobile-visual-height'),
        offsetTop: root.style.getPropertyValue('--mobile-visual-offset-top'),
      };
      root.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      body.style.position = 'fixed';
      body.style.top = `-${lockedScrollY}px`;
      body.style.left = '0';
      body.style.right = '0';
      body.style.width = '100%';

      const visualViewport = window.visualViewport;
      const updateVisualViewport = () => {
        root.style.setProperty('--mobile-visual-height', `${Math.round(visualViewport?.height || window.innerHeight)}px`);
        root.style.setProperty('--mobile-visual-offset-top', `${Math.round(visualViewport?.offsetTop || 0)}px`);
      };
      updateVisualViewport();
      visualViewport?.addEventListener('resize', updateVisualViewport);
      visualViewport?.addEventListener('scroll', updateVisualViewport);
      window.addEventListener('resize', updateVisualViewport);
      removeVisualViewportListeners = () => {
        visualViewport?.removeEventListener('resize', updateVisualViewport);
        visualViewport?.removeEventListener('scroll', updateVisualViewport);
        window.removeEventListener('resize', updateVisualViewport);
        if (previousVisualViewportStyles.height) {
          root.style.setProperty('--mobile-visual-height', previousVisualViewportStyles.height);
        } else {
          root.style.removeProperty('--mobile-visual-height');
        }
        if (previousVisualViewportStyles.offsetTop) {
          root.style.setProperty('--mobile-visual-offset-top', previousVisualViewportStyles.offsetTop);
        } else {
          root.style.removeProperty('--mobile-visual-offset-top');
        }
        removeVisualViewportListeners = null;
      };
    }

    activeLocks += 1;
    return () => {
      activeLocks -= 1;
      if (activeLocks !== 0) return;

      body.style.overflow = previousBodyStyles.overflow;
      body.style.position = previousBodyStyles.position;
      body.style.top = previousBodyStyles.top;
      body.style.left = previousBodyStyles.left;
      body.style.right = previousBodyStyles.right;
      body.style.width = previousBodyStyles.width;
      root.style.overflow = previousDocumentOverflow;
      removeVisualViewportListeners?.();
      root.style.scrollBehavior = 'auto';
      try {
        window.scrollTo(0, lockedScrollY);
      } finally {
        root.style.scrollBehavior = previousDocumentScrollBehavior;
      }
    };
  }, [isLocked]);
}
