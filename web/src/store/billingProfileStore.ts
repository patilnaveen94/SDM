import { businessInfo } from '../assetsConfig';
import { persistBusinessCollection } from './backend';

export interface BillingProfile {
  businessName: string;
  legalName: string;
  gstin: string;
  address: string;
  state: string;
  phone: string;
  whatsapp: string;
  email: string;
  invoiceLogoUrl: string;
  pan: string;
  /** GST percentage already included in prices. 0 means no tax breakdown is printed. */
  gstRate: number;
  rentalSac: string;
  eventSac: string;
  invoicePrefix: string;
  paymentDueDays: number;
  accountName: string;
  accountNumber: string;
  ifsc: string;
  bankName: string;
  upiId: string;
  signatoryName: string;
  terms: string;
  /** Highest invoice sequence used per financial year, so a number is never reused. */
  invoiceCounters?: Record<string, number>;
}

const KEY = 'sdm_billing_profile';

const DEFAULT_PROFILE: BillingProfile = {
  businessName: businessInfo.name,
  legalName: '',
  gstin: '',
  address: businessInfo.address,
  state: 'Karnataka',
  phone: businessInfo.phone,
  whatsapp: businessInfo.whatsapp,
  email: businessInfo.email,
  invoiceLogoUrl: '/sdm-productions-logo.png',
  pan: '',
  gstRate: 0,
  rentalSac: '997329',
  eventSac: '998383',
  invoicePrefix: 'SDM',
  paymentDueDays: 0,
  accountName: '',
  accountNumber: '',
  ifsc: '',
  bankName: '',
  upiId: '',
  signatoryName: '',
  terms: [
    'Payment is due by the due date shown on this invoice.',
    'Equipment remains our property and must be returned in the condition it was handed over.',
    'Loss, damage or late return is chargeable.',
    'Please quote the invoice number with every payment.',
    'Disputes are subject to Bengaluru jurisdiction.',
  ].join('\n'),
};

export function getBillingProfile(): BillingProfile {
  try {
    const saved = localStorage.getItem(KEY);
    return saved ? { ...DEFAULT_PROFILE, ...JSON.parse(saved) } : { ...DEFAULT_PROFILE };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveBillingProfile(profile: BillingProfile): void {
  localStorage.setItem(KEY, JSON.stringify(profile));
  persistBusinessCollection(KEY, profile);
}
