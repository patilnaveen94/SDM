import React, { useState } from 'react';
import { addGearItem, getGearInventory, GearItem, updateGearItem } from '../store/dataStore';
import { normalizeDriveImageUrl, uploadPublicMediaImage } from '../store/mediaUpload';
import { CATEGORIES, formatSpec, parseSpec, SpecRow } from './gearMeta';
import { confirmAction, toast } from './ui/feedback';
import { Drawer } from './ui/kit';

export const emptyGear: Omit<GearItem, 'id'> = {
  name: '',
  serialNumber: '',
  category: 'camera',
  brand: '',
  dailyRate: 0,
  description: '',
  specs: [],
  image: '',
  images: [],
  publiclyVisible: true,
  available: true,
  totalStock: 1,
  currentlyRented: 0,
  rentalTier: 'professional',
};

export const GearFormDrawer: React.FC<{
  editingId: string | null;
  initial: Omit<GearItem, 'id'>;
  onClose: () => void;
  onSaved: () => void;
}> = ({ editingId, initial, onClose, onSaved }) => {
  const [form, setForm] = useState(initial);
  const [specs, setSpecs] = useState<SpecRow[]>(initial.specs.length ? initial.specs.map(parseSpec) : [{ name: '', value: '' }]);
  const [images, setImages] = useState<string[]>(initial.images?.length ? initial.images : (initial.image ? [initial.image] : []));
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(false);

  const update = (changes: Partial<GearItem>) => {
    setForm(current => ({ ...current, ...changes }));
    setDirty(true);
  };
  const updateSpec = (index: number, changes: Partial<SpecRow>) => {
    setSpecs(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...changes } : row));
    setDirty(true);
  };

  const close = async () => {
    if (dirty && !await confirmAction({ title: 'Discard changes?', message: 'Your edits to this item have not been saved.', confirmLabel: 'Discard', danger: true })) return;
    onClose();
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError('');
    const failures: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const { url } = await uploadPublicMediaImage(file);
        setImages(current => [...current, url]);
        setDirty(true);
      } catch (uploadError) {
        failures.push(uploadError instanceof Error ? uploadError.message : 'Could not upload an image.');
      }
    }
    if (failures.length) setError(failures.join(' '));
    setUploading(false);
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const serialNumber = form.serialNumber?.trim() || '';
    if (!form.name.trim()) return setError('Enter an item name.');
    if (!Number.isFinite(form.dailyRate) || form.dailyRate < 0) return setError('The daily rate cannot be negative.');
    if (!Number.isInteger(form.totalStock) || form.totalStock < 0) return setError('Total units must be a whole number, zero or more.');
    if (!Number.isInteger(form.currentlyRented) || form.currentlyRented < 0 || form.currentlyRented > form.totalStock) {
      return setError('Units committed must be between 0 and the total units.');
    }
    if (serialNumber && getGearInventory().some(item => item.id !== editingId && item.serialNumber?.trim().toLowerCase() === serialNumber.toLowerCase())) {
      return setError('That serial number is already assigned to another item.');
    }
    const cleanImages = images.map(image => normalizeDriveImageUrl(image.trim())).filter(Boolean);
    const data = {
      ...form,
      name: form.name.trim(),
      brand: form.brand.trim(),
      serialNumber: serialNumber || undefined,
      description: form.description.trim(),
      specs: specs.map(formatSpec).filter(Boolean),
      images: cleanImages,
      image: cleanImages[0] || '',
      publiclyVisible: form.publiclyVisible !== false,
    };
    if (editingId) updateGearItem(editingId, data);
    else addGearItem(data);
    toast(editingId ? 'Gear updated.' : 'Gear added.');
    onSaved();
  };

  return (
    <Drawer
      wide
      title={editingId ? 'Edit gear' : 'Add gear'}
      subtitle="Name, price and stock are used on orders; description and specs also appear on the website."
      onClose={close}
      footer={(
        <>
          <button type="submit" form="gear-form" disabled={uploading} className="admin-button admin-button-primary">Save item</button>
          <button type="button" className="admin-button" onClick={close}>Cancel</button>
        </>
      )}
    >
      <form id="gear-form" onSubmit={save} noValidate>
        {error && <p role="alert" className="ui-error">{error}</p>}

        <fieldset className="ui-section ui-form">
          <legend>Basics</legend>
          <label className="ui-form-wide">Item name<input required value={form.name} onChange={event => update({ name: event.target.value })} /></label>
          <label>Category
            <select value={form.category} onChange={event => update({ category: event.target.value as GearItem['category'] })}>
              {CATEGORIES.map(category => <option key={category.value} value={category.value}>{category.label}</option>)}
            </select>
          </label>
          <label>Brand<input value={form.brand} onChange={event => update({ brand: event.target.value })} /></label>
          <label>Serial number<input value={form.serialNumber || ''} onChange={event => update({ serialNumber: event.target.value })} /></label>
          <label>Rental tier
            <select value={form.rentalTier || 'professional'} onChange={event => update({ rentalTier: event.target.value as GearItem['rentalTier'] })}>
              <option value="professional">Professional</option>
              <option value="hobbyist">Casual hire</option>
            </select>
          </label>
        </fieldset>

        <fieldset className="ui-section ui-form">
          <legend>Description</legend>
          <label className="ui-form-wide">
            What it is, what it is good for, what is in the box
            <textarea rows={5} maxLength={2000} value={form.description} onChange={event => update({ description: event.target.value })} />
            <small>{form.description.length} / 2000</small>
          </label>
        </fieldset>

        <fieldset className="ui-section">
          <legend>Specifications</legend>
          {specs.map((spec, index) => (
            <div key={index} className="ui-spec-row">
              <input aria-label={`Specification ${index + 1} name`} placeholder="Name, e.g. Sensor" value={spec.name} onChange={event => updateSpec(index, { name: event.target.value })} />
              <input aria-label={`Specification ${index + 1} value`} placeholder="Value, e.g. Full frame" value={spec.value} onChange={event => updateSpec(index, { value: event.target.value })} />
              <button type="button" className="admin-icon-button" aria-label={`Remove specification ${index + 1}`} onClick={() => { setSpecs(current => current.filter((_, rowIndex) => rowIndex !== index)); setDirty(true); }}>×</button>
            </div>
          ))}
          <button type="button" className="ui-link" onClick={() => setSpecs(current => [...current, { name: '', value: '' }])}>+ Add specification</button>
        </fieldset>

        <fieldset className="ui-section ui-form">
          <legend>Pricing and stock</legend>
          <label>Daily rate (₹)<input type="number" inputMode="decimal" min="0" value={form.dailyRate || ''} onChange={event => update({ dailyRate: Number(event.target.value) })} /></label>
          <label>Total units<input type="number" inputMode="numeric" min="0" value={form.totalStock} onChange={event => update({ totalStock: Number(event.target.value) })} /></label>
          <label className="ui-form-wide">
            Units committed to orders
            <input type="number" inputMode="numeric" min="0" value={form.currentlyRented} onChange={event => update({ currentlyRented: Number(event.target.value) })} />
            <small>Updated automatically by orders and returns. Change it only to correct a mistake.</small>
          </label>
          <label className="ui-check"><input type="checkbox" checked={form.available} onChange={event => update({ available: event.target.checked })} />Available for rent</label>
          <label className="ui-check"><input type="checkbox" checked={form.publiclyVisible !== false} onChange={event => update({ publiclyVisible: event.target.checked })} />Show on the public website</label>
        </fieldset>

        <fieldset className="ui-section">
          <legend>Photos</legend>
          <label className="ui-upload">
            {uploading ? 'Uploading…' : 'Upload photos'}
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading} onChange={event => { void upload(event.target.files); event.target.value = ''; }} />
          </label>
          {images.map((image, index) => (
            <div key={index} className="ui-image-row">
              {image ? <img src={normalizeDriveImageUrl(image)} alt="" /> : <span />}
              <input type="url" aria-label={`Image ${index + 1} URL`} placeholder="https://… or a public Google Drive link" value={image} onChange={event => { setImages(current => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item)); setDirty(true); }} />
              <button type="button" className="admin-icon-button" aria-label={`Remove image ${index + 1}`} onClick={() => { setImages(current => current.filter((_, itemIndex) => itemIndex !== index)); setDirty(true); }}>×</button>
            </div>
          ))}
          <button type="button" className="ui-link" onClick={() => setImages(current => [...current, ''])}>+ Add image URL</button>
        </fieldset>
      </form>
    </Drawer>
  );
};
