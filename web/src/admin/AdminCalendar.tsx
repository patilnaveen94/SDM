import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getOrderBalance, getOrderPayments, getOrderPaymentDateKey, isFutureOrderStart, isOrderReturnOverdue, Order } from '../store/dataStore';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface DayActivity {
  order: Order;
  date: string;
  booked: boolean;
  gearOut: boolean;
  dueBack: boolean;
  overdueReturn: boolean;
  paymentDue: boolean;
  returnedItems: string[];
  partialReturnCount: number;
  payments: Array<{ amount: number; paidAt: string }>;
  partialCollections: Array<{ amount: number; paidAt: string }>;
}

type ActivityMetricType = 'delivery' | 'return' | 'overdueReturn' | 'paymentDue' | 'partialReturn' | 'partialCollection' | 'paymentReceived';

const formatDateKey = (date: Date) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

const parseDateKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const formatDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function getPartialReturnsOnDate(order: Order, date: string): NonNullable<Order['partialReturns']> {
  const cumulativeReturns = new Map<string, number>();
  const partialReturns: NonNullable<Order['partialReturns']> = [];
  const entries = [...(order.partialReturns || [])].sort((first, second) => first.returnedAt.localeCompare(second.returnedAt));

  entries.forEach(entry => {
    entry.items.forEach(item => {
      cumulativeReturns.set(item.gearId, (cumulativeReturns.get(item.gearId) || 0) + item.quantity);
    });
    const stillOutstanding = order.items.some(item => (cumulativeReturns.get(item.gearId) || 0) < item.quantity);
    if (stillOutstanding && entry.returnedAt.slice(0, 10) === date) partialReturns.push(entry);
  });

  return partialReturns;
}

function isFullyReturned(order: Order): boolean {
  if (order.status === 'settled' || order.status === 'returned_pending_payment' || order.returnedAt) return true;
  const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const returnedQuantity = order.items.reduce((sum, item) => sum + (order.returnedItems?.[item.gearId] || 0), 0);
  return totalQuantity > 0 && returnedQuantity >= totalQuantity;
}

function getPartialCollectionsOnDate(order: Order, date: string): NonNullable<Order['paymentHistory']> {
  const payments = [...getOrderPayments(order)].sort((first, second) => first.paidAt.localeCompare(second.paidAt));
  let collected = 0;
  return payments.filter(payment => {
    collected += payment.amount;
    return getOrderPaymentDateKey(payment.paidAt) === date && collected < order.totalAmount;
  });
}

function getDayActivities(orders: Order[], date: string): DayActivity[] {
  return orders.flatMap(order => {
    const booked = order.startDate <= date && order.endDate >= date;
    const gearOut = order.type === 'rental' && order.startDate === date;
    const dueBack = order.type === 'rental' && order.endDate === date && order.deliveryStatus !== 'pending';
    const today = formatDateKey(new Date());
    const hasOutstandingGear = (order.status === 'active' || order.status === 'partially_returned' || order.status === 'overdue')
      && order.deliveryStatus !== 'pending'
      && !isFullyReturned(order);
    const overdueReturn = order.type === 'rental'
      && hasOutstandingGear
      && ((date > order.endDate && date <= today) || (date === today && isOrderReturnOverdue(order)));
    const returnEntries = (order.partialReturns || [])
      .filter(entry => entry.returnedAt.slice(0, 10) === date);
    const partialReturns = getPartialReturnsOnDate(order, date);
    const returnedItems = returnEntries
      .flatMap(entry => entry.items.map(item => `${item.gearName} ×${item.quantity}`));
    const hasRecordedFinalReturn = order.returnedAt?.slice(0, 10) === date;
    if (hasRecordedFinalReturn) {
      const quantitiesReturnedBeforeFinal = new Map<string, number>();
      (order.partialReturns || []).forEach(entry => {
        entry.items.forEach(item => {
          quantitiesReturnedBeforeFinal.set(item.gearId, (quantitiesReturnedBeforeFinal.get(item.gearId) || 0) + item.quantity);
        });
      });
      order.items.forEach(item => {
        const quantity = item.quantity - (quantitiesReturnedBeforeFinal.get(item.gearId) || 0);
        if (quantity > 0) returnedItems.push(`${item.gearName} ×${quantity}`);
      });
    }
    const paymentDueDate = order.returnedAt?.slice(0, 10) || order.endDate;
    const paymentDue = order.deliveryStatus !== 'pending' && paymentDueDate === date && getOrderBalance(order) > 0;
    const payments = getOrderPayments(order)
      .filter(payment => getOrderPaymentDateKey(payment.paidAt) === date);
    const partialCollections = getPartialCollectionsOnDate(order, date);

    return booked || gearOut || dueBack || overdueReturn || paymentDue || returnedItems.length || payments.length
      ? [{ order, date, booked, gearOut, dueBack, overdueReturn, paymentDue, returnedItems, partialReturnCount: partialReturns.length, payments, partialCollections }]
      : [];
  });
}

const metricStyles: Record<ActivityMetricType, { label: string; shortLabel: string; className: string }> = {
  delivery: { label: 'Deliveries / event starts', shortLabel: 'Out', className: 'bg-blue-500/20 text-blue-200' },
  return: { label: 'Returns / due back', shortLabel: 'Return', className: 'bg-green-500/20 text-green-200' },
  overdueReturn: { label: 'Overdue returns', shortLabel: 'Overdue', className: 'bg-rose-500/20 text-rose-200' },
  paymentDue: { label: 'Payments pending', shortLabel: 'Pay due', className: 'bg-violet-500/20 text-violet-200' },
  partialReturn: { label: 'Partial returns', shortLabel: 'Partial', className: 'bg-amber-500/20 text-amber-200' },
  partialCollection: { label: 'Partial collections', shortLabel: 'Collected', className: 'bg-cyan-500/20 text-cyan-200' },
  paymentReceived: { label: 'Payments received', shortLabel: 'Paid', className: 'bg-cyan-500/20 text-cyan-200' },
};

const dayToneClasses = {
  neutral: 'bg-white/[0.025]',
  booking: 'bg-blue-500/10',
  success: 'bg-emerald-500/10',
  partial: 'bg-amber-500/10',
  overdue: 'bg-rose-500/10',
  payment: 'bg-violet-500/10',
  collection: 'bg-cyan-500/10',
};

const ActivityIcon: React.FC<{ type: ActivityMetricType }> = ({ type }) => {
  if (type === 'delivery') {
    return (
      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <rect x="2.25" y="3.5" width="11.5" height="10.25" rx="1.5" />
        <path d="M5 2v3M11 2v3M2.5 6.5h11" />
      </svg>
    );
  }
  if (type === 'return') {
    return (
      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5.5 4 2.5 7l3 3M3 7h6a4 4 0 0 1 4 4v1" />
      </svg>
    );
  }
  if (type === 'paymentDue') {
    return <span aria-hidden="true" className="shrink-0 text-[10px] font-bold leading-none">₹</span>;
  }
  if (type === 'overdueReturn') {
    return <span aria-hidden="true" className="shrink-0 text-[10px] font-bold leading-none">!</span>;
  }
  if (type === 'partialCollection') {
    return <span aria-hidden="true" className="shrink-0 text-[10px] font-bold leading-none">₹</span>;
  }
  if (type === 'partialReturn') {
    return (
      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m2 5 6-3 6 3-6 3zM2 5v6l6 3 6-3V5M8 8v6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="8" r="6" />
      <path d="M5 8.25 7 10l4-4" />
    </svg>
  );
};

const OrderActivityCard: React.FC<{ activity: DayActivity }> = ({ activity }) => {
  const { order, date, booked, gearOut, dueBack, overdueReturn, paymentDue, returnedItems, partialReturnCount, payments, partialCollections } = activity;
  const balance = getOrderBalance(order);
  const overdue = overdueReturn;
  const fulfillment = order.status === 'settled'
    ? 'Completed'
    : order.status === 'returned_pending_payment'
      ? 'Gear returned · payment outstanding'
      : overdue
        ? 'Overdue · gear not fully returned'
        : order.status === 'partially_returned'
          ? 'Partially returned · still in progress'
          : order.deliveryStatus === 'pending'
            ? 'Advance booking · awaiting delivery'
          : isFutureOrderStart(order)
            ? 'Upcoming · not started'
            : 'In progress · gear not fully returned';

  return (
    <article className="calendar-order-card rounded-xl border border-white/10 bg-black/10 p-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-white">
          {order.customerName}
          <span className="text-xs font-normal text-gray-500"> · {order.type === 'rental' ? 'Rental' : 'Event booking'}</span>
        </p>
        <p className="mt-1 text-xs text-gray-400">{order.items.map(item => `${item.gearName} ×${item.quantity}`).join(', ')}</p>
        <p className="mt-1 text-[10px] text-gray-500">
          {formatDate(order.startDate)}{order.startTime ? ` ${order.startTime}` : ''} – {formatDate(order.endDate)}{order.endTime ? ` ${order.endTime}` : ''} · {order.status.replace(/_/g, ' ')}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className={`admin-badge ${order.deliveryStatus === 'pending' ? 'bg-blue-400/10 text-blue-200' : order.status === 'settled' ? 'bg-green-400/10 text-green-200' : overdue ? 'bg-red-400/10 text-red-200' : order.status === 'partially_returned' ? 'bg-orange-400/10 text-orange-200' : 'bg-yellow-400/10 text-yellow-200'}`}>
            {fulfillment}
          </span>
          <span className={`admin-badge ${paymentDue ? 'bg-red-400/10 text-red-200' : balance > 0 ? 'bg-violet-400/10 text-violet-200' : 'bg-green-400/10 text-green-200'}`}>
            {balance > 0 ? `${paymentDue ? 'Payment due' : 'Balance outstanding'} · ₹${balance.toLocaleString('en-IN')}` : 'Payment complete'}
          </span>
        </div>
      </div>
      <div className="mt-2 flex shrink-0 flex-wrap gap-1.5 sm:mt-0 sm:justify-end">
        {booked && order.startDate === date && <span className="admin-badge bg-blue-400/10 text-blue-200">{order.type === 'rental' ? order.deliveryStatus === 'pending' ? 'Reserved delivery' : 'Delivery' : 'Event starts'}</span>}
        {dueBack && <span className="admin-badge bg-green-400/10 text-green-200">Due back</span>}
        {returnedItems.length > 0 && (
          <span className={`admin-badge ${partialReturnCount > 0 ? 'bg-amber-400/10 text-amber-200' : 'bg-emerald-400/10 text-emerald-200'}`}>
            {partialReturnCount > 0 ? 'Partial return' : 'Received'}: {returnedItems.join(', ')}
          </span>
        )}
        {partialCollections.map((payment, index) => (
          <span key={`partial-${payment.paidAt}-${index}`} className="admin-badge bg-cyan-400/10 text-cyan-200">
            Partial collection · ₹{payment.amount.toLocaleString('en-IN')}
          </span>
        ))}
        {payments.filter(payment => !partialCollections.includes(payment)).map((payment, index) => (
          <span key={`${payment.paidAt}-${index}`} className="admin-badge bg-emerald-400/10 text-emerald-200">
            Payment received · ₹{payment.amount.toLocaleString('en-IN')}
          </span>
        ))}
        <Link to="/admin/orders" className="admin-badge border border-white/10 text-gray-300 hover:border-gold/40 hover:text-gold">View orders</Link>
      </div>
    </article>
  );
};

export const AdminCalendar: React.FC<{ orders: Order[] }> = ({ orders }) => {
  const [viewMode, setViewMode] = useState<'week' | 'twoWeeks' | 'threeWeeks' | 'month'>('threeWeeks');
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => formatDateKey(new Date()));
  const [activeMetric, setActiveMetric] = useState<{ date: string; type: ActivityMetricType } | null>(null);
  useBodyScrollLock(Boolean(activeMetric));

  const calendarDays = useMemo(() => {
    let gridStart: Date;
    let dayCount: number;
    if (viewMode === 'month') {
      const firstOfMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
      gridStart = new Date(firstOfMonth);
      gridStart.setDate(1 - firstOfMonth.getDay());
      dayCount = 42;
    } else {
      gridStart = parseDateKey(selectedDate);
      gridStart.setDate(gridStart.getDate() - gridStart.getDay() - (viewMode === 'threeWeeks' ? 7 : 0));
      dayCount = viewMode === 'week' ? 7 : viewMode === 'twoWeeks' ? 14 : 21;
    }

    return Array.from({ length: dayCount }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      const key = formatDateKey(date);
      return {
        date,
        key,
        activities: getDayActivities(orders, key),
      };
    });
  }, [orders, selectedDate, viewMode, visibleMonth]);
  const selectedActivities = useMemo(() => getDayActivities(orders, selectedDate), [orders, selectedDate]);
  const metricActivities = useMemo(() => {
    if (!activeMetric) return [];
    return getDayActivities(orders, activeMetric.date).filter(activity => {
      if (activeMetric.type === 'delivery') {
        return activity.gearOut || (activity.order.type === 'event_booking' && activity.order.startDate === activeMetric.date);
      }
      if (activeMetric.type === 'return') return activity.dueBack || activity.returnedItems.length > 0;
      if (activeMetric.type === 'overdueReturn') return activity.overdueReturn;
      if (activeMetric.type === 'paymentDue') return activity.paymentDue;
      if (activeMetric.type === 'partialReturn') return activity.partialReturnCount > 0;
      if (activeMetric.type === 'partialCollection') return activity.partialCollections.length > 0;
      if (activeMetric.type === 'paymentReceived') return activity.payments.some(payment => !activity.partialCollections.includes(payment));
      return false;
    });
  }, [activeMetric, orders]);

  useEffect(() => {
    if (!activeMetric) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveMetric(null);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeMetric]);

  const movePeriod = (amount: number) => {
    if (viewMode === 'month') {
      const nextMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + amount, 1);
      setVisibleMonth(nextMonth);
      setSelectedDate(formatDateKey(nextMonth));
      return;
    }
    const nextDate = parseDateKey(selectedDate);
    const daysPerPeriod = viewMode === 'threeWeeks' ? 21 : viewMode === 'twoWeeks' ? 14 : 7;
    nextDate.setDate(nextDate.getDate() + amount * daysPerPeriod);
    setSelectedDate(formatDateKey(nextDate));
    setVisibleMonth(new Date(nextDate.getFullYear(), nextDate.getMonth(), 1));
  };
  const changeViewMode = (mode: 'week' | 'twoWeeks' | 'threeWeeks' | 'month') => {
    setViewMode(mode);
    if (mode === 'month') {
      const selected = parseDateKey(selectedDate);
      setVisibleMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
    }
  };
  const showToday = () => {
    const today = new Date();
    setVisibleMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(formatDateKey(today));
  };
  const periodTitle = viewMode === 'month'
    ? visibleMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : (() => {
      const rangeStart = parseDateKey(selectedDate);
      rangeStart.setDate(rangeStart.getDate() - rangeStart.getDay() - (viewMode === 'threeWeeks' ? 7 : 0));
      const rangeEnd = new Date(rangeStart);
      rangeEnd.setDate(rangeStart.getDate() + (viewMode === 'week' ? 6 : viewMode === 'twoWeeks' ? 13 : 20));
      return `${rangeStart.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${rangeEnd.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    })();

  return (
    <section className="admin-calendar mb-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-6" aria-label="Order and gear activity calendar">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">Bookings &amp; gear calendar</h2>
          <p className="mt-1 text-xs text-gray-500">Track bookings, returns, payments, and partial returns</p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <div role="group" aria-label="Calendar view" className="calendar-view-toggle grid w-full grid-cols-4 rounded-xl border border-white/10 bg-black/10 p-1 sm:inline-flex sm:w-auto">
            {([
              ['week', '1 week'],
              ['twoWeeks', '2 weeks'],
              ['threeWeeks', '3 weeks'],
              ['month', 'Month'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                onClick={() => changeViewMode(mode)}
                className={`rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition-colors sm:px-3 sm:text-xs ${viewMode === mode ? 'bg-cyan-400/15 text-cyan-200 shadow-sm' : 'text-gray-400 hover:text-white'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex w-full items-center gap-1.5 sm:w-auto sm:gap-2">
            <button type="button" onClick={showToday} className="shrink-0 rounded-lg border border-white/10 px-2.5 py-2 text-xs text-gray-300 hover:border-gold/40 hover:text-gold sm:px-3">
              Today
            </button>
            <button type="button" aria-label={`Previous ${viewMode === 'month' ? 'month' : viewMode === 'threeWeeks' ? '3 weeks' : viewMode === 'twoWeeks' ? '2 weeks' : 'week'}`} onClick={() => movePeriod(-1)} className="h-9 w-9 shrink-0 rounded-lg border border-white/10 text-gray-300 hover:border-gold/40 hover:text-gold">
              ‹
            </button>
            <h3 className="calendar-period-title min-w-0 flex-1 break-words text-center text-[10px] font-semibold leading-tight text-white sm:flex-none sm:min-w-40 sm:text-sm">{periodTitle}</h3>
            <button type="button" aria-label={`Next ${viewMode === 'month' ? 'month' : viewMode === 'threeWeeks' ? '3 weeks' : viewMode === 'twoWeeks' ? '2 weeks' : 'week'}`} onClick={() => movePeriod(1)} className="h-9 w-9 shrink-0 rounded-lg border border-white/10 text-gray-300 hover:border-gold/40 hover:text-gold">
              ›
            </button>
          </div>
        </div>
      </div>

      <div className="calendar-weekday-header mb-1 grid grid-cols-7 text-center text-[10px] font-medium uppercase tracking-wide text-gray-500 sm:text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <div key={day} className="py-2">{day}</div>)}
      </div>
      <div className="calendar-grid grid grid-cols-7 overflow-hidden rounded-xl">
        {calendarDays.map(({ date, key, activities }) => {
          const dueBackActivities = activities.filter(activity => activity.dueBack);
          const returnActivities = activities.filter(activity => activity.dueBack || activity.returnedItems.length > 0);
          const returnCount = returnActivities.length;
          const bookingCount = activities.filter(activity =>
            activity.gearOut || (activity.order.type === 'event_booking' && activity.order.startDate === key),
          ).length;
          const overdueReturnCount = activities.filter(activity => activity.overdueReturn).length;
          const paymentDueCount = activities.filter(activity => activity.paymentDue).length;
          const partialReturnCount = activities.reduce((count, activity) => count + activity.partialReturnCount, 0);
          const partialCollectionCount = activities.filter(activity => activity.partialCollections.length > 0).length;
          const paymentReceivedCount = activities.filter(activity =>
            activity.payments.some(payment => !activity.partialCollections.includes(payment)),
          ).length;
          const isCurrentMonth = viewMode !== 'month' || date.getMonth() === visibleMonth.getMonth();
          const isToday = key === formatDateKey(new Date());
          const hasUnreceivedDueOrder = key <= formatDateKey(new Date()) && dueBackActivities.some(activity =>
            activity.order.status === 'active' && !isFullyReturned(activity.order),
          );
          const hasPartialReturn = partialReturnCount > 0 || dueBackActivities.some(activity => activity.order.status === 'partially_returned');
          const hasSuccessfulReturn = returnActivities.length > 0 && returnActivities.every(activity =>
            isFullyReturned(activity.order) && getOrderBalance(activity.order) === 0,
          );
          const tone = hasUnreceivedDueOrder || overdueReturnCount > 0
            ? 'overdue'
            : hasPartialReturn
              ? 'partial'
              : paymentDueCount > 0
                ? 'payment'
                : partialCollectionCount > 0
                  ? 'collection'
                  : hasSuccessfulReturn
                    ? 'success'
                    : bookingCount > 0
                      ? 'booking'
                      : 'neutral';
          const allMetrics: Array<{ type: ActivityMetricType; count: number }> = [
            { type: 'delivery', count: bookingCount },
            { type: 'return', count: returnCount },
            { type: 'overdueReturn', count: overdueReturnCount },
            { type: 'paymentDue', count: paymentDueCount },
            { type: 'partialReturn', count: partialReturnCount },
            { type: 'partialCollection', count: partialCollectionCount },
            { type: 'paymentReceived', count: paymentReceivedCount },
          ];
          const metrics = allMetrics.filter(metric => metric.count > 0);
          const activityDescription = [
            bookingCount ? `${bookingCount} deliveries or event starts` : '',
            returnCount ? `${returnCount} returns or due back` : '',
            overdueReturnCount ? `${overdueReturnCount} overdue returns` : '',
            paymentDueCount ? `${paymentDueCount} payments pending` : '',
            partialReturnCount ? `${partialReturnCount} partial returns` : '',
            partialCollectionCount ? `${partialCollectionCount} partial collections` : '',
            paymentReceivedCount ? `${paymentReceivedCount} payments received` : '',
          ].filter(Boolean).join(', ');
          return (
            <div
              key={key}
              data-tone={tone}
              data-selected={key === selectedDate}
              className={`calendar-day-card min-h-[92px] p-1.5 transition-colors sm:min-h-[120px] sm:p-2 ${dayToneClasses[tone]} ${isCurrentMonth ? '' : 'opacity-45'} ${isToday ? 'is-today' : ''}`}
            >
              <button
                type="button"
                onClick={() => setSelectedDate(key)}
                aria-pressed={key === selectedDate}
                aria-label={`${date.toLocaleDateString('en-IN', { dateStyle: 'full' })}${activityDescription ? `: ${activityDescription}` : ': no activity'}`}
                className={`calendar-date-button flex w-full items-center justify-between rounded-md px-0.5 py-0.5 text-left text-xs ${isCurrentMonth ? 'text-white' : 'text-gray-500'}`}
              >
                <span className={`calendar-date-number grid h-7 w-7 place-items-center rounded-full font-medium ${isToday ? 'is-today' : key === selectedDate ? 'is-selected' : ''}`}>{date.getDate()}</span>
                {isToday && <span className="calendar-today-label pr-1 text-[8px] font-semibold uppercase tracking-wide">Today</span>}
              </button>
              {metrics.length > 0 && (
                <div className="calendar-metrics mt-1 grid grid-cols-2 gap-1 xl:grid-cols-1">
                  {metrics.map(({ type, count }) => {
                    const style = metricStyles[type];
                    return (
                      <button
                        key={type}
                        type="button"
                        data-metric={type}
                        onClick={() => setActiveMetric({ date: key, type })}
                        aria-label={`View ${count} ${style.label.toLowerCase()} on ${formatDate(key)}`}
                        aria-haspopup="dialog"
                        title={`${style.label}: ${count} · View order details`}
                        className={`calendar-metric flex min-h-6 min-w-0 items-center justify-center gap-1 rounded-md px-1 py-1 text-[9px] font-semibold leading-none transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-500 xl:justify-start xl:px-1.5 ${style.className}`}
                      >
                        <ActivityIcon type={type} />
                        <span>{count}</span>
                        <span className="hidden truncate xl:inline">{style.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-white/5 pt-4 text-[10px] text-gray-400 sm:text-xs" aria-label="Calendar legend">
        {(Object.keys(metricStyles) as ActivityMetricType[]).map(type => (
          <span key={type} className="inline-flex items-center gap-1">
            <span className={`inline-flex h-5 w-5 items-center justify-center rounded ${metricStyles[type].className}`}><ActivityIcon type={type} /></span>
            {metricStyles[type].label}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[10px] text-gray-400 sm:text-xs" aria-label="Day status color legend">
        <span className="inline-flex items-center gap-1.5"><span className="calendar-status-swatch bg-emerald-400" />Returned &amp; paid</span>
        <span className="inline-flex items-center gap-1.5"><span className="calendar-status-swatch bg-amber-400" />Partial return</span>
        <span className="inline-flex items-center gap-1.5"><span className="calendar-status-swatch bg-rose-500" />Return not received</span>
        <span className="inline-flex items-center gap-1.5"><span className="calendar-status-swatch bg-violet-500" />Payment pending</span>
        <span className="inline-flex items-center gap-1.5"><span className="calendar-status-swatch bg-blue-500" />Booking</span>
      </div>

      <div className="mt-5 border-t border-white/5 pt-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">{formatDate(selectedDate)} activity</h3>
          <span className="text-xs text-gray-500">{selectedActivities.length} order{selectedActivities.length === 1 ? '' : 's'}</span>
        </div>
        {selectedActivities.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-gray-500">No bookings or gear movements for this day.</p>
        ) : (
          <div className="space-y-2">
            {selectedActivities.map(activity => <OrderActivityCard key={activity.order.id} activity={activity} />)}
          </div>
        )}
      </div>

      {activeMetric && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/75 p-2 backdrop-blur-sm sm:items-center sm:p-5"
          onClick={() => setActiveMetric(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-activity-title"
            className="calendar-activity-dialog flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl"
            onClick={event => event.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-4 border-b border-white/10 p-4 sm:p-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${metricStyles[activeMetric.type].className}`}>
                  <ActivityIcon type={activeMetric.type} />
                </span>
                <div className="min-w-0">
                  <h3 id="calendar-activity-title" className="truncate text-base font-bold text-white">
                    {metricStyles[activeMetric.type].label}
                  </h3>
                  <p className="mt-0.5 text-xs text-gray-400">{formatDate(activeMetric.date)} · {metricActivities.length} order{metricActivities.length === 1 ? '' : 's'}</p>
                </div>
              </div>
              <ModalCloseButton label="Close calendar activity details" onClick={() => setActiveMetric(null)} />
            </header>
            <div className="overflow-y-auto p-3 sm:p-5">
              {metricActivities.length > 0 ? (
                <div className="space-y-3">
                  {metricActivities.map(activity => <OrderActivityCard key={activity.order.id} activity={activity} />)}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-gray-400">
                  No matching order details are available for this activity.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
};
