import React, { useState } from 'react';
import { getBillingProfile, saveBillingProfile } from '../store/billingProfileStore';
import { GSTIN_PATTERN } from './invoiceData';
import { uploadPublicMediaImage } from '../store/mediaUpload';
import { AdminPageHeading } from './AdminPageHeading';
import { DataBackupCard } from './DataBackupCard';

export const BillingSettingsPage: React.FC = () => {
  const [profile, setProfile] = useState(getBillingProfile);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const inputCls = 'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white transition-colors focus:border-gold focus:outline-none';

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const updated = {
        ...profile,
        gstin: profile.gstin.trim().toUpperCase(),
        pan: profile.pan.trim().toUpperCase(),
        ifsc: profile.ifsc.trim().toUpperCase(),
        gstRate: Math.min(Math.max(Number(profile.gstRate) || 0, 0), 28),
        paymentDueDays: Math.min(Math.max(Math.round(Number(profile.paymentDueDays) || 0), 0), 365),
        // Keep the latest numbering; an invoice may have been issued while this page was open.
        invoiceCounters: getBillingProfile().invoiceCounters,
      };
      if (updated.gstin && !GSTIN_PATTERN.test(updated.gstin)) throw new Error('GSTIN should be 15 characters, for example 29ABCDE1234F1Z5.');
      saveBillingProfile(updated);
      setProfile(updated);
      setError('');
      setSaved('Billing details saved and will appear on invoices.');
    } catch (saveError) {
      setSaved('');
      setError(saveError instanceof Error ? saveError.message : 'Unable to save billing details.');
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingLogo(true);
    setError('');
    setSaved('');
    try {
      const { url } = await uploadPublicMediaImage(file);
      setProfile(current => ({ ...current, invoiceLogoUrl: url }));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Logo upload failed.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const updateField = (field: Exclude<keyof typeof profile, 'invoiceCounters'>, value: string) => {
    setProfile(current => ({ ...current, [field]: value }));
    setSaved('');
  };

  return (
    <div>
      <AdminPageHeading
        title="Settings &amp; billing"
      />

      {saved && <p role="status" className="mb-4 rounded-xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-300">{saved}</p>}
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      <form onSubmit={handleSave} className="max-w-3xl rounded-2xl border border-white/5 bg-white/[0.03] p-5 sm:p-6">
        <h2 className="mb-1 text-base font-bold text-white">Business identity</h2>
        <p className="mb-5 text-xs leading-5 text-gray-400">These details are printed on invoices. Enter them as registered with your tax advisor.</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs text-gray-400">
            Shop / trade name
            <input required value={profile.businessName} onChange={event => updateField('businessName', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            Legal business name (optional)
            <input value={profile.legalName} onChange={event => updateField('legalName', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            GSTIN
            <input
              value={profile.gstin}
              onChange={event => updateField('gstin', event.target.value.toUpperCase())}
              maxLength={15}
              autoCapitalize="characters"
              className={`${inputCls} mt-1 uppercase`}
              placeholder="15-character GSTIN"
            />
          </label>
          <label className="text-xs text-gray-400">
            State
            <input required value={profile.state} onChange={event => updateField('state', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400 sm:col-span-2">
            Registered business address
            <textarea required value={profile.address} onChange={event => updateField('address', event.target.value)} rows={3} className={`${inputCls} mt-1 resize-y`} />
          </label>
          <label className="text-xs text-gray-400">
            Phone
            <input type="tel" value={profile.phone} onChange={event => updateField('phone', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            WhatsApp
            <input type="tel" value={profile.whatsapp} onChange={event => updateField('whatsapp', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400 sm:col-span-2">
            Billing email
            <input type="email" value={profile.email} onChange={event => updateField('email', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400 sm:col-span-2">
            Invoice logo URL
            <input value={profile.invoiceLogoUrl} onChange={event => updateField('invoiceLogoUrl', event.target.value)} className={`${inputCls} mt-1`} placeholder="https://..." />
            <span className="mt-2 block">Or upload an image from this device (JPG, PNG, WebP, or GIF; up to 10 MB).</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={uploadingLogo}
              onChange={event => {
                void handleLogoUpload(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
              className="mt-2 block w-full text-xs text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-gold/10 file:px-3 file:py-2 file:font-semibold file:text-gold"
            />
            {uploadingLogo && <span className="mt-2 block">Uploading logo…</span>}
          </label>
        </div>

        {profile.invoiceLogoUrl && (
          <img src={profile.invoiceLogoUrl} alt="Invoice logo preview" className="mt-4 h-20 w-28 rounded-lg border border-white/10 bg-white p-2 object-contain" />
        )}

        <h2 className="mb-1 mt-7 text-base font-bold text-white">Tax and numbering</h2>
        <p className="mb-4 text-xs leading-5 text-gray-400">Your prices are treated as including GST: the invoice shows the tax inside each total, and amounts to collect do not change. Confirm the rate and SAC codes with your accountant.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-xs text-gray-400">
            GST rate (%)
            <input type="number" min={0} max={28} step="0.01" value={profile.gstRate} onChange={event => updateField('gstRate', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            SAC for equipment rental
            <input value={profile.rentalSac} onChange={event => updateField('rentalSac', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            SAC for event coverage
            <input value={profile.eventSac} onChange={event => updateField('eventSac', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            PAN
            <input maxLength={10} value={profile.pan} onChange={event => updateField('pan', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            Invoice prefix (up to 4 letters)
            <input maxLength={4} value={profile.invoicePrefix} onChange={event => updateField('invoicePrefix', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            Payment due (days after invoice)
            <input type="number" min={0} max={365} value={profile.paymentDueDays} onChange={event => updateField('paymentDueDays', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
        </div>

        <h2 className="mb-4 mt-7 text-base font-bold text-white">Bank and signatory</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs text-gray-400">
            Account name
            <input value={profile.accountName} onChange={event => updateField('accountName', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            Account number
            <input inputMode="numeric" value={profile.accountNumber} onChange={event => updateField('accountNumber', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            IFSC code
            <input maxLength={11} value={profile.ifsc} onChange={event => updateField('ifsc', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            Bank and branch
            <input value={profile.bankName} onChange={event => updateField('bankName', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            UPI ID
            <input value={profile.upiId} onChange={event => updateField('upiId', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400">
            Authorised signatory name
            <input value={profile.signatoryName} onChange={event => updateField('signatoryName', event.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs text-gray-400 sm:col-span-2">
            Invoice terms (one per line)
            <textarea rows={6} value={profile.terms} onChange={event => updateField('terms', event.target.value)} className={`${inputCls} mt-1 resize-y`} />
          </label>
        </div>

        <button type="submit" disabled={uploadingLogo} className="mt-5 rounded-xl bg-gold px-6 py-3 text-sm font-bold text-obsidian transition-colors hover:bg-gold-light disabled:cursor-wait disabled:opacity-50">
          Save Billing Details
        </button>
      </form>
      <DataBackupCard />
    </div>
  );
};
