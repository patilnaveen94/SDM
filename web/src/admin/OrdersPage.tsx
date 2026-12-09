import React, { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  getOrders, getGearInventory, getOutstandingOrderItems, getPendingDeliveryOrders, markOrderDelivered, isFutureOrderStart, createOrder, updateOrder, deleteOrder, isOrderEditable, markItemsPartiallyReturned, recordOrderPayment,
  Order, OrderItem, GearItem, QuoteRequest, CustomerDocument, CustomerDocumentType, calculateDays, calculateEndDateTime, calculateOrderDays, calculateLateReturnCharge, getOrderReturnDeadline, isOrderReturnOverdue, calculateOrderTotal, getOrderAmountPaid, getOrderBalance, getOrderPayments, getOrderPaymentDateKey, markQuoteRequestConverted,
  searchCustomersByName, saveCustomerProfile, CustomerProfile,
} from '../store/dataStore';
import { InvoiceModal } from './InvoiceModal';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { AdminIcon } from './AdminIcon';
import { AdminMetricCard } from './AdminMetricCard';
import { AdminPageHeading } from './AdminPageHeading';
import { AdminOrderCard } from './AdminOrderCard';
import { RecordPaymentModal } from './RecordPaymentModal';

const DEFAULT_RENTAL_TIME = '10:00';

const customerDocumentLabels: Record<CustomerDocumentType, string> = {
  aadhaar: 'Aadhaar',
  pan: 'PAN',
  driving_license: 'Driving licence',
  passport: 'Passport',
  voter_id: 'Voter ID',
  corporate_id: 'Corporate ID',
  employee_id: 'Employee ID',
  gstin: 'GSTIN',
  other: 'Other',
};

function getProfileDocuments(profile: CustomerProfile): CustomerDocument[] {
  const documents = [...(profile.documents || [])];
  if (profile.aadhaar && !documents.some(document => document.type === 'aadhaar')) {
    documents.push({ type: 'aadhaar', number: profile.aadhaar });
  }
  if (profile.pan && !documents.some(document => document.type === 'pan')) {
    documents.push({ type: 'pan', number: profile.pan });
  }
  return documents;
}

function getOrderDocuments(order: Order): CustomerDocument[] {
  const documents = [...(order.customerDocuments || [])];
  if (order.customerAadhaar && !documents.some(document => document.type === 'aadhaar')) {
    documents.push({ type: 'aadhaar', number: order.customerAadhaar });
  }
  if (order.customerPan && !documents.some(document => document.type === 'pan')) {
    documents.push({ type: 'pan', number: order.customerPan });
  }
  return documents;
}

function formatLateDuration(lateHours: number): string {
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

export const OrdersPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [, setRefresh] = useState(0);
  const reload = () => setRefresh(n => n + 1);
  const [filter, setFilter] = useState<string>(() => (location.state as { orderFilter?: string } | null)?.orderFilter || 'all');
  const [showCreate, setShowCreate] = useState(false);
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);

  const orders = getOrders();
  const gear = getGearInventory();
  const advanceBookings = getPendingDeliveryOrders();
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const overdueOrders = orders.filter(order =>
    order.type === 'rental'
    && order.deliveryStatus !== 'pending'
    && (order.status === 'active' || order.status === 'partially_returned' || order.status === 'overdue')
    && (order.status === 'overdue' || isOrderReturnOverdue(order)),
  );
  const dueTodayOrders = orders.filter(order =>
    order.type === 'rental'
    && order.endDate === todayString
    && order.deliveryStatus !== 'pending'
    && (order.status === 'active' || order.status === 'partially_returned' || order.status === 'overdue'),
  );
  const startingTodayOrders = advanceBookings.filter(order => order.startDate === todayString);
  const paymentOrders = orders.filter(order => order.status === 'returned_pending_payment');
  const attentionOrders = orders.filter(order =>
    overdueOrders.some(overdue => overdue.id === order.id)
    || startingTodayOrders.some(delivery => delivery.id === order.id)
    || order.status === 'partially_returned'
    || order.status === 'returned_pending_payment'
    || Boolean(order.missingItems?.length),
  );
  const todayPayments = orders.flatMap(order =>
    getOrderPayments(order).filter(payment => getOrderPaymentDateKey(payment.paidAt) === todayString),
  );
  const todayCollection = todayPayments.reduce((sum, payment) => sum + payment.amount, 0);
  const filterOptions = [
    { id: 'attention', label: 'Needs attention', count: attentionOrders.length },
    { id: 'all', label: 'All orders', count: orders.length },
    { id: 'upcoming', label: 'Advance bookings', count: advanceBookings.length },
    { id: 'overdue', label: 'Overdue', count: overdueOrders.length },
    { id: 'due_today', label: 'Returns today', count: dueTodayOrders.length },
    { id: 'starting_today', label: 'Deliveries today', count: startingTodayOrders.length },
    { id: 'payments', label: 'Payment due', count: paymentOrders.length },
    { id: 'active', label: 'Gear out', count: orders.filter(order => order.deliveryStatus !== 'pending' && (order.status === 'active' || order.status === 'overdue')).length },
    { id: 'partially_returned', label: 'Partially returned', count: orders.filter(order => order.status === 'partially_returned').length },
    { id: 'settled', label: 'Completed', count: orders.filter(order => order.status === 'settled').length },
  ];
  const filtered = filter === 'all'
    ? orders
    : filter === 'attention'
      ? attentionOrders
      : filter === 'upcoming'
        ? advanceBookings
        : filter === 'overdue'
          ? overdueOrders
          : filter === 'due_today'
            ? dueTodayOrders
            : filter === 'starting_today'
              ? startingTodayOrders
              : filter === 'payments'
                ? paymentOrders
                : filter === 'active'
                  ? orders.filter(order => order.deliveryStatus !== 'pending' && (order.status === 'active' || order.status === 'overdue'))
                  : orders.filter(order => order.status === filter);

  // ─── Form State ───────────────────────────────────────────────────────────
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [additionalPhoneNumbers, setAdditionalPhoneNumbers] = useState<string[]>([]);
  const [additionalEmailAddresses, setAdditionalEmailAddresses] = useState<string[]>([]);
  const [customerDocuments, setCustomerDocuments] = useState<CustomerDocument[]>([]);
  const [orderType, setOrderType] = useState<'rental' | 'event_booking'>('rental');
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState(DEFAULT_RENTAL_TIME);
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState(DEFAULT_RENTAL_TIME);
  const [gearSearch, setGearSearch] = useState('');
  const [quoteRequestId, setQuoteRequestId] = useState<string | null>(null);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [selectedItems, setSelectedItems] = useState<OrderItem[]>([]);
  const [eventType, setEventType] = useState('');
  const [squadDetails, setSquadDetails] = useState('');
  const [equipmentDetails, setEquipmentDetails] = useState('');
  const [notes, setNotes] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [amountPaid, setAmountPaid] = useState(0);
  const [orderFormError, setOrderFormError] = useState('');
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [returnOrder, setReturnOrder] = useState<Order | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [returnNote, setReturnNote] = useState('');
  const [returnError, setReturnError] = useState('');
  const [pendingLateReturn, setPendingLateReturn] = useState<{
    returnedItems: Array<{ gearId: string; quantity: number }>;
    note: string;
    recordMissingItems: boolean;
    lateHours: number;
    lateCharge: number;
  } | null>(null);

  // ─── Customer Autocomplete State ──────────────────────────────────────────
  const [nameSuggestions, setNameSuggestions] = useState<CustomerProfile[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const suggestionRef = useRef<HTMLDivElement>(null);

  // ─── Save Customer Prompt ─────────────────────────────────────────────────
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);
  useBodyScrollLock(showCreate || showSavePrompt || Boolean(invoiceOrder) || Boolean(returnOrder));

  const days = orderType === 'rental'
    ? startDate && endDate && startTime && endTime
      ? calculateOrderDays({ startDate, endDate, startTime, endTime, rentalHoursPerPeriod: 24 })
      : 0
    : startDate && endDate ? calculateDays(startDate, endDate) : 0;
  const orderEndDate = endDate;
  const calculatedTotal = calculateOrderTotal(selectedItems, days);
  const appliedDiscount = Math.min(Math.max(0, discountAmount), calculatedTotal);
  const orderTotal = calculatedTotal - appliedDiscount;
  const initialPayment = Math.min(Math.max(0, amountPaid), orderTotal);
  const balanceDue = orderTotal - initialPayment;
  const editingOrder = editingOrderId ? orders.find(order => order.id === editingOrderId) : undefined;

  const getFormAvailable = (item: GearItem): number => {
    const quantityInEditedOrder = editingOrder?.type === 'rental'
      ? editingOrder.items.filter(orderItem => orderItem.gearId === item.id).reduce((sum, orderItem) => sum + orderItem.quantity, 0)
      : 0;
    return Math.max(0, item.totalStock - item.currentlyRented + quantityInEditedOrder);
  };

  useEffect(() => {
    const state = location.state as { quoteRequest?: QuoteRequest } | null;
    const quote = state?.quoteRequest;
    if (!quote) return;
    setCustomerName(quote.customerName);
    setCustomerPhone(quote.customerPhone);
    setCustomerEmail(quote.customerEmail);
    setAdditionalPhoneNumbers([]);
    setAdditionalEmailAddresses([]);
    setCustomerDocuments([]);
    const isRentalEnquiry = quote.requestType === 'rental';
    setOrderType(isRentalEnquiry ? 'rental' : 'event_booking');
    setSelectedItems(isRentalEnquiry ? quote.rentalItems || [] : []);
    setStartTime(quote.requestedStartTime || (isRentalEnquiry ? DEFAULT_RENTAL_TIME : ''));
    setEndTime(quote.requestedEndTime || (isRentalEnquiry ? DEFAULT_RENTAL_TIME : ''));
    setEventType(quote.eventType);
    setSquadDetails(quote.squadDetails || '');
    setEquipmentDetails(quote.equipmentDetails || '');
    setNotes(quote.message);
    setStartDate(quote.requestedDate);
    setEndDate(isRentalEnquiry
      ? quote.requestedEndDate && quote.requestedEndDate > quote.requestedDate
        ? quote.requestedEndDate
        : calculateEndDateTime(quote.requestedDate, DEFAULT_RENTAL_TIME, 24).endDate
      : quote.requestedEndDate || quote.requestedDate);
    setGearSearch('');
    setQuoteRequestId(quote.id);
    setShowCreate(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  // Handle name input change — search for suggestions
  const handleNameChange = (val: string) => {
    setCustomerName(val);
    if (val.length >= 2) {
      const results = searchCustomersByName(val);
      setNameSuggestions(results);
      setShowSuggestions(results.length > 0);
    } else {
      setShowSuggestions(false);
    }
  };

  // Fill form from saved customer profile
  const fillFromProfile = (profile: CustomerProfile) => {
    setCustomerName(profile.name);
    setCustomerPhone(profile.phone);
    setCustomerEmail(profile.email);
    setAdditionalPhoneNumbers(profile.additionalPhoneNumbers || []);
    setAdditionalEmailAddresses(profile.additionalEmailAddresses || []);
    setCustomerDocuments(getProfileDocuments(profile));
    setShowSuggestions(false);
  };

  const addCustomerDocument = () => {
    setCustomerDocuments(current => [...current, { type: 'aadhaar', number: '' }]);
  };

  const updateCustomerDocument = (index: number, updates: Partial<CustomerDocument>) => {
    setCustomerDocuments(current => current.map((document, documentIndex) =>
      documentIndex === index ? { ...document, ...updates } : document,
    ));
  };

  // Close suggestions when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        nameInputRef.current && !nameInputRef.current.contains(e.target as Node) &&
        suggestionRef.current && !suggestionRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const addItemToOrder = (gearId: string) => {
    const item = gear.find(g => g.id === gearId);
    if (!item || item.category === 'accessory') return;
    if (selectedItems.find(i => i.gearId === gearId)) return;
    const availQty = getFormAvailable(item);
    if (availQty <= 0) return;
    setSelectedItems([...selectedItems, { gearId: item.id, gearName: item.name, quantity: 1, dailyRate: item.dailyRate }]);
  };

  const addBundleAccessory = (cameraId: string, accessoryId: string) => {
    const accessory = gear.find(item => item.id === accessoryId && item.category === 'accessory');
    if (!accessory) return;
    const alreadySelected = selectedItems.some(item => item.gearId === accessoryId);
    if (!alreadySelected && getFormAvailable(accessory) <= 0) return;
    if (alreadySelected) {
      setSelectedItems(current => current.map(item => item.gearId === accessoryId
        ? { ...item, dailyRate: 0, includedAddon: true, bundleWithGearId: cameraId }
        : item));
      return;
    }
    setSelectedItems(current => [...current, {
      gearId: accessory.id,
      gearName: accessory.name,
      quantity: 1,
      dailyRate: 0,
      includedAddon: true,
      bundleWithGearId: cameraId,
    }]);
  };

  const changeItemQty = (gearId: string, change: number) => {
    const item = gear.find(g => g.id === gearId);
    if (!item) return;
    const maxQty = getFormAvailable(item);
    setSelectedItems(current => current.map(selected => selected.gearId === gearId
      ? { ...selected, quantity: Math.min(Math.max(1, selected.quantity + change), Math.max(1, maxQty)) }
      : selected));
  };

  const removeItemFromOrder = (gearId: string) => {
    setSelectedItems(selectedItems.filter(i => i.gearId !== gearId && i.bundleWithGearId !== gearId));
  };

  const resetForm = () => {
    setCustomerName(''); setCustomerPhone(''); setCustomerEmail('');
    setAdditionalPhoneNumbers([]); setAdditionalEmailAddresses([]); setCustomerDocuments([]);
    setStartDate(''); setStartTime(DEFAULT_RENTAL_TIME); setEndDate(''); setEndTime(DEFAULT_RENTAL_TIME); setGearSearch('');
    setSelectedItems([]); setEventType(''); setSquadDetails(''); setEquipmentDetails(''); setNotes(''); setDiscountAmount(0); setAmountPaid(0);
    setQuoteRequestId(null); setEditingOrderId(null); setOrderFormError('');
  };

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    if (orderType !== 'rental' || !value || (endDate && endDate > value)) return;
    const defaultReturn = calculateEndDateTime(value, startTime, 24);
    setEndDate(defaultReturn.endDate);
    setEndTime(defaultReturn.endTime);
  };

  const handleStartTimeChange = (value: string) => {
    const previousDefaultReturn = startDate ? calculateEndDateTime(startDate, startTime, 24) : null;
    const returnMatchesDefault = previousDefaultReturn
      && endDate === previousDefaultReturn.endDate
      && endTime === previousDefaultReturn.endTime;
    setStartTime(value);
    if (orderType === 'rental' && returnMatchesDefault && startDate) {
      const nextDefaultReturn = calculateEndDateTime(startDate, value, 24);
      setEndDate(nextDefaultReturn.endDate);
      setEndTime(nextDefaultReturn.endTime);
    }
  };

  const closeCreate = () => {
    setShowCreate(false);
    resetForm();
  };

  const openEditOrder = (order: Order) => {
    if (!isOrderEditable(order)) return;
    setCustomerName(order.customerName);
    setCustomerPhone(order.customerPhone);
    setCustomerEmail(order.customerEmail);
    setAdditionalPhoneNumbers(order.additionalPhoneNumbers || []);
    setAdditionalEmailAddresses(order.additionalEmailAddresses || []);
    setCustomerDocuments(getOrderDocuments(order));
    setOrderType(order.type);
    setStartDate(order.startDate);
    setStartTime(order.startTime || DEFAULT_RENTAL_TIME);
    setEndDate(order.endDate);
    setEndTime(order.endTime || order.startTime || DEFAULT_RENTAL_TIME);
    setGearSearch('');
    setQuoteRequestId(null);
    setEditingOrderId(order.id);
    setSelectedItems(order.items.map(item => ({ ...item })));
    setEventType(order.eventType || '');
    setSquadDetails(order.squadDetails || '');
    setEquipmentDetails(order.equipmentDetails || '');
    setNotes(order.notes || '');
    setDiscountAmount(order.discountAmount || 0);
    setAmountPaid(getOrderAmountPaid(order));
    setOrderFormError('');
    setShowCreate(true);
  };

  const handleDeleteOrder = (order: Order) => {
    if (order.missingItems?.length) {
      window.alert('This order has missing gear and cannot be deleted until its inventory record is resolved.');
      return;
    }
    if (!window.confirm(`Permanently delete order for ${order.customerName}? This cannot be undone.${order.status === 'active' || order.status === 'partially_returned' ? ' Any outstanding rental units will be returned to available stock.' : ''}`)) return;
    if (!deleteOrder(order.id)) {
      window.alert('The order could not be deleted. Refresh the page and try again.');
      return;
    }
    reload();
  };

  const handleSaveOrder = () => {
    if (!customerName.trim() || !customerPhone.trim() || !startDate || !orderEndDate || selectedItems.length === 0) {
      setOrderFormError('Complete the customer details, hire dates, and gear selection.');
      return;
    }
    if (orderType === 'event_booking' && !eventType.trim()) {
      setOrderFormError('Enter the event type.');
      return;
    }
    const startDateTime = new Date(`${startDate}T${startTime}`);
    const endDateTime = new Date(`${orderEndDate}T${endTime}`);
    if (!startTime || !endTime || !Number.isFinite(startDateTime.getTime()) || !Number.isFinite(endDateTime.getTime())) {
      setOrderFormError(orderType === 'rental' ? 'Enter both the hire time and return time.' : 'Enter both the event start time and end time.');
      return;
    }
    if (endDateTime <= startDateTime) {
      setOrderFormError(orderType === 'rental'
        ? 'The return date and time must be after the hire date and time.'
        : 'The event end date and time must be after the start date and time.');
      return;
    }
    setOrderFormError('');
    const cleanDocuments = customerDocuments
      .filter(document => document.number.trim())
      .map(document => ({
        ...document,
        number: document.number.trim(),
        issuer: document.issuer?.trim() || undefined,
        customName: document.customName?.trim() || undefined,
      }));
    const getDocumentNumber = (type: CustomerDocumentType) =>
      cleanDocuments.find(document => document.type === type)?.number;
    if (editingOrderId) {
      const updated = updateOrder(editingOrderId, {
        type: orderType,
        customerName,
        customerPhone,
        customerEmail,
        additionalPhoneNumbers: additionalPhoneNumbers.map(phone => phone.trim()).filter(Boolean),
        additionalEmailAddresses: additionalEmailAddresses.map(email => email.trim()).filter(Boolean),
        customerDocuments: cleanDocuments,
        customerAadhaar: getDocumentNumber('aadhaar'),
        customerPan: getDocumentNumber('pan'),
        items: selectedItems,
        startDate,
        startTime,
        endDate: orderEndDate,
        endTime,
        eventType: orderType === 'event_booking' ? eventType : undefined,
        squadDetails: orderType === 'event_booking' ? squadDetails.trim() || undefined : undefined,
        equipmentDetails: orderType === 'event_booking' ? equipmentDetails.trim() || undefined : undefined,
        notes: notes || undefined,
        discountAmount: appliedDiscount,
        rentalHoursPerPeriod: orderType === 'rental' ? 24 : undefined,
      });
      if (!updated) {
        setOrderFormError('The order could not be updated. Check that the order is still active and enough gear is available.');
        return;
      }
      setShowCreate(false);
      resetForm();
      reload();
      return;
    }
    const order = createOrder({
      type: orderType,
      customerName,
      customerPhone,
      customerEmail,
      additionalPhoneNumbers: additionalPhoneNumbers.map(phone => phone.trim()).filter(Boolean),
      additionalEmailAddresses: additionalEmailAddresses.map(email => email.trim()).filter(Boolean),
      customerDocuments: cleanDocuments,
      customerAadhaar: getDocumentNumber('aadhaar'),
      customerPan: getDocumentNumber('pan'),
      items: selectedItems,
      startDate,
      startTime,
      endDate: orderEndDate,
      endTime,
      eventType: orderType === 'event_booking' ? eventType : undefined,
      squadDetails: orderType === 'event_booking' ? squadDetails.trim() || undefined : undefined,
      equipmentDetails: orderType === 'event_booking' ? equipmentDetails.trim() || undefined : undefined,
      notes: notes || undefined,
      discountAmount: appliedDiscount,
      amountPaid: initialPayment,
      rentalHoursPerPeriod: orderType === 'rental' ? 24 : undefined,
    });
    if (quoteRequestId) {
      if (!markQuoteRequestConverted(quoteRequestId, order.id)) {
        window.alert('The order was created, but the inquiry could not be marked as converted. Please update the inquiry from the dashboard.');
      }
      if (customerEmail.trim()) {
        const subject = `Your SDM rental order ${order.id} is approved`;
        const body = [
          `Hi ${customerName},`,
          '',
          'Your gear rental order is approved.',
          `Order: ${order.id}`,
          `Gear: ${selectedItems.map(item => `${item.gearName} ×${item.quantity}`).join(', ')}`,
          `Rental dates: ${startDate} ${startTime} to ${orderEndDate} ${endTime}`,
          `Order total: ₹${order.totalAmount.toLocaleString('en-IN')}`,
          `Amount paid: ₹${(order.amountPaid || 0).toLocaleString('en-IN')}`,
          `Balance due: ₹${(order.totalAmount - (order.amountPaid || 0)).toLocaleString('en-IN')}`,
          '',
          'Please contact us if you have any questions.',
        ].join('\n');
        window.open(`mailto:${customerEmail.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, '_blank');
      }
    }
    setQuoteRequestId(null);
    setLastCreatedOrder(order);
    setShowCreate(false);
    setShowSavePrompt(true);
    resetForm();
    reload();
  };

  const handleSaveCustomer = () => {
    if (!lastCreatedOrder) return;
    saveCustomerProfile({
      name: lastCreatedOrder.customerName,
      phone: lastCreatedOrder.customerPhone,
      email: lastCreatedOrder.customerEmail,
      additionalPhoneNumbers: lastCreatedOrder.additionalPhoneNumbers,
      additionalEmailAddresses: lastCreatedOrder.additionalEmailAddresses,
      documents: lastCreatedOrder.customerDocuments,
      aadhaar: lastCreatedOrder.customerAadhaar,
      pan: lastCreatedOrder.customerPan,
    });
    setShowSavePrompt(false);
    setLastCreatedOrder(null);
  };

  const openPartialReturn = (order: Order) => {
    if (order.deliveryStatus === 'pending') return;
    setReturnOrder(order);
    setReturnQuantities(Object.fromEntries(getOutstandingOrderItems(order).map(item => [item.gearId, 0])));
    setReturnNote('');
    setReturnError('');
    setPendingLateReturn(null);
  };

  useEffect(() => {
    const state = location.state as { returnOrderId?: string } | null;
    if (!state?.returnOrderId) return;
    const order = getOrders().find(candidate => candidate.id === state.returnOrderId);
    if (order && order.deliveryStatus !== 'pending' && (order.status === 'active' || order.status === 'partially_returned')) {
      openPartialReturn(order);
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);
  const savePartialReturn = (
    returnedItems: Array<{ gearId: string; quantity: number }>,
    note: string,
    recordMissingItems: boolean,
    lateReturnCharge: number,
    lateHours: number,
  ) => {
    if (!returnOrder) return;
    const updated = markItemsPartiallyReturned(
      returnOrder.id,
      returnedItems,
      note,
      recordMissingItems,
      lateReturnCharge,
      lateHours,
    );
    if (!updated) {
      setReturnError('Could not save this return. Check quantities and try again.');
      return;
    }
    setPendingLateReturn(null);
    setReturnOrder(null);
    reload();
  };

  const handlePartialReturn = (recordMissingItems = false) => {
    if (!returnOrder) return;
    const returnedItems = Object.entries(returnQuantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([gearId, quantity]) => ({ gearId, quantity }));
    if (returnedItems.length === 0 && !recordMissingItems) {
      setReturnError('Enter the quantity received for at least one item.');
      return;
    }
    const note = returnNote.trim() || (returnedItems.length > 0
      ? `Returned ${returnedItems.map(item => {
        const gearItem = returnOrder.items.find(orderItem => orderItem.gearId === item.gearId);
        return `${gearItem?.gearName || 'item'} ×${item.quantity}`;
      }).join(', ')}.`
      : 'No items received; outstanding items remain open for follow-up.');
    const lateCharge = calculateLateReturnCharge(returnOrder, returnedItems);
    if (lateCharge.amount > 0) {
      setPendingLateReturn({
        returnedItems,
        note,
        recordMissingItems,
        lateHours: lateCharge.lateHours,
        lateCharge: lateCharge.amount,
      });
      setReturnError('');
      return;
    }
    savePartialReturn(returnedItems, note, recordMissingItems, 0, 0);
  };

  const resolveLateReturn = (chargeLateFee: boolean) => {
    if (!pendingLateReturn) return;
    savePartialReturn(
      pendingLateReturn.returnedItems,
      pendingLateReturn.note,
      pendingLateReturn.recordMissingItems,
      chargeLateFee ? pendingLateReturn.lateCharge : 0,
      chargeLateFee ? pendingLateReturn.lateHours : 0,
    );
  };

  const handleRecordPayment = (amount: number): boolean => {
    if (!paymentOrder || !recordOrderPayment(paymentOrder.id, amount)) return false;
    setPaymentOrder(null);
    reload();
    return true;
  };

  const handleMarkDelivered = (order: Order) => {
    if (!markOrderDelivered(order.id)) {
      window.alert('This booking cannot be marked as delivered before its scheduled start time.');
      return;
    }
    reload();
  };

  const inputCls = "w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white text-sm focus:border-gold focus:outline-none transition-colors placeholder-gray-500";

  return (
    <div>
      <AdminPageHeading
        title="Orders"
        action={(
          <button onClick={() => setShowCreate(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gold px-5 py-3 text-sm font-bold text-obsidian transition hover:bg-gold-light">
            <AdminIcon name="plus" className="h-4 w-4" /> Create order
          </button>
        )}
      />

      <section aria-label="Order operations overview" className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <AdminMetricCard
          label="Today's collection"
          value={`₹${todayCollection.toLocaleString('en-IN')}`}
          detail={`${todayPayments.length} payment${todayPayments.length === 1 ? '' : 's'} · View reports`}
          tone="success"
          onClick={() => navigate('/admin/reports')}
        />
        <AdminMetricCard
          label="Needs attention"
          value={attentionOrders.length}
          detail="Overdue, returns, payments, follow-ups"
          tone="danger"
          onClick={() => setFilter('attention')}
        />
        <AdminMetricCard
          label="Returns due today"
          value={dueTodayOrders.length}
          detail="Open the return queue"
          tone="warning"
          onClick={() => setFilter('due_today')}
        />
        <AdminMetricCard
          label="Payments to collect"
          value={`₹${paymentOrders.reduce((sum, order) => sum + getOrderBalance(order), 0).toLocaleString('en-IN')}`}
          detail={`${paymentOrders.length} returned order${paymentOrders.length === 1 ? '' : 's'} awaiting payment`}
          tone="primary"
          onClick={() => setFilter('payments')}
        />
      </section>

      <nav aria-label="Filter orders" className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {filterOptions.map(option => (
          <button key={option.id} type="button" onClick={() => setFilter(option.id)} aria-pressed={filter === option.id} className="admin-filter-button min-w-0 w-full">
            <span className="truncate">{option.label}</span>
            <span className="admin-filter-count">{option.count}</span>
          </button>
        ))}
      </nav>
      <p className="mb-4 text-xs text-gray-500">
        Showing <span className="font-semibold text-gray-300">{filtered.length}</span> {filtered.length === 1 ? 'order' : 'orders'} · {filterOptions.find(option => option.id === filter)?.label || 'All orders'}
      </p>

      {/* ─── Save Customer Prompt ─────────────────────────────────────────── */}
      {showSavePrompt && lastCreatedOrder && (
        <div className="mobile-dialog-backdrop fixed inset-0 z-50 grid place-items-center overflow-hidden overscroll-none bg-obsidian/90 p-3 backdrop-blur-sm sm:p-4" onClick={() => { setShowSavePrompt(false); setLastCreatedOrder(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="save-customer-title" className="mobile-dialog-panel bg-dark-surface border border-white/10 rounded-2xl p-5 sm:p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <div className="text-3xl text-center mb-3">💾</div>
            <h3 id="save-customer-title" className="modal-title mb-2 text-center text-base font-bold">Save Customer Details?</h3>
            <p className="text-gray-400 text-sm text-center mb-1">
              Save <span className="text-white font-medium">{lastCreatedOrder.customerName}</span>'s details for future orders?
            </p>
            <p className="text-gray-600 text-xs text-center mb-6">
              Next time you type their name, details will auto-fill.
            </p>
            <button onClick={() => setInvoiceOrder(lastCreatedOrder)} className="w-full py-3 mb-3 rounded-xl border border-blue-400/20 bg-blue-500/5 text-blue-300 text-sm font-medium">
              View / Download Invoice
            </button>
            <div className="flex gap-3">
              <button onClick={handleSaveCustomer} className="flex-1 py-3 rounded-xl bg-gold text-obsidian font-bold text-sm">Yes, Save</button>
              <button onClick={() => { setShowSavePrompt(false); setLastCreatedOrder(null); }} className="flex-1 py-3 rounded-xl border border-white/10 text-gray-400 text-sm">Skip</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Create Order Modal ───────────────────────────────────────────── */}
      {showCreate && (
        <div className="mobile-dialog-backdrop fixed inset-0 z-50 grid place-items-center overflow-hidden overscroll-none bg-obsidian/90 p-2 backdrop-blur-sm sm:p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="order-form-title" className="mobile-dialog-panel my-0 max-h-[calc(100dvh-1rem)] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-dark-surface p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="order-form-title" className="modal-title text-lg font-bold">{editingOrderId ? 'Edit Order' : quoteRequestId ? 'Edit Enquiry as Order' : 'Create New Order'}</h2>
                {editingOrderId
                  ? <p className="mt-1 text-xs text-gray-500">Payment and return history are preserved when editing order details.</p>
                  : quoteRequestId && <p className="mt-1 text-xs text-amber-400">{orderType === 'rental' ? 'Review the requested dates and gear, then convert the inquiry into an order.' : 'Review and edit the inquiry, then convert it into an order.'}</p>}
              </div>
              <ModalCloseButton label="Close create order" onClick={closeCreate} className="h-11 w-11" />
            </div>

            {/* Customer Details */}
            <div className="space-y-3 mb-6">
              <h3 className="text-xs text-gold uppercase tracking-wider font-bold">Customer Details</h3>

              {/* Name with autocomplete */}
              <div className="relative">
                <input
                  ref={nameInputRef}
                  placeholder="Customer Name *"
                  value={customerName}
                  onChange={e => handleNameChange(e.target.value)}
                  onFocus={() => customerName.length >= 2 && setShowSuggestions(nameSuggestions.length > 0)}
                  className={inputCls}
                />
                {showSuggestions && (
                  <div ref={suggestionRef} className="absolute z-10 top-full left-0 right-0 mt-1 bg-dark-surface border border-white/10 rounded-xl overflow-hidden shadow-xl">
                    {nameSuggestions.map(profile => (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => fillFromProfile(profile)}
                        className="w-full px-4 py-3 text-left hover:bg-white/5 transition-colors border-b border-white/5 last:border-0"
                      >
                        <p className="text-white text-sm font-medium">{profile.name}</p>
                        <p className="text-gray-500 text-xs">
                          {[profile.phone, ...(profile.additionalPhoneNumbers || [])].filter(Boolean).join(' · ')}
                          {profile.email && ` · ${[profile.email, ...(profile.additionalEmailAddresses || [])].filter(Boolean).join(' · ')}`}
                        </p>
                        {getProfileDocuments(profile).length > 0 && (
                          <p className="mt-0.5 text-[10px] text-gray-600">
                            Documents: {getProfileDocuments(profile).map(document =>
                              document.customName || customerDocumentLabels[document.type],
                            ).join(', ')}
                          </p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-[10px] text-gray-500">
                    Primary phone *
                    <input type="tel" placeholder="Phone number" value={customerPhone} onChange={event => setCustomerPhone(event.target.value)} className={`${inputCls} mt-1`} />
                  </label>
                  <label className="block text-[10px] text-gray-500">
                    Primary email
                    <input type="email" placeholder="Email address" value={customerEmail} onChange={event => setCustomerEmail(event.target.value)} className={`${inputCls} mt-1`} />
                  </label>
                </div>
                {additionalPhoneNumbers.map((phone, index) => (
                  <div key={`phone-${index}`} className="flex items-end gap-2">
                    <label className="min-w-0 flex-1 text-[10px] text-gray-500">
                      Additional phone {index + 1}
                      <input type="tel" placeholder="Phone number" value={phone} onChange={event => setAdditionalPhoneNumbers(current => current.map((value, valueIndex) => valueIndex === index ? event.target.value : value))} className={`${inputCls} mt-1`} />
                    </label>
                    <button type="button" onClick={() => setAdditionalPhoneNumbers(current => current.filter((_, valueIndex) => valueIndex !== index))} aria-label={`Remove additional phone ${index + 1}`} className="mb-1 rounded-lg border border-red-400/20 px-3 py-2 text-xs text-red-300">Remove</button>
                  </div>
                ))}
                {additionalEmailAddresses.map((email, index) => (
                  <div key={`email-${index}`} className="flex items-end gap-2">
                    <label className="min-w-0 flex-1 text-[10px] text-gray-500">
                      Additional email {index + 1}
                      <input type="email" placeholder="Email address" value={email} onChange={event => setAdditionalEmailAddresses(current => current.map((value, valueIndex) => valueIndex === index ? event.target.value : value))} className={`${inputCls} mt-1`} />
                    </label>
                    <button type="button" onClick={() => setAdditionalEmailAddresses(current => current.filter((_, valueIndex) => valueIndex !== index))} aria-label={`Remove additional email ${index + 1}`} className="mb-1 rounded-lg border border-red-400/20 px-3 py-2 text-xs text-red-300">Remove</button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setAdditionalPhoneNumbers(current => [...current, ''])} className="rounded-lg border border-blue-400/20 bg-blue-500/5 px-3 py-2 text-xs font-medium text-blue-200">+ Add phone</button>
                  <button type="button" onClick={() => setAdditionalEmailAddresses(current => [...current, ''])} className="rounded-lg border border-blue-400/20 bg-blue-500/5 px-3 py-2 text-xs font-medium text-blue-200">+ Add email</button>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-semibold text-gray-200">Identity documents</h4>
                    <p className="mt-1 text-[10px] text-gray-500">Add any number of customer or corporate IDs.</p>
                  </div>
                  <button type="button" onClick={addCustomerDocument} className="shrink-0 rounded-lg border border-blue-400/20 bg-blue-500/5 px-3 py-2 text-xs font-medium text-blue-200">+ Add document</button>
                </div>
                {customerDocuments.map((document, index) => (
                  <div key={`document-${index}`} className="grid grid-cols-1 items-end gap-2 rounded-lg border border-white/5 bg-black/10 p-2 sm:grid-cols-2">
                    <label className="text-[10px] text-gray-500">
                      Document type
                      <select value={document.type} onChange={event => {
                        const type = event.target.value as CustomerDocumentType;
                        updateCustomerDocument(index, { type, customName: type === 'other' ? document.customName : undefined });
                      }} className={`${inputCls} mt-1 appearance-none`}>
                        {Object.entries(customerDocumentLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                      </select>
                    </label>
                    {document.type === 'other' && (
                      <label className="text-[10px] text-gray-500">
                        Document name
                        <input value={document.customName || ''} onChange={event => updateCustomerDocument(index, { customName: event.target.value })} placeholder="e.g. Membership card" className={`${inputCls} mt-1`} />
                      </label>
                    )}
                    <label className="text-[10px] text-gray-500">
                      Document number / details
                      <input value={document.number} onChange={event => updateCustomerDocument(index, { number: event.target.value })} placeholder="Enter ID number" className={`${inputCls} mt-1`} />
                    </label>
                    <div className="flex items-end gap-2">
                      <label className="min-w-0 flex-1 text-[10px] text-gray-500">
                        Issued by (optional)
                        <input value={document.issuer || ''} onChange={event => updateCustomerDocument(index, { issuer: event.target.value })} placeholder="Organization / company" className={`${inputCls} mt-1`} />
                      </label>
                      <button type="button" onClick={() => setCustomerDocuments(current => current.filter((_, documentIndex) => documentIndex !== index))} aria-label={`Remove ${customerDocumentLabels[document.type]} document`} className="mb-1 rounded-lg border border-red-400/20 px-3 py-2 text-xs text-red-300">Remove</button>
                    </div>
                  </div>
                ))}
              </div>

              <select value={orderType} onChange={e => setOrderType(e.target.value as any)} className={inputCls + ' appearance-none'}>
                <option value="rental">Gear Rental</option>
                <option value="event_booking">Event Booking</option>
              </select>
              {orderType === 'event_booking' && (
                <>
                  <input placeholder="Event Type (Wedding, Corporate, etc.)" value={eventType} onChange={e => setEventType(e.target.value)} className={inputCls} />
                  <textarea placeholder="Squad / crew details (optional)" value={squadDetails} onChange={e => setSquadDetails(e.target.value)} className={inputCls + ' resize-none'} rows={2} />
                  <textarea placeholder="Equipment required (optional)" value={equipmentDetails} onChange={e => setEquipmentDetails(e.target.value)} className={inputCls + ' resize-none'} rows={2} />
                </>
              )}
            </div>

            {/* Hire Dates */}
            <div className="space-y-3 mb-6">
              <h3 className="text-xs text-gold uppercase tracking-wider font-bold">{orderType === 'rental' ? 'Hire & Return Schedule' : 'Event Dates'}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="order-start-date" className="mb-1 block text-[10px] text-gray-500">{orderType === 'rental' ? 'Hire date *' : 'Start date *'}</label>
                  <input id="order-start-date" type="date" value={startDate} onChange={event => handleStartDateChange(event.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="order-start-time" className="mb-1 block text-[10px] text-gray-500">{orderType === 'rental' ? 'Hire time *' : 'Start time *'}</label>
                  <input id="order-start-time" type="time" value={startTime} onChange={event => handleStartTimeChange(event.target.value)} className={inputCls} />
                </div>
                {orderType === 'rental' ? (
                  <>
                    <div>
                      <label htmlFor="order-return-date" className="mb-1 block text-[10px] text-gray-500">Return date *</label>
                      <input id="order-return-date" type="date" min={startDate || undefined} value={endDate} onChange={event => setEndDate(event.target.value)} className={inputCls} />
                    </div>
                    <div>
                      <label htmlFor="order-return-time" className="mb-1 block text-[10px] text-gray-500">Return time *</label>
                      <input id="order-return-time" type="time" value={endTime} onChange={event => setEndTime(event.target.value)} className={inputCls} />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="order-end-date" className="mb-1 block text-[10px] text-gray-500">End date *</label>
                      <input id="order-end-date" type="date" min={startDate || undefined} value={endDate} onChange={event => setEndDate(event.target.value)} className={inputCls} />
                    </div>
                    <div>
                      <label htmlFor="order-end-time" className="mb-1 block text-[10px] text-gray-500">End time *</label>
                      <input id="order-end-time" type="time" value={endTime} onChange={event => setEndTime(event.target.value)} className={inputCls} />
                    </div>
                  </>
                )}
              </div>
              {orderType === 'rental' && (
                <div className="rounded-xl border border-blue-400/20 bg-blue-500/5 p-4">
                  <p className="text-[10px] uppercase tracking-wider text-gray-500">Hire duration</p>
                  <p className="mt-1 text-sm font-bold text-blue-300">
                    {days ? `${days} 24-hour hire period${days === 1 ? '' : 's'}` : 'Select a valid hire and return time'}
                  </p>
                  <p className="mt-2 text-xs text-gray-400">
                    Due back: <span className="font-semibold text-white">{startDate && endDate ? `${orderEndDate} at ${endTime}` : 'Select a return date and time'}</span>
                  </p>
                  {quoteRequestId && endDate && <p className="mt-1 text-xs text-amber-300">Customer requested return date: {endDate}</p>}
                  <p className="mt-2 text-[10px] leading-5 text-gray-500">
                    Rentals are priced in 24-hour periods. Late returns can be charged by the hour after confirmation.
                  </p>
                </div>
              )}
              {days > 0 && startDate && orderEndDate && (
                <div className="flex items-center gap-2 text-gold text-sm font-medium">
                  <span>📅</span>
                  <span>{days} {orderType === 'rental' ? 'hire period' : 'day'}{days > 1 ? 's' : ''}</span>
                  {orderType === 'rental' && <span className="text-gray-500 text-xs font-normal">(24 hours each)</span>}
                </div>
              )}
            </div>

            {/* Select Gear Items */}
            <div className="mb-6">
              <h3 className="text-xs text-gold uppercase tracking-wider font-bold mb-1">Select Items</h3>
              <p className="mb-3 text-[10px] leading-5 text-gray-500">Choose lenses as separate rental items. Camera accessories can be added as an included bundle.</p>
              <input
                type="search"
                value={gearSearch}
                onChange={event => setGearSearch(event.target.value)}
                placeholder="Search gear by name, brand, or category..."
                aria-label="Search gear"
                className={inputCls + ' mb-3'}
              />
              <div className="max-h-48 overflow-y-auto space-y-2 custom-scrollbar pr-2">
                {gear.filter(item => item.category !== 'accessory' && `${item.name} ${item.brand} ${item.category}`.toLowerCase().includes(gearSearch.trim().toLowerCase())).map(g => {
                  const avail = getFormAvailable(g);
                  const isSelected = selectedItems.find(i => i.gearId === g.id);
                  return (
                    <div key={g.id} className={`flex items-center justify-between p-3 rounded-xl border transition-all ${isSelected ? 'bg-gold/5 border-gold/30' : 'bg-white/[0.02] border-white/5 hover:border-white/10'}`}>
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm font-medium truncate">{g.name}</p>
                        <p className="text-gray-500 text-[10px]">{g.brand} • {g.category}{g.serialNumber ? ` • S/N ${g.serialNumber}` : ''} • ₹{g.dailyRate}/24hr hire • {avail} available</p>
                      </div>
                      {isSelected ? (
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => changeItemQty(g.id, -1)}
                              disabled={isSelected.quantity <= 1}
                              aria-label={`Decrease ${g.name} quantity`}
                              className="h-7 w-7 rounded-lg border border-white/10 text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >−</button>
                            <span aria-label={`${g.name} quantity`} className="w-6 text-center text-xs text-white">{isSelected.quantity}</span>
                            <button
                              type="button"
                              onClick={() => changeItemQty(g.id, 1)}
                              disabled={isSelected.quantity >= avail}
                              aria-label={`Increase ${g.name} quantity`}
                              className="h-7 w-7 rounded-lg border border-white/10 text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >+</button>
                          </div>
                          <button type="button" onClick={() => removeItemFromOrder(g.id)} aria-label={`Remove ${g.name}`} className="text-red-400 text-xs px-2">✕</button>
                        </div>
                      ) : (
                        <button
                          onClick={() => addItemToOrder(g.id)}
                          disabled={avail <= 0}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${avail > 0 ? 'bg-gold/10 text-gold hover:bg-gold/20' : 'bg-white/5 text-gray-600 cursor-not-allowed'}`}
                        >{avail > 0 ? '+ Add' : 'N/A'}</button>
                      )}
                    </div>
                  );
                })}
                {gear.length === 0 && <p className="text-gray-500 text-sm text-center py-4">No gear items. Add items in Gear page first.</p>}
                {gear.some(item => item.category !== 'accessory') && !gear.some(item => item.category !== 'accessory' && `${item.name} ${item.brand} ${item.category}`.toLowerCase().includes(gearSearch.trim().toLowerCase())) && (
                  <p className="text-gray-500 text-sm text-center py-4">No gear matches this search.</p>
                )}
              </div>
              <div className="mt-4 rounded-xl border border-blue-400/15 bg-blue-500/[0.03] p-3">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-blue-300">Included camera accessories</p>
                <p className="mb-3 text-[10px] leading-5 text-gray-500">Bags, chargers, cards, batteries and similar accessories are added to stock tracking at no additional charge. Lenses stay separately priced.</p>
                {selectedItems.filter(item => gear.find(g => g.id === item.gearId)?.category === 'camera').length === 0 ? (
                  <p className="text-xs text-gray-500">Add a camera above to choose bundle accessories.</p>
                ) : (
                  selectedItems.filter(item => gear.find(g => g.id === item.gearId)?.category === 'camera').map(camera => {
                    const accessories = gear.filter(item => item.category === 'accessory' && `${item.name} ${item.brand}`.toLowerCase().includes(gearSearch.trim().toLowerCase()));
                    return (
                      <div key={camera.gearId} className="mt-3 border-t border-white/5 pt-3">
                        <p className="mb-2 text-xs font-medium text-white">For {camera.gearName}</p>
                        {accessories.length === 0 ? <p className="text-xs text-gray-500">No accessories match this search.</p> : (
                          <div className="space-y-2">
                            {accessories.map(accessory => {
                              const available = getFormAvailable(accessory);
                              const selected = selectedItems.find(item => item.gearId === accessory.id);
                              return (
                                <div key={accessory.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/[0.02] px-3 py-2">
                                  <div className="min-w-0">
                                    <p className="truncate text-xs text-gray-200">{accessory.name}</p>
                                    <p className="text-[10px] text-gray-500">{available} available · included</p>
                                  </div>
                                  {selected?.bundleWithGearId && selected.bundleWithGearId !== camera.gearId ? (
                                    <span className="text-[10px] text-gray-500">Bundled with another camera</span>
                                  ) : selected ? (
                                    <div className="flex items-center gap-2">
                                      <div className="flex items-center gap-1">
                                        <button type="button" onClick={() => changeItemQty(accessory.id, -1)} disabled={selected.quantity <= 1} aria-label={`Decrease ${accessory.name} quantity`} className="h-7 w-7 rounded-lg border border-white/10 text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40">−</button>
                                        <span aria-label={`${accessory.name} quantity`} className="w-6 text-center text-xs text-white">{selected.quantity}</span>
                                        <button type="button" onClick={() => changeItemQty(accessory.id, 1)} disabled={selected.quantity >= available} aria-label={`Increase ${accessory.name} quantity`} className="h-7 w-7 rounded-lg border border-white/10 text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40">+</button>
                                      </div>
                                      {!selected.includedAddon && <button type="button" onClick={() => addBundleAccessory(camera.gearId, accessory.id)} className="text-[10px] text-blue-300">Bundle</button>}
                                      <button type="button" onClick={() => removeItemFromOrder(accessory.id)} aria-label={`Remove ${accessory.name}`} className="px-1 text-xs text-red-400">×</button>
                                    </div>
                                  ) : (
                                    <button type="button" disabled={available <= 0} onClick={() => addBundleAccessory(camera.gearId, accessory.id)} className="rounded-lg bg-blue-400/10 px-3 py-1.5 text-xs font-medium text-blue-300 disabled:opacity-40">{available > 0 ? '+ Add' : 'N/A'}</button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Order Summary */}
            {selectedItems.length > 0 && (
              <div className="mb-6 p-4 bg-gold/5 border border-gold/20 rounded-xl">
                <p className="text-[10px] text-gold uppercase tracking-wider font-bold mb-2">Order Summary</p>
                {selectedItems.map(item => (
                  <div key={item.gearId} className="flex justify-between text-sm text-gray-300 py-1">
                    <span>{item.includedAddon ? `↳ ${item.gearName} ×${item.quantity} (included)` : `${item.gearName} ×${item.quantity}`}</span>
                    <span>{item.includedAddon ? 'Included' : `₹${(item.dailyRate * item.quantity * days).toLocaleString()}`}</span>
                  </div>
                ))}
                <div className="mt-3 border-t border-gold/20 pt-3">
                  <label htmlFor="order-discount" className="mb-2 block text-xs text-gray-300">Discount amount (₹)</label>
                  <input
                    id="order-discount"
                    type="number"
                    min={0}
                    max={calculatedTotal}
                    step="0.01"
                    value={discountAmount || ''}
                    placeholder="0"
                    onChange={event => setDiscountAmount(Math.max(0, Number(event.target.value) || 0))}
                    className={inputCls}
                  />
                </div>
                <div className="flex justify-between text-sm text-gray-400 mt-3">
                  <span>Subtotal ({days} {orderType === 'rental' ? 'hire periods' : 'days'})</span>
                  <span>₹{calculatedTotal.toLocaleString('en-IN')}</span>
                </div>
                {appliedDiscount > 0 && (
                  <div className="flex justify-between text-sm text-green-400 mt-1">
                    <span>Discount</span>
                    <span>− ₹{appliedDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-white font-bold text-base mt-2 pt-2 border-t border-gold/20">
                  <span>Total</span>
                  <span className="text-gold">₹{orderTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="mt-4 border-t border-gold/20 pt-3">
                  {editingOrderId
                    ? <p className="mb-2 text-xs text-gray-300">Amount paid to date (₹)</p>
                    : <label htmlFor="order-amount-paid" className="mb-2 block text-xs text-gray-300">Amount paid now (₹)</label>}
                  {editingOrderId ? (
                    <div className={`${inputCls} text-gray-400`} aria-label={`Amount paid to date ₹${initialPayment.toLocaleString('en-IN')}`}>
                      ₹{initialPayment.toLocaleString('en-IN')} · payment history is unchanged when editing an order
                    </div>
                  ) : (
                    <input
                      id="order-amount-paid"
                      type="number"
                      min={0}
                      max={orderTotal}
                      step="0.01"
                      value={amountPaid || ''}
                      placeholder="0"
                      onChange={event => setAmountPaid(Math.min(orderTotal, Math.max(0, Number(event.target.value) || 0)))}
                      className={inputCls}
                    />
                  )}
                  <div className="mt-2 flex justify-between text-xs">
                    <span className="text-green-400">Paid: ₹{initialPayment.toLocaleString('en-IN')}</span>
                    <span className={balanceDue > 0 ? 'text-amber-300' : 'text-green-400'}>Balance: ₹{balanceDue.toLocaleString('en-IN')}</span>
                  </div>
                  <p className="mt-1 text-[10px] text-gray-500">Leave at ₹0 if no payment is received yet.</p>
                </div>
              </div>
            )}

            {orderFormError && <p role="alert" className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">{orderFormError}</p>}

            {/* Notes */}
            <textarea placeholder="Notes (optional)" value={notes} onChange={e => setNotes(e.target.value)} className={inputCls + ' resize-none mb-6'} rows={2} />

            {/* Actions */}
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button
                onClick={handleSaveOrder}
                disabled={!customerName || !customerPhone || !startDate || !orderEndDate || selectedItems.length === 0}
                className="flex-1 py-3 rounded-xl bg-gold text-obsidian font-bold text-sm disabled:opacity-30 disabled:cursor-not-allowed"
              >
                {editingOrderId ? 'Save Changes' : quoteRequestId ? 'Convert to Order' : 'Create Order'}
              </button>
              <button onClick={closeCreate} className="flex-1 py-3 rounded-xl border border-white/10 text-gray-400 text-sm">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Orders List ─────────────────────────────────────────────────── */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-500"><p>No orders found.</p></div>
      ) : (
        <div className="admin-order-list">
          {filtered.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(order => {
            const deliveryPending = order.deliveryStatus === 'pending';
            const isOverdue = order.type === 'rental'
              && !deliveryPending
              && (order.status === 'active' || order.status === 'partially_returned' || order.status === 'overdue')
              && (order.status === 'overdue' || isOrderReturnOverdue(order));
            const emphasis = deliveryPending
              ? 'upcoming'
              : isOverdue
                ? 'overdue'
              : order.status === 'partially_returned'
                ? 'partial'
                : order.status === 'returned_pending_payment'
                  ? 'payment'
                  : order.status === 'settled'
                    ? 'settled'
                    : 'active';

            return (
              <AdminOrderCard
                key={order.id}
                order={order}
                emphasis={emphasis}
                paymentAction={order.status === 'returned_pending_payment' ? (
                  <button type="button" onClick={() => setPaymentOrder(order)} className="rounded-lg bg-gold/10 px-3 py-2 text-xs font-bold text-gold hover:bg-gold/20">
                    ₹ Record payment
                  </button>
                ) : undefined}
                actions={
                  <>
                    <button onClick={() => setInvoiceOrder(order)} className="rounded-lg bg-blue-500/10 px-3 py-2 text-xs font-bold text-blue-200 hover:bg-blue-500/20">
                      <span className="inline-flex items-center gap-1.5"><AdminIcon name="billing" className="h-3.5 w-3.5" /> Invoice</span>
                    </button>
                    {isOrderEditable(order) && (
                      <button onClick={() => openEditOrder(order)} className="rounded-lg border border-cyan-300/15 bg-cyan-300/[0.06] px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-300/10">
                        Edit order
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(order)}
                      disabled={Boolean(order.missingItems?.length)}
                      title={order.missingItems?.length ? 'Resolve missing gear before deleting this order.' : 'Permanently delete this order.'}
                      className="rounded-lg border border-red-400/15 bg-red-500/[0.06] px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Delete
                    </button>
                    {deliveryPending && !isFutureOrderStart(order) && (
                      <button onClick={() => handleMarkDelivered(order)} className="rounded-lg bg-blue-500/10 px-3 py-2 text-xs font-bold text-blue-200 hover:bg-blue-500/20">
                        ✓ Mark items delivered
                      </button>
                    )}
                    {(order.status === 'active' || order.status === 'partially_returned') && !deliveryPending && (
                      <button onClick={() => openPartialReturn(order)} className="rounded-lg bg-green-500/10 px-3 py-2 text-xs font-bold text-green-300 hover:bg-green-500/20">
                        {order.status === 'active' ? '✓ Record return' : 'Record more returned'}
                      </button>
                    )}
                    {order.status === 'settled' && (
                      <span className="rounded-lg bg-gray-500/5 px-3 py-2 text-xs text-gray-500">
                        ✓ Completed {order.settledAt ? new Date(order.settledAt).toLocaleDateString('en-IN') : ''}
                      </span>
                    )}
                  </>
                }
              >
                {getOrderDocuments(order).length > 0 && (
                  <details className="admin-order-history">
                    <summary>Customer documents ({getOrderDocuments(order).length})</summary>
                    {getOrderDocuments(order).map((document, index) => (
                      <p key={`${document.type}-${index}`} className="mt-2">
                        <strong>{document.customName || customerDocumentLabels[document.type]}:</strong> {document.number}
                        {document.issuer ? ` · Issued by ${document.issuer}` : ''}
                      </p>
                    ))}
                  </details>
                )}
                {(order.partialReturns?.length || order.missingNote || order.notes) ? (
                  <details className="admin-order-history">
                    <summary>Return history and notes</summary>
                    {(order.partialReturns || []).map((entry, index) => (
                      <p key={`${entry.returnedAt}-${index}`} className="mt-2">
                        {new Date(entry.returnedAt).toLocaleString('en-IN')}: {entry.items.map(item => `${item.gearName} ×${item.quantity}`).join(', ')}
                        {entry.lateReturnCharge ? ` · Late fee ₹${entry.lateReturnCharge.toLocaleString('en-IN')} (${formatLateDuration(entry.lateHours || 0)} late)` : ''}
                        {' · '}{entry.note}
                      </p>
                    ))}
                    {order.missingNote && <p className="mt-2">Missing items: {order.missingNote}</p>}
                    {order.notes && <p className="mt-2">Order notes: {order.notes}</p>}
                  </details>
                ) : null}
              </AdminOrderCard>
            );
          })}
        </div>
      )}
      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
      {paymentOrder && <RecordPaymentModal order={paymentOrder} onClose={() => setPaymentOrder(null)} onSave={handleRecordPayment} />}
      {returnOrder && (
        <div className="mobile-dialog-backdrop fixed inset-0 z-[60] grid place-items-center overflow-hidden overscroll-none bg-obsidian/90 p-2 backdrop-blur-sm sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) setReturnOrder(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="partial-return-title" className="mobile-dialog-panel max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-dark-surface p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6" onMouseDown={event => event.stopPropagation()}>
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="partial-return-title" className="modal-title text-lg font-bold">Record returned items</h2>
                <p className="mt-1 text-xs text-gray-500">{returnOrder.customerName} · Enter quantities received now.</p>
              </div>
              <ModalCloseButton label="Close return dialog" onClick={() => setReturnOrder(null)} />
            </div>
            {pendingLateReturn ? (
              <div role="alertdialog" aria-labelledby="late-return-title" aria-describedby="late-return-description" className="rounded-2xl border border-orange-400/20 bg-orange-500/[0.06] p-4">
                <h3 id="late-return-title" className="text-base font-bold text-orange-200">Return deadline missed</h3>
                <p id="late-return-description" className="mt-2 text-sm leading-6 text-gray-300">
                  Due back {returnOrder.endDate} {returnOrder.endTime || 'by end of day'}; this return is {formatLateDuration(pendingLateReturn.lateHours)} late. The prorated late fee for the returned quantities is <span className="font-bold text-white">₹{pendingLateReturn.lateCharge.toLocaleString('en-IN')}</span>.
                </p>
                <p className="mt-2 text-xs leading-5 text-gray-500">The fee uses each item’s daily rental rate divided by 24, multiplied by the overdue hours.</p>
                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  <button type="button" onClick={() => resolveLateReturn(true)} className="min-h-11 rounded-xl bg-orange-500 px-4 py-3 text-sm font-bold text-white hover:bg-orange-600">
                    Charge ₹{pendingLateReturn.lateCharge.toLocaleString('en-IN')} and save
                  </button>
                  <button type="button" onClick={() => resolveLateReturn(false)} className="min-h-11 rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-gray-300 hover:bg-white/5">
                    Save without extra charge
                  </button>
                  <button type="button" onClick={() => setPendingLateReturn(null)} className="min-h-11 rounded-xl px-4 py-2 text-sm text-gray-500 hover:text-white sm:col-span-2">
                    Back to return details
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  {getOutstandingOrderItems(returnOrder).map(item => (
                    <div key={item.gearId} className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <label className="flex min-w-0 items-center gap-3">
                        <input
                          aria-label={`Mark ${item.gearName} as returned`}
                          type="checkbox"
                          checked={(returnQuantities[item.gearId] || 0) > 0}
                          onChange={event => setReturnQuantities(current => ({
                            ...current,
                            [item.gearId]: event.target.checked ? item.quantity : 0,
                          }))}
                          className="h-4 w-4 shrink-0 accent-blue-700"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-white">{item.gearName}</span>
                          <span className="block text-xs text-gray-500">{item.quantity} still out</span>
                        </span>
                      </label>
                      {(returnQuantities[item.gearId] || 0) > 0 && (
                        <label className="flex shrink-0 items-center gap-2 text-xs text-gray-400">
                          Received
                          <input
                            aria-label={`Quantity of ${item.gearName} returned`}
                            type="number"
                            min={1}
                            max={item.quantity}
                            step={1}
                            value={returnQuantities[item.gearId]}
                            onChange={event => setReturnQuantities(current => ({
                              ...current,
                              [item.gearId]: Math.min(item.quantity, Math.max(0, Math.floor(Number(event.target.value) || 0))),
                            }))}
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
                  <textarea value={returnNote} onChange={event => { setReturnNote(event.target.value); setReturnError(''); }} rows={3} className={inputCls + ' mt-2 resize-none'} placeholder="E.g. Returned camera body; one battery is still missing." />
                </label>
                {returnError && <p role="alert" className="mt-2 text-xs text-red-400">{returnError}</p>}
                {getOutstandingOrderItems(returnOrder).some(item => item.quantity - (returnQuantities[item.gearId] || 0) > 0) ? (
                  <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button type="button" onClick={() => handlePartialReturn(false)} className="rounded-xl bg-gold py-3 text-sm font-bold text-obsidian">Save Partial Return</button>
                    <button
                      type="button"
                      onClick={() => handlePartialReturn(true)}
                      className="rounded-xl border border-orange-400/30 bg-orange-500/10 py-3 text-sm font-bold text-orange-200 hover:bg-orange-500/20"
                    >Record Missing Items · Keep Order Open</button>
                    <button onClick={() => setReturnOrder(null)} className="rounded-xl border border-white/10 py-3 text-sm text-gray-300 sm:col-span-2">Cancel</button>
                  </div>
                ) : (
                  <div className="mt-5 flex gap-3">
                    <button type="button" onClick={() => handlePartialReturn(false)} className="flex-1 rounded-xl bg-gold py-3 text-sm font-bold text-obsidian">Complete Return</button>
                    <button onClick={() => setReturnOrder(null)} className="flex-1 rounded-xl border border-white/10 py-3 text-sm text-gray-300">Cancel</button>
                  </div>
                )}
                {getOutstandingOrderItems(returnOrder).some(item => item.quantity - (returnQuantities[item.gearId] || 0) > 0) && (
                  <p className="mt-3 text-[10px] text-gray-500">If anything is missing, record it to keep this order open and visible for follow-up. Payment becomes pending only after all items are returned.</p>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
