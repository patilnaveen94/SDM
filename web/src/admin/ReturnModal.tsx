import React, { useEffect, useState } from 'react';
import {
  calculateLateReturnCharge,
  getOutstandingOrderItems,
  markItemsPartiallyReturned,
  Order,
} from '../store/dataStore';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { toast } from './ui/feedback';

export function formatLateDuration(lateHours: number): string {
  const totalMinutes = Math.floor(lateHours * 60);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  return [
    days ? `${days} day${days === 1 ? '' : 's'}` : '',
    hours ? `${hours} hour${hours === 1 ? '' : 's'}` : '',
    minutes ? `${minutes} min` : '',
  ].filter(Boolean).join(' ') || 'less than a minute';
}

interface PendingReturn {
  returnedItems: Array<{ gearId: string; quantity: number }>;
  note: string;
  recordMissingItems: boolean;
  lateHours: number;
  lateCharge: number;
}

const inputCls = 'w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white text-sm focus:border-gold focus:outline-none transition-colors placeholder-gray-500';

export const ReturnModal: React.FC<{ order: Order; onClose: () => void; onSaved?: () => void }> = ({ order, onClose, onSaved }) => {
  const outstanding = getOutstandingOrderItems(order);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [late, setLate] = useState<PendingReturn | null>(null);
  useBodyScrollLock(true);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const save = (pending: Omit<PendingReturn, 'lateCharge' | 'lateHours'>, lateCharge: number, lateHours: number) => {
    const updated = markItemsPartiallyReturned(order.id, pending.returnedItems, pending.note, pending.recordMissingItems, lateCharge, lateHours);
    if (!updated) {
      setError('Could not save this return. Check quantities and try again.');
      setLate(null);
      return;
    }
    toast(updated.status === 'partially_returned' ? 'Part return saved. The order stays open.' : 'Gear received.');
    onClose();
    onSaved?.();
  };

  const submit = (received: Record<string, number>, recordMissingItems = false) => {
    const returnedItems = Object.entries(received)
      .filter(([, quantity]) => quantity > 0)
      .map(([gearId, quantity]) => ({ gearId, quantity }));
    if (returnedItems.length === 0 && !recordMissingItems) {
      setError('Enter the quantity received for at least one item.');
      return;
    }
    const pending = {
      returnedItems,
      recordMissingItems,
      note: note.trim() || (returnedItems.length > 0
        ? `Returned ${returnedItems.map(item => `${order.items.find(line => line.gearId === item.gearId)?.gearName || 'item'} ×${item.quantity}`).join(', ')}.`
        : 'No items received; outstanding items remain open for follow-up.'),
    };
    const charge = calculateLateReturnCharge(order, returnedItems);
    if (charge.amount > 0) {
      setLate({ ...pending, lateHours: charge.lateHours, lateCharge: charge.amount });
      setError('');
      return;
    }
    save(pending, 0, 0);
  };

  const everything = () => submit(Object.fromEntries(outstanding.map(item => [item.gearId, item.quantity])));
  const incomplete = outstanding.some(item => item.quantity - (quantities[item.gearId] || 0) > 0);
  const anySelected = outstanding.some(item => (quantities[item.gearId] || 0) > 0);

  return (
    <div className="mobile-dialog-backdrop fixed inset-0 z-[60] grid place-items-center overflow-hidden overscroll-none bg-obsidian/90 p-2 backdrop-blur-sm sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="partial-return-title" className="mobile-dialog-panel max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-dark-surface p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6" onMouseDown={event => event.stopPropagation()}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="partial-return-title" className="modal-title text-lg font-bold">Record returned items</h2>
            <p className="mt-1 text-xs text-gray-500">{order.customerName} · {outstanding.reduce((sum, item) => sum + item.quantity, 0)} unit(s) still out</p>
          </div>
          <ModalCloseButton label="Close return dialog" onClick={onClose} />
        </div>
        {late ? (
          <div role="alertdialog" aria-labelledby="late-return-title" aria-describedby="late-return-description" className="rounded-2xl border border-orange-400/20 bg-orange-500/[0.06] p-4">
            <h3 id="late-return-title" className="text-base font-bold text-orange-200">Return deadline missed</h3>
            <p id="late-return-description" className="mt-2 text-sm leading-6 text-gray-300">
              Due back {order.endDate} {order.endTime || 'by end of day'}; this return is {formatLateDuration(late.lateHours)} late. The prorated late fee for the returned quantities is <span className="font-bold text-white">₹{late.lateCharge.toLocaleString('en-IN')}</span>.
            </p>
            <p className="mt-2 text-xs leading-5 text-gray-500">The fee uses each item’s daily rental rate divided by 24, multiplied by the overdue hours.</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => save(late, late.lateCharge, late.lateHours)} className="min-h-11 rounded-xl bg-orange-500 px-4 py-3 text-sm font-bold text-white hover:bg-orange-600">
                Charge ₹{late.lateCharge.toLocaleString('en-IN')} and save
              </button>
              <button type="button" onClick={() => save(late, 0, 0)} className="min-h-11 rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-gray-300 hover:bg-white/5">
                Save without extra charge
              </button>
              <button type="button" onClick={() => setLate(null)} className="min-h-11 rounded-xl px-4 py-2 text-sm text-gray-500 hover:text-white sm:col-span-2">
                Back to return details
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" onClick={everything} className="admin-button admin-button-primary mb-4 w-full">✓ Everything is back</button>
            <p className="mb-2 text-xs text-gray-500">Or tick only what you received:</p>
            <div className="space-y-3">
              {outstanding.map(item => (
                <div key={item.gearId} className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <label className="flex min-w-0 items-center gap-3">
                    <input
                      aria-label={`Mark ${item.gearName} as returned`}
                      type="checkbox"
                      checked={(quantities[item.gearId] || 0) > 0}
                      onChange={event => { setQuantities(current => ({ ...current, [item.gearId]: event.target.checked ? item.quantity : 0 })); setError(''); }}
                      className="h-5 w-5 shrink-0 accent-blue-700"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-white">{item.gearName}</span>
                      <span className="block text-xs text-gray-500">{item.quantity} still out</span>
                    </span>
                  </label>
                  {(quantities[item.gearId] || 0) > 0 && item.quantity > 1 && (
                    <label className="flex shrink-0 items-center gap-2 text-xs text-gray-400">
                      Received
                      <input
                        aria-label={`Quantity of ${item.gearName} returned`}
                        type="number"
                        min={1}
                        max={item.quantity}
                        step={1}
                        value={quantities[item.gearId]}
                        onChange={event => setQuantities(current => ({ ...current, [item.gearId]: Math.min(item.quantity, Math.max(0, Math.floor(Number(event.target.value) || 0))) }))}
                        className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center text-sm text-white"
                      />
                      / {item.quantity}
                    </label>
                  )}
                </div>
              ))}
            </div>
            <label className="mt-4 block text-xs text-gray-400">
              Return note (optional details or missing items)
              <textarea value={note} onChange={event => { setNote(event.target.value); setError(''); }} rows={2} className={inputCls + ' mt-2 resize-none'} placeholder="E.g. Returned camera body; one battery is still missing." />
            </label>
            {error && <p role="alert" className="mt-2 text-xs text-red-400">{error}</p>}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button type="button" disabled={!anySelected} onClick={() => submit(quantities)} className="rounded-xl bg-gold py-3 text-sm font-bold text-obsidian disabled:opacity-40">
                {anySelected && !incomplete ? 'Complete Return' : 'Save Partial Return'}
              </button>
              {incomplete && (
                <button type="button" onClick={() => submit(quantities, true)} className="rounded-xl border border-orange-400/30 bg-orange-500/10 py-3 text-sm font-bold text-orange-200 hover:bg-orange-500/20">
                  Record Missing Items · Keep Order Open
                </button>
              )}
              <button type="button" onClick={onClose} className="rounded-xl border border-white/10 py-3 text-sm text-gray-300 sm:col-span-2">Cancel</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
