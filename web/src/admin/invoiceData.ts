import { Order, OrderInvoice, getOrders, setOrderInvoice } from '../store/dataStore';
import { BillingProfile, getBillingProfile, saveBillingProfile } from '../store/billingProfileStore';

/** GST state and union territory codes. */
export const GST_STATES: Record<string, string> = {
  'Jammu and Kashmir': '01', 'Himachal Pradesh': '02', Punjab: '03', Chandigarh: '04', Uttarakhand: '05', Haryana: '06',
  Delhi: '07', Rajasthan: '08', 'Uttar Pradesh': '09', Bihar: '10', Sikkim: '11', 'Arunachal Pradesh': '12', Nagaland: '13',
  Manipur: '14', Mizoram: '15', Tripura: '16', Meghalaya: '17', Assam: '18', 'West Bengal': '19', Jharkhand: '20', Odisha: '21',
  Chhattisgarh: '22', 'Madhya Pradesh': '23', Gujarat: '24', 'Dadra and Nagar Haveli and Daman and Diu': '26', Maharashtra: '27',
  Karnataka: '29', Goa: '30', Lakshadweep: '31', Kerala: '32', 'Tamil Nadu': '33', Puducherry: '34',
  'Andaman and Nicobar Islands': '35', Telangana: '36', 'Andhra Pradesh': '37', Ladakh: '38',
};

export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const stateCode = (state: string) =>
  Object.entries(GST_STATES).find(([name]) => name.toLowerCase() === state.trim().toLowerCase())?.[1] || '';

export const rupees = (value: number) =>
  `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function words(value: number): string {
  if (value < 20) return ONES[value];
  if (value < 100) return `${TENS[Math.floor(value / 10)]} ${ONES[value % 10]}`.trim();
  if (value < 1000) return `${ONES[Math.floor(value / 100)]} Hundred ${words(value % 100)}`.trim();
  for (const [size, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']] as const) {
    if (value >= size) return `${words(Math.floor(value / size))} ${name} ${words(value % size)}`.trim();
  }
  return '';
}

export function amountInWords(value: number): string {
  const paise = Math.round(value * 100);
  const whole = Math.floor(paise / 100);
  const fraction = paise % 100;
  return `Rupees ${words(whole) || 'Zero'}${fraction ? ` and ${words(fraction)} Paise` : ''} Only`;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Prices include GST, so the tax is worked back out of the total and the amount payable never changes. */
export function taxBreakdown(total: number, rate: number, interState: boolean) {
  const taxable = round2((total * 100) / (100 + rate));
  const tax = round2(total - taxable);
  const cgst = interState ? 0 : round2(tax / 2);
  return { taxable, tax, cgst, sgst: interState ? 0 : round2(tax - cgst), igst: interState ? tax : 0 };
}

/** Indian financial year, April to March, e.g. 26-27. */
export function financialYear(date: Date): string {
  const start = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${String(start).slice(2)}-${String(start + 1).slice(2)}`;
}

const sacFor = (order: Order, profile: BillingProfile) => order.type === 'rental' ? profile.rentalSac : profile.eventSac;

/** Gives the order the next number in this financial year's series. Reissuing keeps a note of the number it replaces. */
export function issueInvoice(order: Order): Order | null {
  const profile = getBillingProfile();
  const now = new Date();
  const year = financialYear(now);
  // Rule 46 allows 16 characters at most.
  const prefix = (profile.invoicePrefix || 'INV').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'INV';
  const used = getOrders().flatMap(item => item.invoice ? [item.invoice.number, ...(item.invoice.supersedes || [])] : [])
    .filter(number => number.startsWith(`${prefix}/${year}/`))
    .map(number => Number(number.split('/')[2]) || 0);
  const next = Math.max(0, profile.invoiceCounters?.[year] || 0, ...used) + 1;
  const invoice: OrderInvoice = {
    number: `${prefix}/${year}/${String(next).padStart(4, '0')}`,
    issuedAt: now.toISOString(),
    total: order.totalAmount,
    gstRate: profile.gstin ? profile.gstRate : 0,
    sac: sacFor(order, profile),
    ...(order.invoice ? { supersedes: [...(order.invoice.supersedes || []), order.invoice.number] } : {}),
  };
  const saved = setOrderInvoice(order.id, invoice);
  if (saved) saveBillingProfile({ ...profile, invoiceCounters: { ...profile.invoiceCounters, [year]: next } });
  return saved;
}

/** Tax settings for the document: frozen once issued, current settings while it is a proforma. */
export function invoiceTerms(order: Order) {
  const profile = getBillingProfile();
  return order.invoice
    ? { gstRate: order.invoice.gstRate, sac: order.invoice.sac }
    : { gstRate: profile.gstin ? profile.gstRate : 0, sac: sacFor(order, profile) };
}
