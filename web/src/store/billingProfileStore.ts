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
