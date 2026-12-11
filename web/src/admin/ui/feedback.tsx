import React, { useEffect, useState } from 'react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

export type ToastTone = 'success' | 'danger' | 'info';

interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

type PendingConfirm = ConfirmOptions & { resolve: (accepted: boolean) => void };

let showToast: ((toast: Toast) => void) | null = null;
let showConfirm: ((request: PendingConfirm) => void) | null = null;
let nextToastId = 0;

export function toast(message: string, tone: ToastTone = 'success'): void {
  showToast?.({ id: ++nextToastId, message, tone });
}

/** Styled replacement for window.confirm. Resolves false when dismissed. */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return new Promise(resolve => {
    if (showConfirm) showConfirm({ ...options, resolve });
    else resolve(window.confirm(options.message));
  });
}

const ConfirmDialog: React.FC<{ request: PendingConfirm; onDone: (accepted: boolean) => void }> = ({ request, onDone }) => {
  useBodyScrollLock(true);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onDone(false);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onDone]);

  return (
    <div className="admin-confirm-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onDone(false); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message" className="admin-confirm">
        <h2 id="confirm-title">{request.title}</h2>
        <p id="confirm-message">{request.message}</p>
        <div>
          <button type="button" autoFocus className="admin-button" onClick={() => onDone(false)}>Cancel</button>
          <button type="button" className={`admin-button ${request.danger ? 'admin-button-danger' : 'admin-button-primary'}`} onClick={() => onDone(true)}>
            {request.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const FeedbackHost: React.FC = () => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [request, setRequest] = useState<PendingConfirm | null>(null);

  useEffect(() => {
    showToast = item => {
      setToasts(current => [...current.slice(-2), item]);
      window.setTimeout(() => setToasts(current => current.filter(existing => existing.id !== item.id)), 4500);
    };
    showConfirm = setRequest;
    return () => {
      showToast = null;
      showConfirm = null;
    };
  }, []);

  const done = React.useCallback((accepted: boolean) => {
    setRequest(current => {
      current?.resolve(accepted);
      return null;
    });
  }, []);

  return (
    <>
      <div className="admin-toasts" aria-live="polite">
        {toasts.map(item => <p key={item.id} data-tone={item.tone} className="admin-toast">{item.message}</p>)}
      </div>
      {request && <ConfirmDialog request={request} onDone={done} />}
    </>
  );
};
