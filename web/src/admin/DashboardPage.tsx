import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  getGearInventoryBreakdown,
  getOrders,
  getActiveOrders,
  getPendingDeliveryOrders,
  markOrderDelivered,
  getOverdueOrders,
  getPendingPaymentOrders,
  getPartiallyReturnedOrders,
  getOutstandingOrderItems,
  getOrderBalance,
  getOrderPayments,
  getOrderPaymentDateKey,
  getOrderReturnDeadline,
  getCustomerProfiles,
  getQuoteRequests,
  closeQuoteRequest,
  isOnlineInquiry,
  getQuotations,
  addQuoteRequest,
  isFutureOrderStart,
  recordOrderPayment,
  Order,
  QuoteRequest,
  SavedQuotation,
} from '../store/dataStore';
import { QuotationModal } from './QuotationModal';
import { AdminPageHeading } from './AdminPageHeading';
import { AdminMetricCard, AdminMetricTone } from './AdminMetricCard';
import { AdminIcon } from './AdminIcon';
import { DailyTasksList, getDailyTasks } from './DailyTasks';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { AdminOrderCard } from './AdminOrderCard';
import { RecordPaymentModal } from './RecordPaymentModal';

interface DetailRow {
  title: string;
  description: string;
  value: string;
  returnOrderId?: string;
}

interface DashboardDetail {
  title: string;
  rows: DetailRow[];
  quoteRequests?: QuoteRequest[];
  quotations?: SavedQuotation[];
}

interface ActiveQuotation {
  request: QuoteRequest;
  quotation?: SavedQuotation;
}

export const DashboardPage: React.FC = () => {
  const [, setRefresh] = useState(0);
  const [detail, setDetail] = useState<DashboardDetail | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  useBodyScrollLock(Boolean(detail));
  const [activeQuotation, setActiveQuotation] = useState<ActiveQuotation | null>(null);
  const navigate = useNavigate();
  const reload = () => setRefresh(n => n + 1);
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === 'sdm_quote_requests') setRefresh(n => n + 1);
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [setRefresh]);

  const inventory = getGearInventoryBreakdown();
  const orders = getOrders();
  const activeOrders = getActiveOrders();
  const pendingDelivery = getPendingDeliveryOrders();
  const overdueOrders = getOverdueOrders();
  const pendingPayment = getPendingPaymentOrders();
  const partiallyReturned = getPartiallyReturnedOrders();
  const missingFollowUps = partiallyReturned.filter(order => (order.missingItems?.length || 0) > 0);
  const savedCustomers = getCustomerProfiles();
  const customersByPhone = new Map(savedCustomers.map(customer => [customer.phone, {
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    lastUpdated: customer.lastUpdated,
  }]));
  orders.forEach(order => {
    const existing = customersByPhone.get(order.customerPhone);
    customersByPhone.set(order.customerPhone, {
      name: existing?.name || order.customerName,
      phone: order.customerPhone,
      email: existing?.email || order.customerEmail,
      lastUpdated: existing?.lastUpdated || order.createdAt,
    });
  });
  const customers = Array.from(customersByPhone.values());
  const quoteRequests = getQuoteRequests();
  const savedQuotations = getQuotations();
  const openQuotes = quoteRequests.filter(request =>
    isOnlineInquiry(request) && !request.convertedOrderId && request.status !== 'closed',
  );
  const onlineEnquiries = openQuotes;
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const todayPayments = orders.flatMap(order =>
    getOrderPayments(order)
      .filter(payment => getOrderPaymentDateKey(payment.paidAt) === todayString)
      .map(payment => ({ order, payment })),
  );
  const todayCollection = todayPayments.reduce((sum, entry) => sum + entry.payment.amount, 0);
  const rentOutOrders = activeOrders.filter(order => order.type === 'rental' && !isFutureOrderStart(order));
  const deliveryToday = pendingDelivery.filter(order => order.startDate === todayString);
  const futureBookings = pendingDelivery.filter(order => order.startDate > todayString);
  const receiveToday = activeOrders.filter(order => order.type === 'rental' && order.endDate === todayString);
  const pendingAmount = [...activeOrders, ...pendingPayment].reduce((sum, order) => sum + getOrderBalance(order), 0);
  const availableUnits = inventory.reduce((sum, item) => sum + item.available, 0);
  const itemsOut = inventory.reduce((sum, item) => sum + item.out, 0);
  const blockedUnits = inventory.reduce((sum, item) => sum + item.blocked, 0);

  const missingUnits = inventory.reduce((sum, item) => sum + item.missing, 0);
  const showInventory = (title: string, key: 'available' | 'out' | 'blocked' | 'missing') => {
    const labels = { available: 'available', out: 'currently out', blocked: 'blocked for future orders', missing: 'missing / written off' };
    const rows = inventory
      .filter(item => item[key] > 0)
      .map(item => ({
        title: item.gear.name,
        description: `${item.gear.brand} · ${item.gear.category} · ${item.gear.totalStock} total units`,
        value: `${item[key]} unit${item[key] === 1 ? '' : 's'} ${labels[key]}`,
      }));
    setDetail({ title, rows });
  };

  const showOrders = (title: string, selectedOrders: typeof orders) => {
    setDetail({
      title,
      rows: selectedOrders.map(order => ({
        title: order.customerName,
        description: `${order.status === 'partially_returned' ? `Still out: ${getOutstandingOrderItems(order).map(item => `${item.gearName} ×${item.quantity}`).join(', ')} · ` : ''}${order.missingItems?.length ? `Missing: ${order.missingItems.map(item => `${item.gearName} ×${item.quantity}`).join(', ')} · ` : ''}${order.items.map(item => `${item.gearName} ×${item.quantity}`).join(', ')} · ${order.startDate}${order.startTime ? ` ${order.startTime}` : ''} – ${order.endDate}${order.endTime ? ` ${order.endTime}` : ''}${order.missingNote ? ` · Follow-up note: ${order.missingNote}` : order.partialReturns?.length ? ` · Note: ${order.partialReturns[order.partialReturns.length - 1].note}` : ''}`,
        value: `₹${order.totalAmount.toLocaleString('en-IN')}`,
        returnOrderId: order.deliveryStatus !== 'pending' && (order.status === 'active' || order.status === 'partially_returned') ? order.id : undefined,
      })),
    });
  };

  const showTodayCollections = () => setDetail({
    title: "Today's collections",
    rows: todayPayments
      .sort((first, second) => second.payment.paidAt.localeCompare(first.payment.paidAt))
      .map(({ order, payment }) => ({
        title: order.customerName,
        description: `Order ${order.id} · ${order.items.map(item => `${item.gearName} ×${item.quantity}`).join(', ')} · ${new Date(payment.paidAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`,
        value: `₹${payment.amount.toLocaleString('en-IN')}`,
      })),
  });

  const showAllGear = () => {
    setDetail({
      title: 'All gear items',
      rows: inventory.map(({ gear, available, out, blocked, missing }) => ({
        title: gear.name,
        description: `${gear.brand} · ${gear.category}`,
        value: `${available} available · ${out} out · ${blocked} blocked · ${missing} missing`,
      })),
    });
  };

  const showCustomers = () => setDetail({
    title: 'Customers',
    rows: customers.map(customer => ({
      title: customer.name,
      description: `${customer.phone}${customer.email ? ` · ${customer.email}` : ''}`,
      value: `Last updated ${new Date(customer.lastUpdated).toLocaleDateString('en-IN')}`,
    })),
  });

  const showQuotes = () => setDetail({
    title: 'Online enquiries & quotations',
    rows: openQuotes.map(request => ({
      title: request.customerName,
      description: request.requestType === 'rental'
        ? `${request.rentalItems?.map(item => `${item.gearName} ×${item.quantity}`).join(', ') || 'Gear rental'} · ${request.requestedDate}${request.requestedEndDate ? ` to ${request.requestedEndDate}` : ''}${request.message ? ` · ${request.message}` : ''}`
        : `${request.eventType} · ${request.requestedDate}${request.requestedStartTime ? ` ${request.requestedStartTime}` : ''} to ${request.requestedEndDate || request.requestedDate}${request.requestedEndTime ? ` ${request.requestedEndTime}` : ''}${request.squadDetails ? ` · Squad: ${request.squadDetails}` : ''}${request.equipmentDetails ? ` · Equipment: ${request.equipmentDetails}` : ''}${request.message ? ` · ${request.message}` : ''}`,
      value: `${request.status === 'approved' ? 'Approved · ' : 'Pending · '}${request.customerPhone}${request.customerEmail ? ` · ${request.customerEmail}` : ''}`,
    })),
    quoteRequests: openQuotes,
  });

  const showSavedQuotations = () => setDetail({
    title: 'Saved quotations',
    rows: [],
    quotations: savedQuotations,
  });

  const openSavedQuotation = (quotation: SavedQuotation) => {
    const request = quoteRequests.find(item => item.id === quotation.requestId) || {
      id: quotation.requestId,
      customerName: quotation.customerName,
      customerPhone: quotation.customerPhone,
      customerEmail: quotation.customerEmail,
      eventType: quotation.eventType,
      requestedDate: quotation.requestedDate,
      message: quotation.message,
      createdAt: quotation.createdAt,
    };
    setActiveQuotation({ request, quotation });
    setDetail(null);
  };

  const showStockOverview = () => setDetail({
    title: 'Asset stock overview',
    rows: inventory.map(({ gear, available, out, blocked, missing }) => ({
      title: gear.name,
      description: `${gear.brand} · ${gear.category} · ${gear.totalStock} total units`,
      value: `${available} available · ${out} out · ${blocked} reserved · ${missing} missing`,
    })),
  });

  const handleReceiveItem = (id: string) => navigate('/admin/orders', { state: { returnOrderId: id } });
  const handleMarkDelivered = (order: Order) => {
    if (!markOrderDelivered(order.id)) {
      window.alert('This booking cannot be marked as delivered before its scheduled start time.');
      return;
    }
    reload();
  };
  const handleRecordPayment = (amount: number): boolean => {
    if (!paymentOrder || !recordOrderPayment(paymentOrder.id, amount)) return false;
    setPaymentOrder(null);
    reload();
    return true;
  };
  const handleCloseInquiry = (id: string) => {
    if (!closeQuoteRequest(id)) {
      window.alert('This inquiry could not be closed. It may already be converted or no longer exist.');
      return;
    }
    setDetail(null);
    reload();
  };
  const createBlankQuotation = () => {
    const now = new Date();
    const requestedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const quotation = addQuoteRequest({
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      eventType: 'New quotation',
      requestedDate,
      message: '',
    });
    setActiveQuotation({ request: quotation });
  };

  const stats: Array<{ label: string; value: string | number; icon: string; tone: string; onClick: () => void; detail?: string }> = [
    { label: "Today's collection", value: `₹${todayCollection.toLocaleString('en-IN')}`, icon: '₹', tone: 'green', onClick: showTodayCollections, detail: `${todayPayments.length} payment${todayPayments.length === 1 ? '' : 's'} received` },
    { label: 'Rent Out', value: itemsOut, icon: '↗', tone: 'orange', onClick: () => showOrders('Equipment currently rented out', rentOutOrders) },
    { label: 'Delivery Today', value: deliveryToday.length, icon: '⇢', tone: 'blue', onClick: () => showOrders('Deliveries scheduled today', deliveryToday) },
    { label: 'Receive Today', value: receiveToday.length, icon: '↓', tone: 'green', onClick: () => showOrders('Equipment due back today', receiveToday) },
    { label: 'Asset Stock Overview', value: inventory.length, icon: '◈', tone: 'purple', onClick: showStockOverview },
    { label: 'Available Inventory', value: availableUnits, icon: '✓', tone: 'green', onClick: () => showInventory('Available inventory', 'available') },
    { label: 'Blocked for Future Orders', value: blockedUnits, icon: '◷', tone: 'blue', onClick: () => showInventory('Inventory blocked for future orders', 'blocked') },
    { label: 'Active Orders', value: activeOrders.length, icon: '⚡', tone: 'teal', onClick: () => showOrders('Active orders', activeOrders) },
    { label: 'Overdue Returns', value: overdueOrders.length, icon: '!', tone: 'red', onClick: () => showOrders('Overdue returns', overdueOrders) },
    { label: 'Pending Payments', value: pendingPayment.length, icon: '₹', tone: 'amber', onClick: () => showOrders('Pending payments', pendingPayment) },
    { label: 'Partially Returned', value: partiallyReturned.length, icon: '↩', tone: 'orange', onClick: () => showOrders('Partially returned orders', partiallyReturned) },
    { label: 'Missing Gear Follow-ups', value: missingFollowUps.length, icon: '!', tone: 'red', onClick: () => showOrders('Open missing gear follow-ups', missingFollowUps) },
    { label: 'Missing / Written Off Stock', value: missingUnits, icon: '×', tone: 'red', onClick: () => showInventory('Missing or written-off gear', 'missing') },
    { label: 'Customers', value: customers.length, icon: '◎', tone: 'cyan', onClick: showCustomers },
    { label: 'Online Enquiries', value: onlineEnquiries.length, icon: '✉', tone: 'amber', onClick: showQuotes },
    { label: 'Saved Quotations', value: savedQuotations.length, icon: '▤', tone: 'blue', onClick: showSavedQuotations },
    { label: 'Total Gear Items', value: inventory.length, icon: '◉', tone: 'purple', onClick: showAllGear },
  ];
  const priorityStats = stats.filter(stat => ["Today's collection", 'Rent Out', 'Delivery Today', 'Receive Today', 'Overdue Returns', 'Pending Payments', 'Online Enquiries'].includes(stat.label));
  const businessStats = stats.filter(stat => !priorityStats.includes(stat));
  const metricTone = (tone: string): AdminMetricTone => {
    if (tone === 'green' || tone === 'teal') return 'success';
    if (tone === 'red') return 'danger';
    if (tone === 'orange' || tone === 'amber') return 'warning';
    if (tone === 'purple') return 'primary';
    return 'info';
  };
  const dailyTasks = getDailyTasks(orders, {
    onReceive: handleReceiveItem,
    onCollect: setPaymentOrder,
    onMarkDelivered: handleMarkDelivered,
  });
  const renderStats = (items: typeof stats) => (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {items.map(stat => (
        <AdminMetricCard
          key={stat.label}
          label={stat.label}
          value={stat.value}
          detail={stat.detail}
          icon={stat.icon}
          tone={metricTone(stat.tone)}
          onClick={stat.onClick}
          actionLabel="Details"
        />
      ))}
    </div>
  );
  const generalActiveOrders = activeOrders.filter(order =>
    !overdueOrders.some(overdue => overdue.id === order.id)
    && !missingFollowUps.some(missing => missing.id === order.id),
  );

  return (
    <div className="dashboard-page">
      <AdminPageHeading
        title="Dashboard"
        action={(
          <>
            <button
              onClick={createBlankQuotation}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-300/[0.08] px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:border-cyan-200/40 hover:bg-cyan-300/[0.14]"
            >
              <AdminIcon name="plus" className="h-4 w-4" /> Quotation
            </button>
            <Link to="/admin/orders" className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-gray-200 transition hover:border-white/20 hover:bg-white/[0.08]">
              <AdminIcon name="orders" className="h-4 w-4" /> Orders
            </Link>
            <Link to="/admin/calendar" className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-300/20 bg-blue-300/[0.06] px-3 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-300/[0.12] dark:text-blue-200">
              <AdminIcon name="calendar" className="h-4 w-4" /> Calendar
            </Link>
          </>
        )}
      />

      <section className="mb-8">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white sm:text-base">Today's tasks</h2>
            <p className="mt-1 text-[10px] text-gray-500 sm:text-xs">Deliveries, returns, overdue items, and payments that need action</p>
          </div>
          <Link to="/admin/daily-tasks" className="admin-badge border border-amber-300/15 bg-amber-300/[0.06] text-amber-800 transition hover:bg-amber-300/[0.14] dark:text-amber-200">
            View all {dailyTasks.length ? `· ${dailyTasks.length}` : ''}
          </Link>
        </div>
        <DailyTasksList tasks={dailyTasks} />
      </section>

      <section className="mb-8">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white sm:text-base">Today at a glance</h2>
            <p className="mt-1 text-[10px] text-gray-500 sm:text-xs">Tap a card to open its details</p>
          </div>
          <span className="admin-badge border border-cyan-300/15 bg-cyan-300/[0.06] text-cyan-200">Live overview</span>
        </div>
        {renderStats(priorityStats)}
      </section>
      <section className="mb-8">
        <div className="mb-3">
          <h2 className="text-sm font-bold text-white sm:text-base">Business snapshot</h2>
          <p className="mt-1 text-[10px] text-gray-500 sm:text-xs">Inventory, customers, and requests in one view</p>
        </div>
        {renderStats(businessStats)}
      </section>

      {futureBookings.length > 0 && (
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white sm:text-base">Advance bookings</h2>
              <p className="mt-1 text-[10px] text-gray-500 sm:text-xs">Reserved orders waiting for their scheduled delivery date</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/orders', { state: { orderFilter: 'upcoming' } })}
              className="rounded-lg border border-blue-300/20 bg-blue-300/[0.06] px-3 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-300/[0.12] dark:text-blue-200"
            >
              View all
            </button>
          </div>
          <div className="admin-order-list">
            {futureBookings
              .slice()
              .sort((first, second) => `${first.startDate} ${first.startTime || ''}`.localeCompare(`${second.startDate} ${second.startTime || ''}`))
              .map(order => (
                <AdminOrderCard key={order.id} order={order} emphasis="upcoming">
                  <p className="text-xs text-blue-800 dark:text-blue-200">
                    Delivery scheduled for {order.startDate}{order.startTime ? ` at ${order.startTime}` : ''}
                  </p>
                </AdminOrderCard>
              ))}
          </div>
        </section>
      )}

      <div className="mb-8">
        <Link to="/admin/inventory" className="inline-flex items-center gap-2 rounded-xl border border-gold/20 bg-gold/5 px-4 py-3 text-sm font-medium text-gold hover:bg-gold/10">
          <AdminIcon name="inventory" className="h-4 w-4" /> Open inventory management
        </Link>
      </div>

      {pendingAmount > 0 && (
        <div className="mb-8 rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-4">
          <p className="text-sm font-medium text-yellow-400">Outstanding order balance: ₹{pendingAmount.toLocaleString('en-IN')}</p>
        </div>
      )}

      {onlineEnquiries.length > 0 && (
        <section className="mb-8 rounded-2xl border border-gold/20 bg-gold/5 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-gold">✉ New online enquiries</h2>
              <p className="mt-1 text-xs text-gray-400">
                {onlineEnquiries.length} open request(s) waiting for review or order conversion
              </p>
            </div>
            <button onClick={showQuotes} className="rounded-lg border border-gold/20 px-4 py-2 text-xs font-bold text-gold hover:bg-gold/10">
              Review enquiries
            </button>
          </div>
        </section>
      )}

      {overdueOrders.length > 0 && (
        <div className="mb-8">
          <h2 className="text-lg font-semibold text-red-400 mb-4">⚠️ Overdue — Item Not Returned</h2>
          <div className="admin-order-list">
            {overdueOrders.map(order => (
              <AdminOrderCard
                key={order.id}
                order={order}
                emphasis="overdue"
                actions={<button onClick={() => handleReceiveItem(order.id)} className="rounded-lg bg-green-500/10 px-3 py-2 text-xs font-bold text-green-300 hover:bg-green-500/20">✓ Record return</button>}
              >
                <p className="text-xs font-medium text-rose-200">
                    Due: {order.endDate}{order.endTime ? ` ${order.endTime}` : ''} · {(() => {
                      const overdueMinutes = Math.max(1, Math.floor((Date.now() - getOrderReturnDeadline(order).getTime()) / 60000));
                      const overdueDays = Math.floor(overdueMinutes / 1440);
                      const overdueHours = Math.floor((overdueMinutes % 1440) / 60);
                      const remainingMinutes = overdueMinutes % 60;
                      return [
                        overdueDays ? `${overdueDays} day${overdueDays === 1 ? '' : 's'}` : '',
                        overdueHours ? `${overdueHours} hour${overdueHours === 1 ? '' : 's'}` : '',
                        remainingMinutes ? `${remainingMinutes} min` : '',
                      ].filter(Boolean).join(' ') + ' overdue';
                    })()}
                </p>
              </AdminOrderCard>
            ))}
          </div>
        </div>
      )}

      {missingFollowUps.length > 0 && (
        <section className="mb-8 rounded-2xl border border-red-500/20 bg-red-500/5 p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-red-400">🔔 Missing gear — order remains open</h2>
            <p className="mt-1 text-xs text-gray-500">These orders stay active until every item is received. This reminder remains here for staff follow-up.</p>
          </div>
          <div className="admin-order-list">
            {missingFollowUps.map(order => (
              <AdminOrderCard
                key={order.id}
                order={order}
                emphasis="missing"
                actions={<button onClick={() => handleReceiveItem(order.id)} className="rounded-lg bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20">Record follow-up</button>}
              >
                {order.missingNote && <p className="text-[10px] text-gray-500">Follow-up: {order.missingNote}</p>}
              </AdminOrderCard>
            ))}
          </div>
        </section>
      )}

      {pendingPayment.length > 0 && (
        <div className="mb-8">
          <h2 className="text-lg font-semibold text-yellow-400 mb-4">💳 Pending Payments — Items Returned</h2>
          <div className="admin-order-list">
            {pendingPayment.map(order => (
              <AdminOrderCard
                key={order.id}
                order={order}
                emphasis="payment"
                paymentAction={<button type="button" onClick={() => setPaymentOrder(order)} className="rounded-lg bg-gold/10 px-3 py-2 text-xs font-bold text-gold hover:bg-gold/20">₹ Record payment</button>}
              >
                <p className="text-xs text-violet-200">Payment pending · {order.days} hire day{order.days === 1 ? '' : 's'}</p>
              </AdminOrderCard>
            ))}
          </div>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold text-white mb-4">🔥 Active Orders — Items Out</h2>
        {generalActiveOrders.length === 0 ? (
          <p className="text-gray-500 text-sm py-6">{activeOrders.length === 0 ? 'No active orders. All items are back.' : 'No other active orders to show.'}</p>
        ) : (
          <div className="admin-order-list">
            {generalActiveOrders.map(order => (
              <AdminOrderCard
                key={order.id}
                order={order}
                emphasis={order.status === 'partially_returned' ? 'partial' : 'active'}
                actions={<button onClick={() => handleReceiveItem(order.id)} className="rounded-lg bg-green-500/10 px-3 py-2 text-xs font-bold text-green-300 hover:bg-green-500/20">✓ Record return</button>}
              />
            ))}
          </div>
        )}
      </div>

      {detail && (
        <div className="mobile-dialog-backdrop fixed inset-0 z-50 grid place-items-center overflow-hidden overscroll-none bg-obsidian/85 p-3 backdrop-blur-sm sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) setDetail(null); }}>
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-detail-title"
            className="mobile-dialog-panel max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-dark-surface p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="dashboard-detail-title" className="modal-title text-lg font-bold">{detail.title}</h2>
              <ModalCloseButton label="Close details" onClick={() => setDetail(null)} />
            </div>
            {detail.rows.length === 0 && !detail.quoteRequests?.length && !detail.quotations?.length ? (
              <p className="py-8 text-center text-sm text-gray-500">Nothing to show here yet.</p>
            ) : detail.rows.length > 0 ? (
              <div className="space-y-2">
                {detail.rows.map((row, index) => (
                  <div key={`${row.title}-${index}`} className="flex flex-col gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">{row.title}</p>
                      <p className="mt-1 text-xs text-gray-500">{row.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <p className="text-xs font-semibold text-gold sm:text-right">{row.value}</p>
                      {row.returnOrderId && (
                        <button
                          onClick={() => handleReceiveItem(row.returnOrderId!)}
                          className="rounded-lg bg-orange-500/10 px-3 py-1.5 text-[10px] font-bold text-orange-200 hover:bg-orange-500/20"
                        >Record return</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
            {detail.quoteRequests?.map(request => (
              <div key={request.id} className="mt-4 flex flex-col gap-3 rounded-xl border border-gold/20 bg-gold/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-xs text-gray-300">
                  <p><span className="font-semibold text-white">{request.customerName}</span> · {request.requestType === 'rental' ? 'Online gear enquiry' : 'Event enquiry'} · {request.status === 'approved' ? 'Approved' : request.status === 'closed' ? 'Closed' : 'Awaiting review'}</p>
                  {request.requestType === 'rental' && (
                    <>
                      <p className="mt-1 text-gray-400">{request.rentalItems?.map(item => `${item.gearName} ×${item.quantity}`).join(', ')}</p>
                      <p className="mt-1 text-gray-500">{request.requestedDate}{request.requestedEndDate ? ` – ${request.requestedEndDate}` : ''}{typeof request.estimatedTotal === 'number' ? ` · Estimate ₹${request.estimatedTotal.toLocaleString('en-IN')}` : ''}</p>
                    </>
                  )}
                  {request.requestType !== 'rental' && (
                    <>
                      <p className="mt-1 text-gray-400">{request.eventType} · {request.requestedDate}{request.requestedStartTime ? ` ${request.requestedStartTime}` : ''} – {request.requestedEndDate || request.requestedDate}{request.requestedEndTime ? ` ${request.requestedEndTime}` : ''}</p>
                      {request.squadDetails && <p className="mt-1 text-gray-500">Squad: {request.squadDetails}</p>}
                      {request.equipmentDetails && <p className="mt-1 text-gray-500">Equipment: {request.equipmentDetails}</p>}
                      {request.message && <p className="mt-1 text-gray-500">Additional details: {request.message}</p>}
                    </>
                  )}
                  <p className="mt-1 text-gray-500">{request.customerPhone}{request.customerEmail ? ` · ${request.customerEmail}` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => { setActiveQuotation({ request }); setDetail(null); }}
                    className="rounded-lg border border-blue-300/30 bg-blue-500/10 px-4 py-2 text-xs font-bold text-blue-200 hover:bg-blue-500/20"
                  >
                    Create quotation
                  </button>
                  <button
                    onClick={() => navigate('/admin/orders', { state: { quoteRequest: request } })}
                    className="rounded-lg bg-gold px-4 py-2 text-xs font-bold text-obsidian hover:bg-gold-light"
                  >
                    {request.requestType === 'rental' ? 'Review & convert' : 'Convert to order'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCloseInquiry(request.id)}
                    className="rounded-lg border border-red-400/20 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-200 hover:bg-red-500/20"
                  >
                    Close inquiry
                  </button>
                </div>
              </div>
            ))}
            {detail.quotations?.map(quotation => (
              <div key={quotation.id} className="mt-4 flex flex-col gap-3 rounded-xl border border-blue-300/20 bg-blue-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-gray-300">
                  <span className="font-semibold text-white">{quotation.customerName || 'Unnamed customer'}</span>
                  {' · '}SDM-Q-{quotation.id.toUpperCase()} · {quotation.eventType}
                  {' · '}₹{(quotation.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) - quotation.discount).toLocaleString('en-IN')}
                  {' · '}Updated {new Date(quotation.updatedAt).toLocaleDateString('en-IN')}
                </p>
                <button
                  onClick={() => openSavedQuotation(quotation)}
                  className="rounded-lg border border-blue-300/30 bg-blue-500/10 px-4 py-2 text-xs font-bold text-blue-200 hover:bg-blue-500/20"
                >
                  View / Edit quotation
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
      {activeQuotation && (
        <QuotationModal
          key={activeQuotation.quotation?.id || activeQuotation.request.id}
          request={activeQuotation.request}
          quotation={activeQuotation.quotation}
          onSaved={reload}
          onClose={() => setActiveQuotation(null)}
        />
      )}
      {paymentOrder && <RecordPaymentModal order={paymentOrder} onClose={() => setPaymentOrder(null)} onSave={handleRecordPayment} />}
    </div>
  );
};
