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
      root.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      body.style.position = 'fixed';
      body.style.top = `-${lockedScrollY}px`;
      body.style.left = '0';
      body.style.right = '0';
      body.style.width = '100%';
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
      window.scrollTo(0, lockedScrollY);
    };
  }, [isLocked]);
}
