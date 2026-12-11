import React, { useState } from 'react';
import { getOrders, Order, recordOrderPayment } from '../store/dataStore';
import { handOverOrder } from './handOver';
import { OrderDetailDrawer } from './OrderDetailDrawer';
import { RecordPaymentModal } from './RecordPaymentModal';
import { ReturnModal } from './ReturnModal';
import { toast } from './ui/feedback';
import { money } from './ui/kit';

/** Hand over, receive, collect and view an order without leaving the current screen. */
export function useOrderActions() {
  const [open, setOpen] = useState<{ kind: 'detail' | 'return' | 'payment'; id: string } | null>(null);
  const order = open ? getOrders().find(candidate => candidate.id === open.id) : undefined;
  const close = () => setOpen(null);

  const savePayment = (amount: number): boolean => {
    if (!order || !recordOrderPayment(order.id, amount)) return false;
    close();
    toast(`${money(amount)} received from ${order.customerName}.`);
    return true;
  };

  return {
    view: (target: Order) => setOpen({ kind: 'detail', id: target.id }),
    receive: (target: Order) => setOpen({ kind: 'return', id: target.id }),
    collect: (target: Order) => setOpen({ kind: 'payment', id: target.id }),
    handover: (target: Order) => { handOverOrder(target); },
    dialogs: order && (
      <>
        {open?.kind === 'detail' && <OrderDetailDrawer order={order} onClose={close} />}
        {open?.kind === 'return' && <ReturnModal order={order} onClose={close} />}
        {open?.kind === 'payment' && <RecordPaymentModal order={order} onClose={close} onSave={savePayment} />}
      </>
    ),
  };
}

export type OrderActions = ReturnType<typeof useOrderActions>;
