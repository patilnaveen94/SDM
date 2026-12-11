import React, { FormEvent, useState } from 'react';
import { getOrderAmountPaid, getOrderBalance, Order } from '../store/dataStore';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface RecordPaymentModalProps {
  order: Order;
  onClose: () => void;
  onSave: (amount: number) => boolean;
}

function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({ order, onClose, onSave }) => {
  const balance = getOrderBalance(order);
  const [amount, setAmount] = useState(balance.toFixed(2));
  const [error, setError] = useState('');
  useBodyScrollLock(true);

  const paymentAmount = Number(amount);
  const validAmount = amount.trim() !== ''
    && Number.isFinite(paymentAmount)
    && paymentAmount > 0
    && paymentAmount <= balance + 0.005;
  const remainingBalance = Math.max(0, balance - paymentAmount);
  const willSettle = validAmount && remainingBalance <= 0.005;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validAmount) {
      setError(`Enter an amount greater than ₹0 and no more than ${formatCurrency(balance)}.`);
      return;
    }
    if (!onSave(Math.round(paymentAmount * 100) / 100)) {
      setError('The payment could not be recorded. The amount due may have changed; close and reopen this dialog.');
    }
  };

  return (
    <div
      className="mobile-dialog-backdrop fixed inset-0 z-[70] grid place-items-center overflow-hidden overscroll-none bg-obsidian/85 p-2 backdrop-blur-sm sm:p-4"
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-payment-title"
        className="mobile-dialog-panel max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-dark-surface p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6"
        onMouseDown={event => event.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="record-payment-title" className="modal-title text-lg font-bold">Record payment</h2>
            <p className="mt-1 text-xs text-gray-500">{order.customerName} · Order {order.id}</p>
          </div>
          <ModalCloseButton label="Close payment dialog" onClick={onClose} />
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Already paid</p>
            <p className="mt-1 text-sm font-bold text-white">{formatCurrency(getOrderAmountPaid(order))}</p>
          </div>
          <div className="rounded-xl border border-blue-400/20 bg-blue-500/[0.06] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-200">Amount due</p>
            <p className="mt-1 text-sm font-bold text-white">{formatCurrency(balance)}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="record-payment-amount" className="block text-xs font-semibold text-gray-300">
            Amount received
          </label>
          <div className="relative mt-2">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-gray-400">₹</span>
            <input
              id="record-payment-amount"
              type="number"
              inputMode="decimal"
              min="0.01"
              max={balance.toFixed(2)}
              step="0.01"
              required
              autoFocus
              value={amount}
              onChange={event => { setAmount(event.target.value); setError(''); }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'record-payment-error' : 'record-payment-outcome'}
              className="w-full rounded-xl border border-white/10 bg-white/5 py-3 pl-8 pr-3 text-sm text-white focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-400/20"
            />
          </div>
          {error ? (
            <p id="record-payment-error" role="alert" className="mt-2 text-xs text-red-300">{error}</p>
          ) : (
            <p id="record-payment-outcome" aria-live="polite" className="mt-2 text-xs text-gray-400">
              {willSettle
                ? order.status === 'returned_pending_payment'
                  ? 'This payment will clear the balance and close the order.'
                  : 'This clears the balance. The order closes once the gear is back.'
                : `Remaining after payment: ${formatCurrency(remainingBalance)}.`}
            </p>
          )}

          <div className="mt-6 grid grid-cols-2 gap-2">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-gray-300 transition hover:bg-white/5">
              Cancel
            </button>
            <button type="submit" disabled={!validAmount} className="min-h-11 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              Record payment
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
