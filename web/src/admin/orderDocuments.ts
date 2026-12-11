import { CustomerDocument, CustomerDocumentType, CustomerProfile, Order } from '../store/dataStore';

export const customerDocumentLabels: Record<CustomerDocumentType, string> = {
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

/** Older records keep Aadhaar and PAN in their own fields. */
function withLegacy(documents: CustomerDocument[], aadhaar?: string, pan?: string): CustomerDocument[] {
  const result = [...documents];
  if (aadhaar && !result.some(document => document.type === 'aadhaar')) result.push({ type: 'aadhaar', number: aadhaar });
  if (pan && !result.some(document => document.type === 'pan')) result.push({ type: 'pan', number: pan });
  return result;
}

export const getProfileDocuments = (profile: CustomerProfile) => withLegacy(profile.documents || [], profile.aadhaar, profile.pan);
export const getOrderDocuments = (order: Order) => withLegacy(order.customerDocuments || [], order.customerAadhaar, order.customerPan);
