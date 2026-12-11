import { getCustomerProfiles, getOrderBalance, getOrderPayments, getOrders, Order } from '../store/dataStore';
import { orderFlags } from './attention';
import { Tone } from './ui/kit';

export interface CustomerSummary {
  key: string;
  name: string;
  phone: string;
  email: string;
  orders: Order[];
  billed: number;
  collected: number;
  outstanding: number;
  lastOrderAt: string;
  saved: boolean;
}

/** Saved profiles merged with everyone who appears on an order, matched by phone number. */
export function getCustomerDirectory(): CustomerSummary[] {
  const directory = new Map<string, CustomerSummary>();
  const empty = (key: string, name: string, phone: string, email: string, saved: boolean): CustomerSummary => ({
    key, name, phone, email, saved, orders: [], billed: 0, collected: 0, outstanding: 0, lastOrderAt: '',
  });

  getCustomerProfiles().forEach(profile => {
    const key = profile.phone || profile.id;
    directory.set(key, empty(key, profile.name, profile.phone, profile.email, true));
  });

  getOrders()
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .forEach(order => {
      const key = order.customerPhone || order.customerName.trim().toLowerCase();
      const customer = directory.get(key) || empty(key, order.customerName, order.customerPhone, order.customerEmail, false);
      customer.orders.push(order);
      customer.email = customer.email || order.customerEmail;
      customer.billed += order.totalAmount;
      customer.collected += getOrderPayments(order).reduce((sum, payment) => sum + payment.amount, 0);
      customer.outstanding += getOrderBalance(order);
      if (order.createdAt > customer.lastOrderAt) customer.lastOrderAt = order.createdAt;
      directory.set(key, customer);
    });

  return Array.from(directory.values());
}

export function customerTags(customer: CustomerSummary): Array<{ label: string; tone: Tone }> {
  const tags: Array<{ label: string; tone: Tone }> = [];
  const flags = new Set(customer.orders.flatMap(order => orderFlags(order)));
  if (flags.has('overdue')) tags.push({ label: 'Overdue', tone: 'danger' });
  if (flags.has('partial')) tags.push({ label: 'Part returned', tone: 'orange' });
  if (customer.outstanding > 0) tags.push({ label: 'Balance due', tone: 'violet' });
  if (customer.orders.length === 0) tags.push({ label: 'Lead', tone: 'neutral' });
  else if (customer.orders.length === 1) tags.push({ label: 'New', tone: 'primary' });
  else tags.push({ label: 'Repeat', tone: 'success' });
  return tags;
}

/** wa.me needs a country code; ten-digit numbers are treated as Indian. */
export function whatsAppLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}
