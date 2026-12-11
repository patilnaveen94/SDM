import React, { useState } from 'react';
import { getPartners, addPartner, updatePartner, deletePartner, Partner } from '../store/dataStore';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ModalCloseButton } from '../components/ModalCloseButton';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { confirmAction } from './ui/feedback';

const emptyForm: Omit<Partner, 'id'> = {
  name: '',
  logo: '',
  website: '',
  description: '',
  displayOrder: 0,
  active: true,
};

export const PartnersPage: React.FC = () => {
  const [partners, setPartners] = useState(getPartners());
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Partner, 'id'>>(emptyForm);
  useBodyScrollLock(showForm);

  const refresh = () => setPartners(getPartners());

  const openCreate = () => {
    setForm({ ...emptyForm, displayOrder: partners.length });
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (p: Partner) => {
    setForm({ name: p.name, logo: p.logo, website: p.website || '', description: p.description || '', displayOrder: p.displayOrder, active: p.active });
    setEditingId(p.id);
    setShowForm(true);
  };

  const handleSave = () => {
    if (!form.name.trim()) return;
    if (editingId) {
      updatePartner(editingId, form);
    } else {
      addPartner(form);
    }
    refresh();
    setShowForm(false);
  };

  const handleDelete = (id: string) => {
    void confirmAction({ title: 'Remove this partner?', message: 'The logo will no longer appear on the website.', confirmLabel: 'Remove', danger: true })
      .then(accepted => { if (accepted) { deletePartner(id); refresh(); } });
  };

  const toggleActive = (p: Partner) => {
    updatePartner(p.id, { active: !p.active });
    refresh();
  };

  const inputCls = "w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white text-sm focus:border-gold focus:outline-none transition-colors placeholder-gray-500";

  return (
    <div>
      <AdminPageHeading
        title="Associated Partners"
        action={(
          <button onClick={openCreate} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gold px-5 py-3 text-sm font-bold text-obsidian transition hover:bg-gold-light">
            <AdminIcon name="plus" className="h-4 w-4" /> Add partner
          </button>
        )}
      />

      {/* Form Modal */}
      {showForm && (
        <div className="mobile-dialog-backdrop fixed inset-0 z-50 grid place-items-center overflow-hidden overscroll-none bg-obsidian/80 p-2 backdrop-blur-sm sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="partner-form-title" className="mobile-dialog-panel my-0 max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-dark-surface p-4 sm:max-h-[calc(100dvh-2rem)] sm:p-6" onMouseDown={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 id="partner-form-title" className="modal-title text-lg font-bold">{editingId ? 'Edit' : 'Add'} Partner</h2>
              <ModalCloseButton label="Close partner form" onClick={() => setShowForm(false)} />
            </div>
            <div className="space-y-3">
              <input placeholder="Partner / Brand Name *" value={form.name} onChange={e => setForm({...form, name: e.target.value})} className={inputCls} />
              <input placeholder="Logo Image URL" value={form.logo} onChange={e => setForm({...form, logo: e.target.value})} className={inputCls} />
              {form.logo && (
                <div className="p-3 bg-white/5 rounded-xl flex items-center gap-3">
                  <img src={form.logo} alt="logo preview" className="h-10 w-auto object-contain" onError={e => (e.currentTarget.style.display = 'none')} />
                  <span className="text-gray-500 text-xs">Logo preview</span>
                </div>
              )}
              <input placeholder="Website URL (optional)" value={form.website} onChange={e => setForm({...form, website: e.target.value})} className={inputCls} />
              <textarea placeholder="Short description (optional)" value={form.description} onChange={e => setForm({...form, description: e.target.value})} rows={2} className={inputCls + ' resize-none'} />
              <input type="number" placeholder="Display Order" value={form.displayOrder} onChange={e => setForm({...form, displayOrder: Number(e.target.value)})} className={inputCls} />
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input type="checkbox" checked={form.active} onChange={e => setForm({...form, active: e.target.checked})} className="accent-gold" />
                Visible on website
              </label>
            </div>
            <div className="flex flex-col-reverse gap-3 mt-6 sm:flex-row">
              <button onClick={handleSave} disabled={!form.name.trim()} className="flex-1 py-3 rounded-xl bg-gold text-obsidian font-bold text-sm disabled:opacity-40 disabled:cursor-not-allowed">Save</button>
              <button onClick={() => setShowForm(false)} className="flex-1 py-3 rounded-xl border border-white/10 text-gray-400 text-sm">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Partners List */}
      {partners.length === 0 ? (
        <div className="text-center py-20 text-gray-500">
          <p className="text-4xl mb-3">🤝</p>
          <p>No partners added yet.</p>
          <p className="text-xs mt-2 text-gray-600">Add your first associated partner or sponsor.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {partners.map(p => (
            <div key={p.id} className={`admin-record-card rounded-2xl p-5 ${p.active ? '' : 'opacity-50'}`}>
              <div className="flex items-start gap-4">
                {p.logo ? (
                  <img src={p.logo} alt={p.name} className="h-12 w-12 object-contain rounded-xl bg-white/5 p-1 flex-shrink-0" onError={e => (e.currentTarget.style.display = 'none')} />
                ) : (
                  <div className="h-12 w-12 rounded-xl bg-white/5 flex items-center justify-center text-2xl flex-shrink-0">🤝</div>
                )}
                <div className="flex-1 min-w-0">
                  <h3 className="text-white font-semibold text-sm">{p.name}</h3>
                  {p.website && <p className="text-gold text-[11px] mt-0.5 truncate">{p.website}</p>}
                  {p.description && <p className="text-gray-500 text-xs mt-1 line-clamp-2">{p.description}</p>}
                  <p className="text-gray-600 text-[10px] mt-2">Order: {p.displayOrder}</p>
                </div>
              </div>
              <div className="admin-list-actions mt-4 flex gap-2 border-t border-white/5 pt-3">
                <button onClick={() => toggleActive(p)} className={`flex-1 py-2 rounded-lg text-xs font-medium transition-colors ${p.active ? 'bg-green-500/10 text-green-400 hover:bg-green-500/20' : 'bg-white/5 text-gray-500 hover:bg-white/10'}`}>
                  {p.active ? '● Visible' : '○ Hidden'}
                </button>
                <button onClick={() => openEdit(p)} className="flex-1 py-2 rounded-lg bg-white/5 text-gray-300 text-xs hover:bg-white/10 transition-colors">Edit</button>
                <button onClick={() => handleDelete(p.id)} className="px-3 py-2 rounded-lg bg-red-500/5 text-red-400 text-xs hover:bg-red-500/10 transition-colors">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
