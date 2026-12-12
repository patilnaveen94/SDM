/**
 * LocalStorage-backed data store for SDM Camera & Solutions.
 * Manages: Gear inventory, Orders (rentals + event bookings), Updates/Feed, Customer profiles.
 */

import {
  isAdminSessionActive,
  persistBusinessCollection,
  persistBusinessCollectionsBatch,
  signInAdmin,
  signOutAdmin,
  submitQuoteRequest as submitQuoteRequestToBackend,
} from './backend';
import { normalizeDriveImageUrl } from './mediaUpload';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface GearItem {
  id: string;
  name: string;
  serialNumber?: string;
  category: 'camera' | 'action_camera' | 'lens' | 'anamorphic' | 'drone' | 'lighting' | 'gimbal' | 'audio' | 'accessory'
    | 'filters' | 'tripod' | 'monopod' | 'monitor' | 'flash' | 'memory_card' | 'card_reader' | 'battery'
    | 'battery_charger' | 'cable' | 'headphones';
  brand: string;
  dailyRate: number;
  description: string;
  specs: string[];
  image: string;
  images?: string[];
  publiclyVisible?: boolean;
  available: boolean;
  totalStock: number;
  currentlyRented: number;
  /** 'professional' for pro rental, 'hobbyist' for casual/family shoot rental */
  rentalTier?: 'professional' | 'hobbyist';
}

export interface GearInventoryBreakdown {
  gear: GearItem;
  available: number;
  out: number;
  /** Reserved for a pick-up that is due today and not handed over yet. */
  blocked: number;
  /** Booked for a later day. These are still free until then. */
  upcoming: number;
  missing: number;
}

export interface OrderItem {
  gearId: string;
  gearName: string;
  quantity: number;
  dailyRate: number;
  includedAddon?: boolean;
  bundleWithGearId?: string;
}

export interface PartialReturnEntry {
  returnedAt: string;
  items: OrderItem[];
  note: string;
  lateReturnCharge?: number;
  lateHours?: number;
  damageCharge?: number;
  damageNote?: string;
}

/** The customer keeps some gear beyond the agreed time, for an agreed extra charge. */
export interface OrderExtension {
  extendedAt: string;
  previousEndDate: string;
  previousEndTime?: string;
  endDate: string;
  endTime?: string;
  items: OrderItem[];
  periods: number;
  amount: number;
}

export interface OrderPayment {
  amount: number;
  paidAt: string;
}

export type CustomerDocumentType =
  | 'aadhaar'
  | 'pan'
  | 'driving_license'
  | 'passport'
  | 'voter_id'
  | 'corporate_id'
  | 'employee_id'
  | 'gstin'
  | 'other';

export interface CustomerDocument {
  type: CustomerDocumentType;
  number: string;
  issuer?: string;
  customName?: string;
}

/** A person who can be put on an event crew. Internal only; never sent to the public site. */
export interface Technician {
  id: string;
  name: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  city?: string;
  expertise: string[];
  employment: 'in_house' | 'freelance';
  experienceYears?: number;
  dayRate?: number;
  /** Leave or other shoots: days this person cannot be booked. */
  unavailable?: Array<{ from: string; to: string; reason?: string }>;
  active: boolean;
  notes?: string;
  createdAt: string;
}

export type SquadStatus = 'assigned' | 'notified' | 'confirmed' | 'declined';

export interface SquadMember {
  technicianId: string;
  name: string;
  phone: string;
  role: string;
  callTime?: string;
  /** Agreed pay per event day. */
  dayRate?: number;
  status: SquadStatus;
  notifiedAt?: string;
}

/** Recipient details required on a business invoice. */
export interface OrderBilling {
  company?: string;
  gstin?: string;
  address?: string;
  state?: string;
  poNumber?: string;
}

export interface OrderInvoice {
  number: string;
  issuedAt: string;
  total: number;
  gstRate: number;
  sac: string;
  /** Numbers of earlier invoices this one replaces. */
  supersedes?: string[];
}

export interface Order {
  id: string;
  type: 'rental' | 'event_booking';
  deliveryStatus?: 'pending' | 'delivered';
  deliveredAt?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  additionalPhoneNumbers?: string[];
  additionalEmailAddresses?: string[];
  customerDocuments?: CustomerDocument[];
  customerAadhaar?: string;
  customerPan?: string;
  items: OrderItem[];
  eventType?: string;
  eventDetails?: string;
  squadDetails?: string;
  equipmentDetails?: string;
  venue?: string;
  squad?: SquadMember[];
  billing?: OrderBilling;
  invoice?: OrderInvoice;
  discountAmount?: number;
  lateReturnFees?: number;
  rentalHoursPerPeriod?: 12 | 24;
  totalAmount: number;
  status: 'active' | 'partially_returned' | 'returned_pending_payment' | 'overdue' | 'settled';
  paymentStatus: 'pending' | 'partial' | 'paid';
  amountPaid?: number;
  paymentHistory?: OrderPayment[];
  createdAt: string;
  startDate: string;
  startTime?: string;
  endDate: string;
  endTime?: string;
  days: number;
  notes?: string;
  returnedAt?: string;
  returnedItems?: Record<string, number>;
  partialReturns?: PartialReturnEntry[];
  extensions?: OrderExtension[];
  damageCharges?: number;
  missingItems?: OrderItem[];
  missingNote?: string;
  settledAt?: string;
}

export interface UpdatePost {
  id: string;
  type: 'achievement' | 'new_gear' | 'recent_shoot' | 'announcement';
  title: string;
  description: string;
  image?: string;
  images?: string[];
  videoUrl?: string;
  createdAt: string;
  published: boolean;
  showAsPopup?: boolean;
}

/** Saved customer profile for future autocomplete */
export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  additionalPhoneNumbers?: string[];
  additionalEmailAddresses?: string[];
  documents?: CustomerDocument[];
  aadhaar?: string;
  pan?: string;
  /** Internal staff notes; never shown to the customer. */
  notes?: string;
  lastUpdated: string;
}

export interface QuoteRequest {
  id: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  eventType: string;
  requestedDate: string;
  requestedStartTime?: string;
  requestedEndDate?: string;
  requestedEndTime?: string;
  squadDetails?: string;
  equipmentDetails?: string;
  message: string;
  createdAt: string;
  requestType?: 'event_booking' | 'rental';
  rentalItems?: OrderItem[];
  estimatedTotal?: number;
  status?: 'pending' | 'approved' | 'closed';
  approvedAt?: string;
  convertedAt?: string;
  closedAt?: string;
  convertedOrderId?: string;
}

export function isOnlineInquiry(request: QuoteRequest): boolean {
  if (request.requestType === 'rental' || request.requestType === 'event_booking') return true;
  return request.eventType !== 'New quotation'
    && Boolean(request.customerName.trim() || request.customerPhone.trim() || request.customerEmail.trim());
}

export interface QuotationLine {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface QuotationDraft {
  requestId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  eventType: string;
  requestedDate: string;
  message: string;
  lines: QuotationLine[];
  discount: number;
  validUntil: string;
  terms: string;
}

export interface SavedQuotation extends QuotationDraft {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/** Partner/Sponsor added by admin visible on public site */
export interface Partner {
  id: string;
  name: string;
  logo: string;
  website?: string;
  description?: string;
  displayOrder: number;
  active: boolean;
}

// ─── Storage Keys ────────────────────────────────────────────────────────────

const KEYS = {
  GEAR: 'sdm_gear_inventory',
  ORDERS: 'sdm_orders',
  UPDATES: 'sdm_updates',
  CUSTOMERS: 'sdm_customer_profiles',
  QUOTE_REQUESTS: 'sdm_quote_requests',
  QUOTATIONS: 'sdm_quotations',
  PARTNERS: 'sdm_partners',
  TECHNICIANS: 'sdm_technicians',
};
let businessStateBatchDepth = 0;
const pendingBusinessStateWrites = new Map<string, unknown>();

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getItem<T>(key: string, fallback: T[]): T[] {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch {
    return fallback;
  }
}

function setItem<T>(key: string, data: T[]): void {
  localStorage.setItem(key, JSON.stringify(data));
  if (businessStateBatchDepth > 0 && key !== KEYS.QUOTE_REQUESTS) {
    pendingBusinessStateWrites.set(key, data);
  } else {
    persistBusinessCollection(key, data);
  }
  // Deferred because some reads migrate data while a component is rendering.
  queueMicrotask(() => window.dispatchEvent(new Event('sdm:data-change')));
}

function withBusinessStateBatch<T>(operation: () => T): T {
  businessStateBatchDepth += 1;
  try {
    return operation();
  } finally {
    businessStateBatchDepth -= 1;
    if (businessStateBatchDepth === 0 && pendingBusinessStateWrites.size > 0) {
      const entries = Array.from(pendingBusinessStateWrites, ([key, data]) => ({ key, data }));
      pendingBusinessStateWrites.clear();
      persistBusinessCollectionsBatch(entries);
    }
  }
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function calculateDays(startDate: string, endDate: string): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(diff, 1);
}

export function calculateEndDateTime(startDate: string, startTime: string, durationHours: number): { endDate: string; endTime: string } {
  const [year, month, day] = startDate.split('-').map(Number);
  const [hours, minutes] = startTime.split(':').map(Number);
  const end = new Date(year, month - 1, day, hours, minutes + durationHours * 60);
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    endDate: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`,
    endTime: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
  };
}

export function calculateOrderTotal(items: OrderItem[], days: number): number {
  return items.reduce((sum, item) => sum + (item.includedAddon ? 0 : item.dailyRate * item.quantity * days), 0);
}

export function calculateOrderDays(order: Pick<Order, 'startDate' | 'endDate' | 'startTime' | 'endTime' | 'rentalHoursPerPeriod'>): number {
  return order.rentalHoursPerPeriod && order.startTime && order.endTime
    ? Math.max(1, Math.ceil(((new Date(`${order.endDate}T${order.endTime}`).getTime() - new Date(`${order.startDate}T${order.startTime}`).getTime()) / 3600000) / order.rentalHoursPerPeriod))
    : calculateDays(order.startDate, order.endDate);
}

export function getOrderReturnDeadline(order: Pick<Order, 'endDate' | 'endTime'>): Date {
  if (!order.endTime) {
    const [year, month, day] = order.endDate.split('-').map(Number);
    return new Date(year, month - 1, day, 23, 59, 59, 999);
  }
  return new Date(`${order.endDate}T${order.endTime}`);
}

export function isOrderReturnOverdue(order: Pick<Order, 'endDate' | 'endTime' | 'deliveryStatus'>, now = new Date()): boolean {
  if (order.deliveryStatus === 'pending') return false;
  const deadline = getOrderReturnDeadline(order);
  return Number.isFinite(deadline.getTime()) && now.getTime() > deadline.getTime();
}

export interface LateReturnChargeEstimate {
  lateHours: number;
  amount: number;
}

export function calculateLateReturnCharge(
  order: Pick<Order, 'type' | 'endDate' | 'endTime' | 'items'>,
  returnedItems: Array<{ gearId: string; quantity: number }>,
  returnedAt = new Date(),
): LateReturnChargeEstimate {
  const deadline = getOrderReturnDeadline(order);
  const lateMilliseconds = returnedAt.getTime() - deadline.getTime();
  if (order.type !== 'rental' || !Number.isFinite(lateMilliseconds) || lateMilliseconds <= 0) {
    return { lateHours: 0, amount: 0 };
  }

  const lateHours = lateMilliseconds / 3600000;
  const unroundedAmount = returnedItems.reduce((sum, returnedItem) => {
    const dailyRate = order.items.find(item => item.gearId === returnedItem.gearId && !item.includedAddon)?.dailyRate || 0;
    return sum + (dailyRate * returnedItem.quantity * lateHours) / 24;
  }, 0);

  return {
    lateHours,
    amount: Math.ceil(unroundedAmount - 1e-9),
  };
}

export function isFutureOrderStart(order: Pick<Order, 'startDate' | 'startTime'>, now = new Date()): boolean {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (order.startDate !== today) return order.startDate > today;
  if (!order.startTime) return false;
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return order.startTime > currentTime;
}

// ─── Gear CRUD ───────────────────────────────────────────────────────────────

export function getGearInventory(): GearItem[] {
  return getItem<GearItem>(KEYS.GEAR, []).map(gear => {
    const images = (gear.images?.length ? gear.images : [gear.image])
      .map(normalizeDriveImageUrl)
      .filter(Boolean);
    return {
      ...gear,
      image: images[0] || '',
      images,
      publiclyVisible: gear.publiclyVisible !== false,
    };
  });
}

export function getAvailableGear(): GearItem[] {
  return getGearInventory().filter(g => g.publiclyVisible !== false && g.available && (g.totalStock - g.currentlyRented) > 0);
}

// ─── Date-based availability ─────────────────────────────────────────────────

/** Warn when a unit has this long, or less, between coming back and going out again. */
export const TURNAROUND_HOURS = 12;

export interface BookingPeriod {
  startDate: string;
  startTime?: string;
  endDate: string;
  endTime?: string;
}

export interface GearBooking {
  order: Order;
  quantity: number;
  start: number;
  end: number;
  /** Past its return time and still not back. */
  overdue: boolean;
  missing: boolean;
}

export interface GearCheck {
  /** Units that can be booked for the whole period. */
  free: number;
  total: number;
  /** Bookings that overlap the period. */
  clashes: GearBooking[];
  /** Late units that are not counted against the period but have not come back. */
  overdue: GearBooking[];
  /** Bookings that end shortly before the period or begin shortly after it. */
  turnarounds: Array<GearBooking & { kind: 'before' | 'after'; gapHours: number }>;
}

function isHandedOver(order: Order, now: Date): boolean {
  return order.deliveryStatus === 'delivered'
    || (order.deliveryStatus !== 'pending' && !isFutureOrderStart(order, now));
}

function unitsOf(items: OrderItem[] | undefined, gearId: string): number {
  return (items || []).filter(item => item.gearId === gearId).reduce((sum, item) => sum + item.quantity, 0);
}

/** What the order book says about one piece of gear. */
function getGearUsage(gear: GearItem, rentals: Order[], now: Date) {
  const bookings: GearBooking[] = [];
  let committed = 0;
  let writtenOff = 0;
  for (const order of rentals) {
    if (order.status === 'returned_pending_payment' || order.status === 'settled') {
      writtenOff += unitsOf(order.missingItems, gear.id);
      continue;
    }
    const outstanding = unitsOf(getOutstandingOrderItems(order), gear.id);
    if (!outstanding) continue;
    committed += outstanding;
    const handedOver = isHandedOver(order, now);
    const start = new Date(`${order.startDate}T${order.startTime || '00:00'}`).getTime();
    const deadline = getOrderReturnDeadline(order).getTime();
    const lost = Math.min(outstanding, unitsOf(order.missingItems, gear.id));
    if (lost) bookings.push({ order, quantity: lost, start, end: Infinity, overdue: false, missing: true });
    // A booking that was never collected stops holding stock once its dates have passed.
    if (outstanding > lost && (handedOver || deadline >= now.getTime())) {
      const overdue = handedOver && deadline < now.getTime();
      // A late unit is still out right now, so it also blocks an immediate pick-up.
      bookings.push({ order, quantity: outstanding - lost, start, end: overdue ? now.getTime() + 60000 : deadline, overdue, missing: false });
    }
  }
  // Units marked as rented on the gear record that no open order accounts for.
  const held = Math.max(0, gear.currentlyRented - committed - writtenOff);
  return { bookings, committed, writtenOff, held };
}

/** Availability of any gear for any period. Pass the order being edited so it does not clash with itself. */
export function createAvailabilityChecker(excludeOrderId?: string, now = new Date()) {
  const rentals = getOrders().filter(order => order.type === 'rental');
  const inventory = new Map(getGearInventory().map(gear => [gear.id, gear]));

  return (gearId: string, period: BookingPeriod | null): GearCheck => {
    const gear = inventory.get(gearId);
    if (!gear) return { free: 0, total: 0, clashes: [], overdue: [], turnarounds: [] };
    const usage = getGearUsage(gear, rentals, now);
    const usable = Math.max(0, gear.totalStock - usage.held - usage.writtenOff);
    if (!period) return { free: usable, total: gear.totalStock, clashes: [], overdue: [], turnarounds: [] };

    const start = new Date(`${period.startDate}T${period.startTime || '00:00'}`).getTime();
    const end = getOrderReturnDeadline(period).getTime();
    const others = usage.bookings.filter(booking => booking.order.id !== excludeOrderId);
    const clashes = others.filter(booking => booking.start < end && booking.end > start);
    // The busiest moment of the period is at its start or when another booking begins.
    const moments = [start, ...clashes.map(booking => booking.start).filter(value => value > start)];
    const peak = Math.max(0, ...moments.map(moment => clashes
      .filter(booking => booking.start <= moment && booking.end > moment)
      .reduce((sum, booking) => sum + booking.quantity, 0)));
    const limit = TURNAROUND_HOURS * 3600000;
    const turnarounds: GearCheck['turnarounds'] = [];
    for (const booking of others) {
      if (booking.missing || booking.overdue) continue;
      if (booking.end <= start && start - booking.end <= limit) {
        turnarounds.push({ ...booking, kind: 'before', gapHours: (start - booking.end) / 3600000 });
      } else if (booking.start >= end && booking.start - end <= limit) {
        turnarounds.push({ ...booking, kind: 'after', gapHours: (booking.start - end) / 3600000 });
      }
    }
    return {
      free: Math.max(0, usable - peak),
      total: gear.totalStock,
      clashes,
      overdue: others.filter(booking => booking.overdue && !clashes.includes(booking)),
      turnarounds,
    };
  };
}

export function getGearInventoryBreakdown(): GearInventoryBreakdown[] {
  const now = new Date();
  const today = getOrderPaymentDateKey(now.toISOString());
  const rentals = getOrders().filter(order => order.type === 'rental');

  return getGearInventory().map(gear => {
    const usage = getGearUsage(gear, rentals, now);
    let out = usage.held;
    let blocked = 0;
    let upcoming = 0;
    let missing = 0;

    rentals.forEach(order => {
      missing += unitsOf(order.missingItems, gear.id);
      if (order.status === 'returned_pending_payment' || order.status === 'settled') return;
      const quantity = unitsOf(getOutstandingOrderItems(order), gear.id);
      if (isHandedOver(order, now)) out += quantity;
      else if (order.startDate > today) upcoming += quantity;
      else if (getOrderReturnDeadline(order).getTime() >= now.getTime()) blocked += quantity;
    });

    return {
      gear,
      available: Math.max(0, gear.totalStock - out - blocked - usage.writtenOff),
      out,
      blocked,
      upcoming,
      missing,
    };
  });
}

export function addGearItem(item: Omit<GearItem, 'id'>): GearItem {
  const gear = { ...item, id: generateId() };
  const all = getGearInventory();
  all.push(gear);
  setItem(KEYS.GEAR, all);
  return gear;
}

export function updateGearItem(id: string, updates: Partial<GearItem>): GearItem | null {
  const all = getGearInventory();
  const idx = all.findIndex(g => g.id === id);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], ...updates };
  setItem(KEYS.GEAR, all);
  return all[idx];
}

export function deleteGearItem(id: string): boolean {
  const all = getGearInventory();
  const filtered = all.filter(g => g.id !== id);
  if (filtered.length === all.length) return false;
  setItem(KEYS.GEAR, filtered);
  return true;
}

/** Increase currentlyRented count for items when order is created */
function rentOutItems(items: OrderItem[]): void {
  const all = getGearInventory();
  items.forEach(orderItem => {
    const idx = all.findIndex(g => g.id === orderItem.gearId);
    if (idx !== -1) {
      all[idx].currentlyRented += orderItem.quantity;
    }
  });
  setItem(KEYS.GEAR, all);
}

/** Decrease currentlyRented count when items are returned */
function returnItems(items: OrderItem[]): void {
  const all = getGearInventory();
  items.forEach(orderItem => {
    const idx = all.findIndex(g => g.id === orderItem.gearId);
    if (idx !== -1) {
      all[idx].currentlyRented = Math.max(0, all[idx].currentlyRented - orderItem.quantity);
      if (all[idx].currentlyRented < all[idx].totalStock) {
        all[idx].available = true;
      }
    }
  });
  setItem(KEYS.GEAR, all);
}

// ─── Orders CRUD ─────────────────────────────────────────────────────────────

export function getOrders(): Order[] {
  const orders = getItem<Order>(KEYS.ORDERS, []);
  let migrated = false;
  for (const order of orders) {
    if (
      order.type === 'rental'
      && order.status === 'active'
      && !order.deliveryStatus
      && isFutureOrderStart(order)
    ) {
      order.deliveryStatus = 'pending';
      migrated = true;
    }
  }
  if (migrated) setItem(KEYS.ORDERS, orders);
  return orders;
}

export function getQuoteRequests(): QuoteRequest[] {
  return getItem<QuoteRequest>(KEYS.QUOTE_REQUESTS, []);
}

function saveQuoteRequest(request: Omit<QuoteRequest, 'id' | 'createdAt' | 'convertedOrderId' | 'status' | 'approvedAt'>): QuoteRequest {
  const newRequest: QuoteRequest = { ...request, status: 'pending', id: generateId(), createdAt: new Date().toISOString() };
  const all = getQuoteRequests();
  all.push(newRequest);
  setItem(KEYS.QUOTE_REQUESTS, all);
  return newRequest;
}

export function addQuoteRequest(request: Omit<QuoteRequest, 'id' | 'createdAt' | 'convertedOrderId' | 'status' | 'approvedAt'>): QuoteRequest {
  return saveQuoteRequest(request);
}

export async function submitPublicQuoteRequest(request: Omit<QuoteRequest, 'id' | 'createdAt' | 'convertedOrderId' | 'status' | 'approvedAt'>): Promise<QuoteRequest> {
  const pendingRequest: QuoteRequest = {
    ...request,
    status: 'pending',
    id: generateId(),
    createdAt: new Date().toISOString(),
  };
  const savedRequest = await submitQuoteRequestToBackend(pendingRequest);
  const all = getQuoteRequests();
  all.push(savedRequest);
  setItem(KEYS.QUOTE_REQUESTS, all);
  return savedRequest;
}

export function markQuoteRequestApproved(id: string): QuoteRequest | null {
  const all = getQuoteRequests();
  const index = all.findIndex(request => request.id === id);
  if (index === -1) return null;
  all[index] = { ...all[index], status: 'approved', approvedAt: new Date().toISOString() };
  setItem(KEYS.QUOTE_REQUESTS, all);
  return all[index];
}

export function closeQuoteRequest(id: string): QuoteRequest | null {
  const all = getQuoteRequests();
  const index = all.findIndex(request => request.id === id);
  if (index === -1 || all[index].convertedOrderId || all[index].status === 'closed') return null;
  all[index] = { ...all[index], status: 'closed', closedAt: new Date().toISOString() };
  setItem(KEYS.QUOTE_REQUESTS, all);
  return all[index];
}

export function getQuotations(): SavedQuotation[] {
  return getItem<SavedQuotation>(KEYS.QUOTATIONS, []);
}

export function saveQuotation(draft: QuotationDraft, id?: string): SavedQuotation {
  const all = getQuotations();
  const now = new Date().toISOString();
  const index = id ? all.findIndex(quotation => quotation.id === id) : -1;
  const quotation: SavedQuotation = index >= 0
    ? { ...all[index], ...draft, updatedAt: now }
    : { ...draft, id: generateId(), createdAt: now, updatedAt: now };
  if (index >= 0) all[index] = quotation;
  else all.push(quotation);
  setItem(KEYS.QUOTATIONS, all);
  return quotation;
}

export function markQuoteRequestConverted(id: string, orderId: string): QuoteRequest | null {
  const all = getQuoteRequests();
  const index = all.findIndex(request => request.id === id);
  if (index === -1 || all[index].status === 'closed' || all[index].convertedOrderId) return null;
  const convertedAt = new Date().toISOString();
  all[index] = {
    ...all[index],
    status: 'approved',
    approvedAt: all[index].approvedAt || convertedAt,
    convertedOrderId: orderId,
    convertedAt,
  };
  setItem(KEYS.QUOTE_REQUESTS, all);
  return all[index];
}

export function getActiveOrders(): Order[] {
  return getOrders().filter(o =>
    (o.status === 'active' || o.status === 'partially_returned')
    && o.deliveryStatus !== 'pending',
  );
}

export function getPendingDeliveryOrders(): Order[] {
  return getOrders().filter(order =>
    order.type === 'rental'
    && order.status === 'active'
    && order.deliveryStatus === 'pending',
  );
}

export function getOverdueOrders(): Order[] {
  return getOrders().filter(o =>
    o.type === 'rental'
    && (o.status === 'active' || o.status === 'partially_returned' || o.status === 'overdue')
    && o.deliveryStatus !== 'pending'
    && (o.status === 'overdue' || isOrderReturnOverdue(o)),
  );
}

export function getPendingPaymentOrders(): Order[] {
  return getOrders().filter(o => o.status === 'returned_pending_payment' && getOrderBalance(o) > 0);
}

export function getPartiallyReturnedOrders(): Order[] {
  return getOrders().filter(order => order.status === 'partially_returned');
}

export function getSettledOrders(): Order[] {
  return getOrders().filter(o => o.status === 'settled');
}

export function getOutstandingOrderItems(order: Order): OrderItem[] {
  return order.items.flatMap(item => {
    const quantity = item.quantity - (order.returnedItems?.[item.gearId] || 0);
    return quantity > 0 ? [{ ...item, quantity }] : [];
  });
}

export function getOrderAmountPaid(order: Order): number {
  if (typeof order.amountPaid === 'number' && Number.isFinite(order.amountPaid)) {
    return Math.min(Math.max(order.amountPaid, 0), order.totalAmount);
  }
  return order.paymentStatus === 'paid' ? order.totalAmount : 0;
}

export function getOrderBalance(order: Order): number {
  return Math.max(0, order.totalAmount - getOrderAmountPaid(order));
}

export function getOrderPayments(order: Order): OrderPayment[] {
  if (order.paymentHistory?.length) return order.paymentHistory;
  if (order.paymentStatus === 'paid' && order.settledAt) {
    return [{ amount: order.totalAmount, paidAt: order.settledAt }];
  }
  return [];
}

export function getOrderPaymentDateKey(paidAt: string): string {
  const date = new Date(paidAt);
  if (!Number.isFinite(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getLateReturnFees(order: Order): number {
  if (typeof order.lateReturnFees === 'number' && Number.isFinite(order.lateReturnFees)) {
    return Math.max(0, order.lateReturnFees);
  }
  return (order.partialReturns || []).reduce((sum, entry) => sum + Math.max(0, entry.lateReturnCharge || 0), 0);
}

export function getExtensionCharges(order: Order): number {
  return (order.extensions || []).reduce((sum, entry) => sum + Math.max(0, entry.amount || 0), 0);
}

export function getDamageCharges(order: Order): number {
  return Math.max(0, order.damageCharges || 0);
}

/** Extra hire periods, at each item's agreed rate, from the current return time to the new one. */
export function estimateExtension(order: Order, items: OrderItem[], endDate: string, endTime?: string): { periods: number; amount: number } {
  const hours = (getOrderReturnDeadline({ endDate, endTime }).getTime() - getOrderReturnDeadline(order).getTime()) / 3600000;
  if (!(hours > 0.02)) return { periods: 0, amount: 0 };
  const periods = Math.max(1, Math.ceil(hours / (order.rentalHoursPerPeriod || 24) - 0.001));
  return { periods, amount: calculateOrderTotal(items, periods) };
}

export interface ReturnRequest {
  returnedItems: Array<{ gearId: string; quantity: number }>;
  note: string;
  recordMissingItems?: boolean;
  lateReturnCharge?: number;
  lateHours?: number;
  damageCharge?: number;
  damageNote?: string;
  extension?: { endDate: string; endTime?: string; amount: number };
  payment?: number;
}

/** Why the gear still out cannot be extended to this time, or an empty string when it can. */
export function getExtensionProblem(order: Order, items: OrderItem[], endDate: string, endTime?: string): string {
  const deadline = getOrderReturnDeadline({ endDate, endTime }).getTime();
  if (!endDate || !Number.isFinite(deadline)) return 'Choose the new return date.';
  if (deadline <= getOrderReturnDeadline(order).getTime()) return 'The new time must be later than the current return time.';
  if (deadline <= Date.now()) return 'The new return time must be in the future.';
  const check = createAvailabilityChecker(order.id);
  const period = { startDate: order.endDate, startTime: order.endTime || '23:59', endDate, endTime };
  for (const item of items) {
    const { free } = check(item.gearId, period);
    if (item.quantity > free) {
      return `${item.gearName} is booked by another order in that time (${free} of ${item.quantity} free).`;
    }
  }
  return '';
}

/**
 * One return visit: what came back, what happens to the rest, the charges and any payment.
 * Nothing is saved unless the whole request is valid.
 */
export function processReturn(orderId: string, request: ReturnRequest): Order | null {
  return withBusinessStateBatch(() => {
    const order = getOrders().find(candidate => candidate.id === orderId);
    if (!order || order.deliveryStatus === 'pending' || (order.status !== 'active' && order.status !== 'partially_returned')) return null;

    const returning = new Map(request.returnedItems.map(item => [item.gearId, item.quantity]));
    const remaining = getOutstandingOrderItems(order).flatMap(item => {
      const quantity = item.quantity - (returning.get(item.gearId) || 0);
      return quantity > 0 ? [{ ...item, quantity }] : [];
    });
    const { extension } = request;
    if (extension && (
      request.recordMissingItems
      || order.type !== 'rental'
      || !remaining.length
      || !Number.isFinite(extension.amount) || extension.amount < 0
      || getExtensionProblem(order, remaining, extension.endDate, extension.endTime)
    )) return null;

    if (request.returnedItems.length || request.recordMissingItems) {
      const saved = markItemsPartiallyReturned(
        orderId, request.returnedItems, request.note, Boolean(request.recordMissingItems),
        request.lateReturnCharge || 0, request.lateHours || 0,
        { amount: request.damageCharge || 0, note: request.damageNote || '' },
      );
      if (!saved) return null;
    } else if (!extension) {
      return null;
    }

    if (extension) {
      const all = getOrders();
      const current = all.find(candidate => candidate.id === orderId)!;
      const { periods } = estimateExtension(current, remaining, extension.endDate, extension.endTime);
      current.extensions = [...(current.extensions || []), {
        extendedAt: new Date().toISOString(),
        previousEndDate: current.endDate,
        previousEndTime: current.endTime,
        endDate: extension.endDate,
        endTime: extension.endTime,
        items: remaining,
        periods,
        amount: extension.amount,
      }];
      current.endDate = extension.endDate;
      current.endTime = extension.endTime;
      const amountPaid = getOrderAmountPaid(current);
      current.totalAmount += extension.amount;
      current.amountPaid = amountPaid;
      current.paymentStatus = amountPaid >= current.totalAmount ? 'paid' : amountPaid > 0 ? 'partial' : 'pending';
      current.notes = [current.notes, `Extended to ${extension.endDate}${extension.endTime ? ` ${extension.endTime}` : ''}.`].filter(Boolean).join('\n');
      setItem(KEYS.ORDERS, all);
    }

    if (request.payment && request.payment > 0) recordOrderPayment(orderId, request.payment);
    return getOrders().find(candidate => candidate.id === orderId) || null;
  });
}

/** Create order — future rentals are reserved until marked delivered */
export function createOrder(order: Omit<Order, 'id' | 'createdAt' | 'status' | 'paymentStatus' | 'totalAmount' | 'days'>): Order {
  return withBusinessStateBatch(() => {
    const days = calculateOrderDays(order);
    const subtotal = calculateOrderTotal(order.items, days);
    const discountAmount = Math.min(Math.max(0, order.discountAmount || 0), subtotal);
    const totalAmount = subtotal - discountAmount;
    const amountPaid = Math.min(Math.max(0, Number.isFinite(order.amountPaid) ? order.amountPaid || 0 : 0), totalAmount);
    const now = new Date().toISOString();
    const deliveryPending = order.type === 'rental' && isFutureOrderStart(order);
    const newOrder: Order = {
      ...order,
      id: generateId(),
      createdAt: now,
      status: 'active',
      ...(order.type === 'rental' ? {
        deliveryStatus: deliveryPending ? 'pending' as const : 'delivered' as const,
        deliveredAt: deliveryPending ? undefined : now,
      } : {}),
      paymentStatus: amountPaid >= totalAmount ? 'paid' : amountPaid > 0 ? 'partial' : 'pending',
      amountPaid,
      paymentHistory: amountPaid > 0 ? [{ amount: amountPaid, paidAt: new Date().toISOString() }] : [],
      discountAmount,
      totalAmount,
      days,
    };
    const all = getOrders();
    all.push(newOrder);
    setItem(KEYS.ORDERS, all);
    if (order.type === 'rental') {
      rentOutItems(order.items);
    }
    return newOrder;
  });
}

export function markOrderDelivered(orderId: string, deliveredAt = new Date()): Order | null {
  return withBusinessStateBatch(() => {
    const all = getOrders();
    const index = all.findIndex(order => order.id === orderId);
    if (index === -1) return null;
    const order = all[index];
    if (
      order.type !== 'rental'
      || order.status !== 'active'
      || order.deliveryStatus !== 'pending'
      || isFutureOrderStart(order, deliveredAt)
    ) return null;
    order.deliveryStatus = 'delivered';
    order.deliveredAt = deliveredAt.toISOString();
    setItem(KEYS.ORDERS, all);
    return order;
  });
}

export function isOrderEditable(order: Order): boolean {
  return order.status === 'active'
    && !order.returnedAt
    && !(order.partialReturns?.length)
    && !(order.extensions?.length)
    && !(order.missingItems?.length)
    && !Object.values(order.returnedItems || {}).some(quantity => quantity > 0);
}

type OrderEditInput = Pick<Order,
  | 'type'
  | 'customerName'
  | 'customerPhone'
  | 'customerEmail'
  | 'additionalPhoneNumbers'
  | 'additionalEmailAddresses'
  | 'customerDocuments'
  | 'customerAadhaar'
  | 'customerPan'
  | 'items'
  | 'eventType'
  | 'eventDetails'
  | 'squadDetails'
  | 'equipmentDetails'
  | 'startDate'
  | 'startTime'
  | 'endDate'
  | 'endTime'
  | 'notes'
  | 'discountAmount'
  | 'rentalHoursPerPeriod'
  | 'venue'
  | 'squad'
>;

export function updateOrder(orderId: string, updates: OrderEditInput): Order | null {
  return withBusinessStateBatch(() => {
    const all = getOrders();
    const index = all.findIndex(order => order.id === orderId);
    if (index === -1) return null;
    const current = all[index];
    if (!isOrderEditable(current)) return null;

    const currentQuantities = new Map<string, number>();
    if (current.type === 'rental') {
      current.items.forEach(item => currentQuantities.set(item.gearId, (currentQuantities.get(item.gearId) || 0) + item.quantity));
    }
    if (updates.type === 'rental') {
      const requestedQuantities = new Map<string, number>();
      for (const item of updates.items) {
        if (!Number.isInteger(item.quantity) || item.quantity < 1) {
          return null;
        }
        requestedQuantities.set(item.gearId, (requestedQuantities.get(item.gearId) || 0) + item.quantity);
      }
      const check = createAvailabilityChecker(current.id);
      const sameDates = current.type === 'rental'
        && current.startDate === updates.startDate && current.startTime === updates.startTime
        && current.endDate === updates.endDate && current.endTime === updates.endTime;
      for (const [gearId, quantity] of requestedQuantities) {
        // Keeping what the order already holds never needs a new check.
        if (sameDates && quantity <= (currentQuantities.get(gearId) || 0)) continue;
        if (quantity > check(gearId, updates).free) return null;
      }
    }

    const days = calculateOrderDays({ ...current, ...updates });
    const subtotal = calculateOrderTotal(updates.items, days);
    const discountAmount = Math.min(Math.max(0, updates.discountAmount || 0), subtotal);
    const totalAmount = subtotal - discountAmount;
    const amountPaid = typeof current.amountPaid === 'number'
      ? current.amountPaid
      : getOrderAmountPaid(current);
    const deliveryStatus = updates.type === 'rental'
      ? current.type === 'rental'
        ? current.deliveryStatus
        : isFutureOrderStart(updates) ? 'pending' : 'delivered'
      : undefined;
    const deliveredAt = updates.type === 'rental'
      ? current.type === 'rental'
        ? current.deliveredAt
        : deliveryStatus === 'delivered' ? new Date().toISOString() : undefined
      : undefined;
    const updated: Order = {
      ...current,
      ...updates,
      deliveryStatus,
      deliveredAt,
      days,
      discountAmount,
      totalAmount,
      amountPaid,
      paymentStatus: amountPaid >= totalAmount ? 'paid' : amountPaid > 0 ? 'partial' : 'pending',
    };

    if (current.type === 'rental' && updates.type === 'rental') {
      returnItems(getOutstandingOrderItems(current));
      rentOutItems(updates.items);
    } else if (current.type === 'rental') {
      returnItems(getOutstandingOrderItems(current));
    } else if (updates.type === 'rental') {
      rentOutItems(updates.items);
    }

    all[index] = updated;
    setItem(KEYS.ORDERS, all);
    return updated;
  });
}

function patchOrder(orderId: string, changes: Partial<Order>): Order | null {
  const all = getOrders();
  const index = all.findIndex(order => order.id === orderId);
  if (index === -1) return null;
  all[index] = { ...all[index], ...changes };
  setItem(KEYS.ORDERS, all);
  return all[index];
}

export const setOrderSquad = (orderId: string, squad: SquadMember[]) => patchOrder(orderId, { squad });
export const setOrderBilling = (orderId: string, billing: OrderBilling) => patchOrder(orderId, { billing });
export const setOrderInvoice = (orderId: string, invoice: OrderInvoice) => patchOrder(orderId, { invoice });

export function deleteOrder(orderId: string): boolean {
  return withBusinessStateBatch(() => {
    const all = getOrders();
    const index = all.findIndex(order => order.id === orderId);
    if (index === -1 || all[index].missingItems?.length) return false;
    const [order] = all.splice(index, 1);
    if (
      order.type === 'rental'
      && (order.status === 'active' || order.status === 'partially_returned')
    ) {
      returnItems(getOutstandingOrderItems(order));
    }
    setItem(KEYS.ORDERS, all);
    return true;
  });
}

/** Mark items as received back — moves to returned_pending_payment */
export function markItemsReturned(orderId: string): Order | null {
  return withBusinessStateBatch(() => {
    const all = getOrders();
    const idx = all.findIndex(o => o.id === orderId);
    if (
      idx === -1
      || all[idx].deliveryStatus === 'pending'
      || (all[idx].status !== 'active' && all[idx].status !== 'partially_returned')
    ) return null;
    const outstandingItems = getOutstandingOrderItems(all[idx]);
    if (outstandingItems.length === 0) return null;
    all[idx].status = 'returned_pending_payment';
    all[idx].returnedAt = new Date().toISOString();
    setItem(KEYS.ORDERS, all);
    if (all[idx].type === 'rental') {
      returnItems(outstandingItems);
    }
    return all[idx];
  });
}

export function markItemsPartiallyReturned(
  orderId: string,
  returnedItems: Array<{ gearId: string; quantity: number }>,
  note: string,
  recordMissingItems = false,
  lateReturnCharge = 0,
  lateHours = 0,
  damage: { amount: number; note: string } = { amount: 0, note: '' },
): Order | null {
  return withBusinessStateBatch(() => {
    const all = getOrders();
    const index = all.findIndex(order => order.id === orderId);
    if (index === -1) return null;
    const order = all[index];
    if (order.deliveryStatus === 'pending' || (order.status !== 'active' && order.status !== 'partially_returned')) return null;

    const existingReturned = order.returnedItems || {};
    const validItems = returnedItems.filter(item => {
      const orderedQuantity = order.items.find(orderItem => orderItem.gearId === item.gearId)?.quantity || 0;
      const remaining = orderedQuantity - (existingReturned[item.gearId] || 0);
      return Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= remaining;
    });
    if (
      validItems.length !== returnedItems.length
      || (!validItems.length && !recordMissingItems)
      || !note.trim()
      || !Number.isFinite(lateReturnCharge)
      || lateReturnCharge < 0
      || !Number.isFinite(lateHours)
      || lateHours < 0
      || (lateReturnCharge > 0 && validItems.length === 0)
      || !Number.isFinite(damage.amount)
      || damage.amount < 0
      || (damage.amount > 0 && validItems.length === 0)
    ) return null;

    const previousLateReturnFees = getLateReturnFees(order);
    const updatedReturned = { ...existingReturned };
    const gearItems: OrderItem[] = validItems.map(item => {
      updatedReturned[item.gearId] = (updatedReturned[item.gearId] || 0) + item.quantity;
      const orderItem = order.items.find(candidate => candidate.gearId === item.gearId)!;
      return { ...orderItem, quantity: item.quantity };
    });
    const outstanding = order.items.some(item => (updatedReturned[item.gearId] || 0) < item.quantity);
    const outstandingItems = order.items.flatMap(item => {
      const quantity = item.quantity - (updatedReturned[item.gearId] || 0);
      return quantity > 0 ? [{ ...item, quantity }] : [];
    });

    order.returnedItems = updatedReturned;
    if (gearItems.length > 0) {
      order.partialReturns = [...(order.partialReturns || []), {
        returnedAt: new Date().toISOString(),
        items: gearItems,
        note: note.trim(),
        ...(lateReturnCharge > 0 ? { lateReturnCharge, lateHours } : {}),
        ...(damage.amount > 0 ? { damageCharge: damage.amount } : {}),
        ...(damage.note.trim() ? { damageNote: damage.note.trim() } : {}),
      }];
    }
    if (lateReturnCharge > 0 || damage.amount > 0) {
      const amountPaid = getOrderAmountPaid(order);
      if (lateReturnCharge > 0) order.lateReturnFees = previousLateReturnFees + lateReturnCharge;
      if (damage.amount > 0) order.damageCharges = getDamageCharges(order) + damage.amount;
      order.totalAmount += lateReturnCharge + damage.amount;
      order.amountPaid = amountPaid;
      order.paymentStatus = amountPaid >= order.totalAmount ? 'paid' : amountPaid > 0 ? 'partial' : 'pending';
    }
    order.notes = [order.notes, `Return update: ${note.trim()}`].filter(Boolean).join('\n');
    order.status = outstanding ? 'partially_returned' : 'returned_pending_payment';
    // Paid in advance: there is nothing left to collect, so the order is complete.
    if (!outstanding && getOrderBalance(order) <= 0) {
      order.status = 'settled';
      order.settledAt = new Date().toISOString();
    }
    if (recordMissingItems && outstanding) {
      order.missingItems = outstandingItems;
      order.missingNote = note.trim();
    } else if (outstanding && order.missingItems?.length) {
      const newlyReturned = new Map(gearItems.map(item => [item.gearId, item.quantity]));
      order.missingItems = order.missingItems.flatMap(item => {
        const quantity = Math.min(
          outstandingItems.find(outstandingItem => outstandingItem.gearId === item.gearId)?.quantity || 0,
          Math.max(0, item.quantity - (newlyReturned.get(item.gearId) || 0)),
        );
        return quantity > 0 ? [{ ...item, quantity }] : [];
      });
      if (order.missingItems.length === 0) order.missingNote = undefined;
    } else if (!outstanding) {
      order.missingItems = [];
      order.missingNote = undefined;
    }
    order.returnedAt = outstanding ? undefined : new Date().toISOString();
    setItem(KEYS.ORDERS, all);
    if (order.type === 'rental') returnItems(gearItems);
    return order;
  });
}

/** Record a payment at any point before an order is completed: advance, part payment or final balance. */
export function recordOrderPayment(orderId: string, amount: number): Order | null {
  const all = getOrders();
  const idx = all.findIndex(o => o.id === orderId);
  if (idx === -1) return null;
  const order = all[idx];
  const balance = getOrderBalance(order);
  const paymentAmount = Math.round(amount * 100) / 100;
  if (
    order.status === 'settled'
    || !Number.isFinite(amount)
    || paymentAmount <= 0
    || paymentAmount > balance + 0.005
  ) return null;

  const paidAt = new Date().toISOString();
  const recordedAmount = Math.min(paymentAmount, balance);
  const remainingBalance = Math.max(0, balance - recordedAmount);
  const isSettled = remainingBalance <= 0.005;
  order.amountPaid = isSettled
    ? order.totalAmount
    : Math.min(order.totalAmount, Math.round((getOrderAmountPaid(order) + recordedAmount) * 100) / 100);
  order.paymentStatus = isSettled ? 'paid' : 'partial';
  order.paymentHistory = [
    ...getOrderPayments(order),
    { amount: recordedAmount, paidAt },
  ];
  // Clearing the balance only completes the order once the gear is back.
  if (isSettled && order.status === 'returned_pending_payment') {
    order.status = 'settled';
    order.settledAt = paidAt;
  }
  setItem(KEYS.ORDERS, all);
  return all[idx];
}

// ─── Updates/Feed CRUD ───────────────────────────────────────────────────────

export function getUpdates(): UpdatePost[] {
  return getItem<UpdatePost>(KEYS.UPDATES, []).map(post => {
    const images = (post.images?.length ? post.images : (post.image ? [post.image] : []))
      .map(normalizeDriveImageUrl)
      .filter(Boolean);
    return {
      ...post,
      image: images[0],
      images,
    };
  });
}

export function getPublishedUpdates(): UpdatePost[] {
  return getUpdates().filter(u => u.published).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addUpdate(post: Omit<UpdatePost, 'id' | 'createdAt'>): UpdatePost {
  const newPost = { ...post, id: generateId(), createdAt: new Date().toISOString() };
  const all = getUpdates();
  all.push(newPost);
  setItem(KEYS.UPDATES, all);
  return newPost;
}

export function updatePost(id: string, updates: Partial<UpdatePost>): UpdatePost | null {
  const all = getUpdates();
  const idx = all.findIndex(u => u.id === id);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], ...updates };
  setItem(KEYS.UPDATES, all);
  return all[idx];
}

export function deleteUpdate(id: string): boolean {
  const all = getUpdates();
  const filtered = all.filter(u => u.id !== id);
  if (filtered.length === all.length) return false;
  setItem(KEYS.UPDATES, filtered);
  return true;
}

// ─── Customer Profiles CRUD ──────────────────────────────────────────────────

export function getCustomerProfiles(): CustomerProfile[] {
  return getItem<CustomerProfile>(KEYS.CUSTOMERS, []);
}

/** Search customers by name prefix (case-insensitive) */
export function searchCustomersByName(query: string): CustomerProfile[] {
  if (!query.trim()) return [];
  const q = query.toLowerCase();
  return getCustomerProfiles().filter(c => c.name.toLowerCase().includes(q)).slice(0, 5);
}

/** Save or update a customer profile. Matches by phone number. */
export function saveCustomerProfile(profile: Omit<CustomerProfile, 'id' | 'lastUpdated'>): CustomerProfile {
  const all = getCustomerProfiles();
  const existingIdx = all.findIndex(c => c.phone === profile.phone);
  const now = new Date().toISOString();
  if (existingIdx !== -1) {
    all[existingIdx] = { ...all[existingIdx], ...profile, lastUpdated: now };
    setItem(KEYS.CUSTOMERS, all);
    return all[existingIdx];
  } else {
    const newProfile: CustomerProfile = { ...profile, id: generateId(), lastUpdated: now };
    all.push(newProfile);
    setItem(KEYS.CUSTOMERS, all);
    return newProfile;
  }
}

export function deleteCustomerProfile(id: string): boolean {
  const all = getCustomerProfiles();
  const filtered = all.filter(c => c.id !== id);
  if (filtered.length === all.length) return false;
  setItem(KEYS.CUSTOMERS, filtered);
  return true;
}

// ─── Partners CRUD ───────────────────────────────────────────────────────────

export function getPartners(): Partner[] {
  return getItem<Partner>(KEYS.PARTNERS, []).sort((a, b) => a.displayOrder - b.displayOrder);
}

export function getActivePartners(): Partner[] {
  return getPartners().filter(p => p.active);
}

export function addPartner(partner: Omit<Partner, 'id'>): Partner {
  const all = getPartners();
  const newPartner: Partner = { ...partner, id: generateId() };
  all.push(newPartner);
  setItem(KEYS.PARTNERS, all);
  return newPartner;
}

export function updatePartner(id: string, updates: Partial<Partner>): Partner | null {
  const all = getPartners();
  const idx = all.findIndex(p => p.id === id);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], ...updates };
  setItem(KEYS.PARTNERS, all);
  return all[idx];
}

export function deletePartner(id: string): boolean {
  const all = getPartners();
  const filtered = all.filter(p => p.id !== id);
  if (filtered.length === all.length) return false;
  setItem(KEYS.PARTNERS, filtered);
  return true;
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export async function adminLogin(email: string, password: string): Promise<{ success: boolean; message?: string }> {
  return signInAdmin(email, password);
}

export function getTechnicians(): Technician[] {
  return getItem<Technician>(KEYS.TECHNICIANS, []).sort((a, b) => a.name.localeCompare(b.name));
}

export function saveTechnician(details: Omit<Technician, 'id' | 'createdAt'>, id?: string): Technician {
  const all = getTechnicians();
  const index = id ? all.findIndex(technician => technician.id === id) : -1;
  const technician: Technician = index >= 0
    ? { ...all[index], ...details }
    : { ...details, id: generateId(), createdAt: new Date().toISOString() };
  if (index >= 0) all[index] = technician;
  else all.push(technician);
  setItem(KEYS.TECHNICIANS, all);
  return technician;
}

/** People already on an event crew are kept (deactivate them instead) so history stays readable. */
export function deleteTechnician(id: string): boolean {
  if (getOrders().some(order => order.squad?.some(member => member.technicianId === id))) return false;
  setItem(KEYS.TECHNICIANS, getTechnicians().filter(technician => technician.id !== id));
  return true;
}

export function isAdminLoggedIn(): boolean {
  return isAdminSessionActive();
}

export async function adminLogout(): Promise<void> {
  await signOutAdmin();
}
