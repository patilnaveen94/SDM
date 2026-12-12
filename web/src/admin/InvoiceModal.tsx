import React, { useState } from 'react';
import { calculateOrderTotal, getDamageCharges, getExtensionCharges, getLateReturnFees, getOrderAmountPaid, getOrderBalance, getOrderPayments, getOrders, getOutstandingOrderItems, Order, OrderBilling, setOrderBilling } from '../store/dataStore';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { getBillingProfile } from '../store/billingProfileStore';
import { orderRef } from './activity';
import { amountInWords, GST_STATES, GSTIN_PATTERN, invoiceTerms, issueInvoice, rupees, stateCode, taxBreakdown } from './invoiceData';
import { confirmAction, toast } from './ui/feedback';
import './invoice.css';

interface InvoiceModalProps {
  order: Order;
  onClose: () => void;
}

const date = (value: string) => new Date(value.length === 10 ? `${value}T00:00` : value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const dateTime = (value: string) => new Date(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const itemList = (items: Order['items']) => items.map(item => `${item.gearName} ×${item.quantity}`).join(', ');

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ order: opened, onClose }) => {
  useBodyScrollLock(true);
  const [order, setOrder] = useState(() => getOrders().find(item => item.id === opened.id) || opened);
  const [editing, setEditing] = useState(false);
  const [copy, setCopy] = useState('Original for recipient');
  const profile = getBillingProfile();
  const [draft, setDraft] = useState<OrderBilling>(() => ({
    gstin: order.customerDocuments?.find(document => document.type === 'gstin')?.number || '',
    state: profile.state,
    ...order.billing,
  }));

  const billing = order.billing || {};
  const { gstRate, sac } = invoiceTerms(order);
  const taxed = gstRate > 0;
  const placeOfSupply = billing.state || profile.state;
  const interState = placeOfSupply.trim().toLowerCase() !== profile.state.trim().toLowerCase();
  const tax = taxBreakdown(order.totalAmount, gstRate, interState);
  const title = !order.invoice ? 'PROFORMA INVOICE' : taxed ? 'TAX INVOICE' : 'INVOICE';
  const issuedAt = order.invoice?.issuedAt || new Date().toISOString();
  const due = new Date(issuedAt);
  due.setDate(due.getDate() + (profile.paymentDueDays || 0));
  const reference = orderRef(order);
  const supplier = profile.legalName || profile.businessName;

  const subtotal = calculateOrderTotal(order.items, order.days);
  const discount = order.discountAmount || 0;
  const lateReturnFees = getLateReturnFees(order);
  const extensionCharges = getExtensionCharges(order);
  const damageCharges = getDamageCharges(order);
  const returns = order.partialReturns || [];
  const extensions = order.extensions || [];
  const stillOut = order.type === 'rental' && (order.status === 'partially_returned' || order.status === 'active') && order.deliveryStatus !== 'pending'
    ? getOutstandingOrderItems(order) : [];
  const payments = getOrderPayments(order);
  const amountPaid = getOrderAmountPaid(order);
  const balanceDue = getOrderBalance(order);
  const hireHours = order.rentalHoursPerPeriod || 24;
  const periodUnit = order.rentalHoursPerPeriod ? `× ${hireHours} hr` : order.days === 1 ? 'day' : 'days';
  const paymentLabel = balanceDue <= 0 ? 'Paid in full' : amountPaid > 0 ? 'Partially paid' : 'Payment pending';
  const changedSinceIssue = order.invoice && order.invoice.total !== order.totalAmount;

  const extraRows = [
    ...extensions.map(entry => ({
      key: entry.extendedAt,
      title: `Rental extension to ${date(entry.endDate)}${entry.endTime ? ` ${entry.endTime}` : ''}`,
      detail: `${itemList(entry.items)} · ${entry.periods} extra period${entry.periods === 1 ? '' : 's'}`,
      amount: entry.amount,
    })),
    ...(damageCharges > 0 ? [{ key: 'damage', title: 'Damage charge', detail: returns.map(entry => entry.damageNote).filter(Boolean).join(' · '), amount: damageCharges }] : []),
    ...(lateReturnFees > 0 ? [{ key: 'late', title: 'Late return charge', detail: '', amount: lateReturnFees }] : []),
  ];

  const saveBilling = () => {
    const clean: OrderBilling = {
      company: draft.company?.trim() || undefined,
      gstin: draft.gstin?.trim().toUpperCase() || undefined,
      address: draft.address?.trim() || undefined,
      state: draft.state || undefined,
      poNumber: draft.poNumber?.trim() || undefined,
    };
    if (clean.gstin && !GSTIN_PATTERN.test(clean.gstin)) {
      toast('That GSTIN is not in the 15-character format.', 'danger');
      return;
    }
    const saved = setOrderBilling(order.id, clean);
    if (saved) setOrder({ ...saved });
    setEditing(false);
  };

  const issue = async () => {
    const replacing = order.invoice?.number;
    const accepted = await confirmAction({
      title: replacing ? `Replace invoice ${replacing}?` : 'Issue this invoice?',
      message: replacing
        ? 'A new number is assigned and the document states that it replaces the old one. Send the new copy to the customer and tell your accountant.'
        : 'It gets the next number in your invoice series. Check the customer and billing details first.',
      confirmLabel: replacing ? 'Reissue' : 'Issue invoice',
    });
    if (!accepted) return;
    const saved = issueInvoice(order);
    if (saved) setOrder({ ...saved });
  };

  const print = () => {
    const previous = document.title;
    // Browsers use the page title as the PDF file name.
    document.title = `${order.invoice?.number.replace(/\//g, '-') || `Proforma-${order.id.slice(-6)}`} ${billing.company || order.customerName}`;
    window.print();
    document.title = previous;
  };

  const field = (key: keyof OrderBilling, label: string) => (
    <label>{label}<input value={draft[key] || ''} onChange={event => setDraft({ ...draft, [key]: event.target.value })} /></label>
  );

  return (
    <div className="mobile-document-backdrop invoice-modal-backdrop fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto overscroll-contain bg-obsidian/90 p-2 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div className="w-full max-w-3xl my-2 sm:my-6" onClick={event => event.stopPropagation()}>
        <div className="invoice-actions sticky top-0 z-20 mb-3 flex flex-wrap justify-end gap-2 bg-obsidian/95 py-2 backdrop-blur">
          <button onClick={print} className="px-4 py-2 rounded-lg bg-gold text-obsidian text-sm font-bold">
            Download / Print PDF
          </button>
          <button onClick={onClose} aria-label="Close invoice" className="modal-close-button min-h-10 rounded-lg border-2 px-4 py-2 text-sm font-semibold shadow-lg transition">
            Close
          </button>
        </div>

        <div className="inv-tools">
          <div className="flex flex-wrap items-center gap-2">
            {!order.invoice && <button type="button" className="is-primary" onClick={issue}>Issue invoice</button>}
            {changedSinceIssue && <button type="button" className="is-primary" onClick={issue}>Reissue invoice</button>}
            <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>Company billing details</button>
            <select className="ml-auto" aria-label="Copy type" value={copy} onChange={event => setCopy(event.target.value)}>
              <option>Original for recipient</option>
              <option>Duplicate for supplier</option>
            </select>
          </div>
          {!order.invoice && <p className="inv-note">This is a proforma. It becomes a numbered invoice when you issue it.</p>}
          {changedSinceIssue && <p className="inv-note">The order total changed after {order.invoice!.number} was issued ({rupees(order.invoice!.total)} → {rupees(order.totalAmount)}). Reissue before sending it.</p>}
          {!profile.gstin && <p className="inv-note">No GSTIN is set, so no tax is shown. Add it and the GST rate under Settings &amp; Billing.</p>}
          {profile.gstin && !taxed && !order.invoice && <p className="inv-note">GST rate is 0. Set it under Settings &amp; Billing to print a tax invoice.</p>}
          {editing && (
            <>
              <div className="inv-tools-grid">
                {field('company', 'Company name')}
                {field('gstin', 'Company GSTIN')}
                {field('address', 'Billing address')}
                <label>
                  State (place of supply)
                  <select value={draft.state || ''} onChange={event => setDraft({ ...draft, state: event.target.value })}>
                    {Object.keys(GST_STATES).sort().map(name => <option key={name}>{name}</option>)}
                  </select>
                </label>
                {field('poNumber', 'PO / reference number')}
              </div>
              <div><button type="button" className="is-primary" onClick={saveBilling}>Save details</button></div>
            </>
          )}
        </div>

        <section className="invoice-print inv relative overflow-hidden rounded-xl shadow-2xl">
          <div className="document-brand-watermark" aria-hidden="true">
            <span className="brand-logo-crop rounded-2xl">
              <img src={profile.invoiceLogoUrl || '/sdm-productions-logo.png'} alt="" className="h-full w-full object-cover" />
            </span>
          </div>
          <div className="inv-accent" />
          <div className="inv-body">
            <header className="inv-head">
              <div className="inv-seller">
                <span className="brand-logo-crop h-12 w-14 flex-none rounded-lg border border-gray-200">
                  <img src={profile.invoiceLogoUrl || '/sdm-productions-logo.png'} alt={`${profile.businessName} logo`} className="h-full w-full object-cover" />
                </span>
                <div>
                  <h2>{supplier}</h2>
                  {supplier !== profile.businessName && <p>Trade name: {profile.businessName}</p>}
                  <p>{profile.address}</p>
                  <p>State: {profile.state}{stateCode(profile.state) && ` (code ${stateCode(profile.state)})`}</p>
                  {profile.gstin && <p><strong>GSTIN: {profile.gstin}</strong></p>}
                  {profile.pan && <p>PAN: {profile.pan}</p>}
                  <p>{[profile.phone, profile.email].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              <div className="inv-title">
                <h1>{title}</h1>
                <p className="inv-copy">{order.invoice ? copy : 'Not a tax document'}</p>
                <dl className="inv-meta">
                  <dt>{order.invoice ? 'Invoice no.' : 'Reference'}</dt><dd>{order.invoice?.number || reference}</dd>
                  <dt>Date</dt><dd>{date(issuedAt)}</dd>
                  <dt>Due date</dt><dd>{date(due.toISOString())}</dd>
                  {order.invoice && <><dt>Order ref.</dt><dd>{reference}</dd></>}
                  {billing.poNumber && <><dt>PO no.</dt><dd>{billing.poNumber}</dd></>}
                </dl>
              </div>
            </header>
            {order.invoice?.supersedes && <p className="mt-2">Replaces invoice {order.invoice.supersedes.join(', ')}.</p>}

            <div className="inv-parties">
              <div>
                <p className="inv-label">Bill to</p>
                <p><strong>{billing.company || order.customerName}</strong></p>
                {billing.company && <p>Attn: {order.customerName}</p>}
                {billing.address && <p>{billing.address}</p>}
                <p>{[order.customerPhone, ...(order.additionalPhoneNumbers || [])].filter(Boolean).join(', ')}</p>
                <p>{[order.customerEmail, ...(order.additionalEmailAddresses || [])].filter(Boolean).join(', ')}</p>
                {billing.gstin && <p><strong>GSTIN: {billing.gstin}</strong></p>}
              </div>
              <div>
                <p className="inv-label">Service details</p>
                <p><strong>{order.type === 'rental' ? 'Rental of camera equipment' : `Event coverage${order.eventType ? ` · ${order.eventType}` : ''}`}</strong></p>
                {order.venue && <p>Venue: {order.venue}</p>}
                <p>From {date(order.startDate)} {order.startTime}</p>
                <p>To {date(order.endDate)} {order.endTime}</p>
                <p>Duration: {order.days} {order.rentalHoursPerPeriod ? `hire period${order.days === 1 ? '' : 's'} of ${hireHours} hours` : periodUnit}</p>
                <p>Place of supply: {placeOfSupply}{stateCode(placeOfSupply) && ` (${stateCode(placeOfSupply)})`}</p>
              </div>
            </div>

            <div className="inv-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Description</th>
                    {taxed && <th>SAC</th>}
                    <th className="num">Qty</th>
                    <th className="num">Duration</th>
                    <th className="num">Rate</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, index) => (
                    <tr key={`${item.gearId}-${index}`}>
                      <td>{index + 1}</td>
                      <td>{item.gearName}{item.includedAddon && <small>Included with camera</small>}</td>
                      {taxed && <td>{sac}</td>}
                      <td className="num">{item.quantity}</td>
                      <td className="num">{order.days} {periodUnit}</td>
                      <td className="num">{item.includedAddon ? '—' : rupees(item.dailyRate)}</td>
                      <td className="num">{rupees(item.includedAddon ? 0 : item.dailyRate * item.quantity * order.days)}</td>
                    </tr>
                  ))}
                  {extraRows.map((row, index) => (
                    <tr key={row.key}>
                      <td>{order.items.length + index + 1}</td>
                      <td>{row.title}{row.detail && <small>{row.detail}</small>}</td>
                      {taxed && <td>{sac}</td>}
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num">{rupees(row.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="inv-sum">
              <div>
                <p className="inv-label">Amount in words</p>
                <p className="inv-words">{amountInWords(order.totalAmount)}</p>
                <p className="mt-2">Payment status: <strong>{paymentLabel}</strong></p>
                {taxed && <p>Rates and amounts include GST at {gstRate}%. Reverse charge: No.</p>}
              </div>
              <dl>
                <div><dt>Subtotal</dt><dd>{rupees(subtotal + extensionCharges + damageCharges + lateReturnFees)}</dd></div>
                {discount > 0 && <div><dt>Discount</dt><dd>− {rupees(discount)}</dd></div>}
                {taxed && (
                  <>
                    <div><dt>Taxable value</dt><dd>{rupees(tax.taxable)}</dd></div>
                    {interState
                      ? <div><dt>IGST @ {gstRate}%</dt><dd>{rupees(tax.igst)}</dd></div>
                      : <><div><dt>CGST @ {gstRate / 2}%</dt><dd>{rupees(tax.cgst)}</dd></div><div><dt>SGST @ {gstRate / 2}%</dt><dd>{rupees(tax.sgst)}</dd></div></>}
                  </>
                )}
                <div className="inv-grand"><dt>Invoice total</dt><dd>{rupees(order.totalAmount)}</dd></div>
                <div><dt>Amount paid</dt><dd>{rupees(amountPaid)}</dd></div>
                <div className={balanceDue > 0 ? 'inv-balance' : undefined}><dt>Balance due</dt><dd>{rupees(balanceDue)}</dd></div>
              </dl>
            </div>

            {payments.length > 0 && (
              <div className="inv-box">
                <p className="inv-label">Payments received</p>
                {payments.map(payment => <p key={payment.paidAt}><span>{dateTime(payment.paidAt)}</span><strong>{rupees(payment.amount)}</strong></p>)}
              </div>
            )}

            {(returns.length > 0 || extensions.length > 0 || stillOut.length > 0) && (
              <div className="inv-box">
                <p className="inv-label">Gear return statement</p>
                {returns.map(entry => <p key={entry.returnedAt}><span><strong>Received {dateTime(entry.returnedAt)}:</strong> {itemList(entry.items)}</span></p>)}
                {stillOut.length > 0 && <p><strong>Still with customer: {itemList(stillOut)} · due {date(order.endDate)} {order.endTime}</strong></p>}
                {order.missingItems && order.missingItems.length > 0 && <p><strong>Reported missing: {itemList(order.missingItems)}</strong></p>}
              </div>
            )}

            {(profile.accountNumber || profile.upiId) && balanceDue > 0 && (
              <div className="inv-box">
                <p className="inv-label">Pay to</p>
                {profile.accountNumber && (
                  <>
                    <p><span>Account name</span><strong>{profile.accountName || supplier}</strong></p>
                    <p><span>Account number</span><strong>{profile.accountNumber}</strong></p>
                    <p><span>IFSC / Bank</span><strong>{[profile.ifsc, profile.bankName].filter(Boolean).join(' · ')}</strong></p>
                  </>
                )}
                {profile.upiId && <p><span>UPI ID</span><strong>{profile.upiId}</strong></p>}
              </div>
            )}

            {order.notes && <p className="mt-3">Notes: {order.notes}</p>}

            <footer className="inv-foot">
              <div>
                {profile.terms.trim() && (
                  <>
                    <p className="inv-label">Terms and conditions</p>
                    <ol>{profile.terms.split('\n').filter(line => line.trim()).map(line => <li key={line}>{line}</li>)}</ol>
                  </>
                )}
              </div>
              <div className="inv-sign">
                <p>For <strong>{supplier}</strong></p>
                <div className="inv-sign-space">
                  <div className="sdm-invoice-seal" role="img" aria-label="Business seal">
                    <svg viewBox="0 0 160 160" aria-hidden="true">
                      <circle cx="80" cy="80" r="73" fill="none" stroke="currentColor" strokeWidth="2" />
                      <circle cx="80" cy="80" r="66" fill="none" stroke="currentColor" strokeWidth="1" />
                      <text className="seal-arc" textAnchor="middle">
                        <textPath href="#sdm-seal-top" startOffset="50%">SDM CAMERA &amp; SOLUTIONS</textPath>
                      </text>
                      <path id="sdm-seal-top" d="M29 80a51 51 0 0 1 102 0" fill="none" />
                      <text x="80" y="77" textAnchor="middle" className="seal-main">SDM</text>
                      <text x="80" y="94" textAnchor="middle" className="seal-sub">OFFICIAL</text>
                      <path d="M45 105h70" stroke="currentColor" strokeWidth="1" />
                      <text x="80" y="120" textAnchor="middle" className="seal-location">BENGALURU · INDIA</text>
                    </svg>
                  </div>
                </div>
                <span className="inv-signatory"><strong>{profile.signatoryName || 'Authorised Signatory'}</strong></span>
                {profile.signatoryName && <span>Authorised Signatory</span>}
              </div>
            </footer>
            <p className="inv-end">This is a computer-generated {order.invoice ? 'invoice' : 'proforma invoice'}. Questions: {[profile.phone, profile.email].filter(Boolean).join(' · ')}</p>
          </div>
        </section>
      </div>
    </div>
  );
};
