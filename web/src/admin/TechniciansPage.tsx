import React, { useState } from 'react';
import { deleteTechnician, getTechnicians, saveTechnician, Technician } from '../store/dataStore';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { whatsAppLink } from './customerDirectory';
import { assignmentsFor, busyReason, EXPERTISE, statusMeta } from './squad';
import { confirmAction, toast } from './ui/feedback';
import { addDays, Avatar, Badge, Drawer, EmptyState, formatDay, money, toDateKey } from './ui/kit';
import './squad.css';

type Draft = Omit<Technician, 'id' | 'createdAt'>;

const emptyDraft: Draft = { name: '', phone: '', whatsapp: '', email: '', city: '', expertise: [], employment: 'freelance', unavailable: [], active: true, notes: '' };

export const TechniciansPage: React.FC = () => {
  const [, setVersion] = useState(0);
  const [search, setSearch] = useState('');
  const [skill, setSkill] = useState('');
  const [freeOn, setFreeOn] = useState('');
  const [editing, setEditing] = useState<{ id?: string; draft: Draft } | null>(null);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');

  const technicians = getTechnicians();
  const today = toDateKey(new Date());
  const refresh = () => setVersion(version => version + 1);
  // Skills typed by the admin become pick-list options for everyone else.
  const allSkills = Array.from(new Set([...EXPERTISE, ...technicians.flatMap(technician => technician.expertise)]));
  const usedSkills = allSkills.filter(value => technicians.some(technician => technician.expertise.includes(value)));
  const term = search.trim().toLowerCase();
  const shown = technicians.filter(technician =>
    (!skill || technician.expertise.includes(skill))
    && (!freeOn || (technician.active && !busyReason(technician, { startDate: freeOn, endDate: freeOn })))
    && `${technician.name} ${technician.phone} ${technician.city || ''} ${technician.expertise.join(' ')}`.toLowerCase().includes(term));

  const open = (technician?: Technician) => {
    setError('');
    setCustom('');
    setEditing(technician ? { id: technician.id, draft: { ...emptyDraft, ...technician } } : { draft: { ...emptyDraft } });
  };
  const change = (changes: Partial<Draft>) => setEditing(current => current && { ...current, draft: { ...current.draft, ...changes } });

  const toggleSkill = (value: string) => {
    const expertise = editing!.draft.expertise;
    change({ expertise: expertise.includes(value) ? expertise.filter(item => item !== value) : [...expertise, value] });
  };
  const addCustom = () => {
    const value = custom.trim().slice(0, 40);
    if (!value) return;
    const existing = allSkills.find(item => item.toLowerCase() === value.toLowerCase()) || value;
    if (!editing!.draft.expertise.includes(existing)) change({ expertise: [...editing!.draft.expertise, existing] });
    setCustom('');
  };

  const save = () => {
    const draft = editing!.draft;
    const digits = draft.phone.replace(/\D/g, '');
    const whatsapp = (draft.whatsapp || '').replace(/\D/g, '');
    if (!draft.name.trim()) return setError('Enter the technician’s name.');
    if (digits.length < 10 || digits.length > 15) return setError('Enter a phone number with at least 10 digits.');
    if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 15)) return setError('The WhatsApp number needs at least 10 digits.');
    if (technicians.some(other => other.id !== editing!.id && other.phone.replace(/\D/g, '').slice(-10) === digits.slice(-10))) return setError('Another technician already has this phone number.');
    if (!draft.expertise.length) return setError('Pick at least one area of expertise.');
    const { id: _id, createdAt: _createdAt, ...details } = draft as Draft & Partial<Technician>;
    saveTechnician({
      ...details,
      name: draft.name.trim(),
      phone: draft.phone.trim(),
      unavailable: (draft.unavailable || []).filter(block => block.from).map(block => ({ ...block, to: block.to && block.to >= block.from ? block.to : block.from })),
    }, editing!.id);
    toast(editing!.id ? 'Technician updated.' : 'Technician added.');
    setEditing(null);
    refresh();
  };

  const remove = async (technician: Technician) => {
    if (!await confirmAction({ title: `Delete ${technician.name}?`, message: 'Their profile will be removed.', confirmLabel: 'Delete', danger: true })) return;
    if (!deleteTechnician(technician.id)) {
      toast(`${technician.name} is on past or upcoming events. Mark them inactive instead.`, 'danger');
      return;
    }
    setEditing(null);
    refresh();
  };

  const blocks = editing?.draft.unavailable || [];
  const setBlock = (index: number, changes: Partial<{ from: string; to: string; reason: string }>) =>
    change({ unavailable: blocks.map((block, position) => position === index ? { ...block, ...changes } : block) });

  return (
    <div>
      <AdminPageHeading
        title="Technicians"
        action={(
          <button type="button" className="admin-button admin-button-primary" onClick={() => open()}>
            <AdminIcon name="plus" className="h-4 w-4" /> Add technician
          </button>
        )}
      />

      <div className="tech-filters">
        <div className="tech-two">
          <label>Search<input className="oc-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, phone, skill or city" /></label>
          <label>Free on<input className="oc-search" type="date" value={freeOn} onChange={event => setFreeOn(event.target.value)} /></label>
        </div>
        {usedSkills.length > 0 && (
          <div className="oc-chips oc-chips-scroll">
            <button type="button" aria-pressed={!skill} onClick={() => setSkill('')}>All skills</button>
            {usedSkills.map(value => <button key={value} type="button" aria-pressed={skill === value} onClick={() => setSkill(value)}>{value}</button>)}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={technicians.length ? 'No technician matches' : 'No technicians yet'}
          hint={technicians.length ? 'Change the filters to see more people.' : 'Add the photographers, videographers and editors you book for events.'}
        />
      ) : (
        <div className="tech-grid">
          {shown.map(technician => {
            const upcoming = assignmentsFor(technician.id).filter(({ order }) => (order.endDate || order.startDate) >= today);
            const next = upcoming[0];
            const busyToday = busyReason(technician, { startDate: today, endDate: today });
            const busyTomorrow = busyReason(technician, { startDate: addDays(today, 1), endDate: addDays(today, 1) });
            return (
              <article key={technician.id} className="tech-card" data-active={technician.active}>
                <header>
                  <Avatar name={technician.name} />
                  <div className="min-w-0 flex-1">
                    <p className="ui-strong">{technician.name}</p>
                    <p className="ui-muted">{[technician.employment === 'in_house' ? 'In-house' : 'Freelance', technician.city, technician.experienceYears ? `${technician.experienceYears} yrs` : ''].filter(Boolean).join(' · ')}</p>
                  </div>
                  <Badge tone={!technician.active ? 'neutral' : busyToday ? 'warning' : 'success'}>{!technician.active ? 'Inactive' : busyToday ? 'Busy today' : busyTomorrow ? 'Busy tomorrow' : 'Free'}</Badge>
                </header>
                <div className="tech-tags">{technician.expertise.map(value => <Badge key={value} tone="info">{value}</Badge>)}</div>
                <p className="ui-muted">
                  {next
                    ? <>Next: {next.order.eventType || 'Event'} on {formatDay(next.order.startDate, { day: 'numeric', month: 'short' })} as {next.member.role} <Badge tone={statusMeta[next.member.status].tone}>{statusMeta[next.member.status].label}</Badge>{upcoming.length > 1 ? ` · ${upcoming.length - 1} more` : ''}</>
                    : 'No upcoming events'}
                </p>
                <div className="sq-actions">
                  <a className="admin-button" href={`tel:${technician.phone}`}>Call</a>
                  <a className="admin-button" href={whatsAppLink(technician.whatsapp || technician.phone)} target="_blank" rel="noreferrer">WhatsApp</a>
                  <button type="button" className="admin-button" onClick={() => open(technician)}>Edit</button>
                  {technician.dayRate ? <span className="ui-muted ml-auto self-center">{money(technician.dayRate)}/day</span> : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <Drawer
          title={editing.id ? 'Edit technician' : 'Add technician'}
          onClose={() => setEditing(null)}
          footer={(
            <>
              {editing.id && <button type="button" className="ui-link ui-link-danger mr-auto" onClick={() => remove(technicians.find(item => item.id === editing.id)!)}>Delete</button>}
              <button type="button" className="admin-button" onClick={() => setEditing(null)}>Cancel</button>
              <button type="button" className="admin-button admin-button-primary" onClick={save}>Save technician</button>
            </>
          )}
        >
          <div className="tech-form">
            {error && <p role="alert" className="ord-bad">{error}</p>}
            <label>Name *<input value={editing.draft.name} onChange={event => change({ name: event.target.value })} /></label>
            <div className="tech-two">
              <label>Phone *<input type="tel" value={editing.draft.phone} onChange={event => change({ phone: event.target.value })} /></label>
              <label>WhatsApp (if different)<input type="tel" value={editing.draft.whatsapp || ''} onChange={event => change({ whatsapp: event.target.value })} /></label>
              <label>Email<input type="email" value={editing.draft.email || ''} onChange={event => change({ email: event.target.value })} /></label>
              <label>City / area<input value={editing.draft.city || ''} onChange={event => change({ city: event.target.value })} /></label>
              <label>Type
                <select value={editing.draft.employment} onChange={event => change({ employment: event.target.value as Draft['employment'] })}>
                  <option value="freelance">Freelance</option>
                  <option value="in_house">In-house</option>
                </select>
              </label>
              <label>Experience (years)<input type="number" min={0} value={editing.draft.experienceYears ?? ''} onChange={event => change({ experienceYears: event.target.value ? Math.max(0, Number(event.target.value)) : undefined })} /></label>
              <label>Pay per day (₹)<input type="number" min={0} value={editing.draft.dayRate ?? ''} onChange={event => change({ dayRate: event.target.value ? Math.max(0, Number(event.target.value)) : undefined })} /></label>
            </div>

            <fieldset>
              <legend className="ui-strong">Expertise *</legend>
              <div className="oc-chips">
                {[...allSkills, ...editing.draft.expertise.filter(value => !allSkills.includes(value))].map(value => (
                  <button key={value} type="button" aria-pressed={editing.draft.expertise.includes(value)} onClick={() => toggleSkill(value)}>{value}</button>
                ))}
              </div>
              <div className="tech-add">
                <input aria-label="Other expertise" placeholder="Type another skill and press Enter" value={custom} onChange={event => setCustom(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addCustom(); } }} />
                <button type="button" className="admin-button" onClick={addCustom}>Add</button>
              </div>
            </fieldset>

            <fieldset>
              <legend className="ui-strong">Unavailable dates</legend>
              {blocks.map((block, index) => (
                <div key={index} className="tech-two mt-2">
                  <label>From<input type="date" value={block.from} onChange={event => setBlock(index, { from: event.target.value })} /></label>
                  <label>To<input type="date" min={block.from || undefined} value={block.to} onChange={event => setBlock(index, { to: event.target.value })} /></label>
                  <label>Reason<input value={block.reason || ''} onChange={event => setBlock(index, { reason: event.target.value })} /></label>
                  <button type="button" className="ui-link ui-link-danger" onClick={() => change({ unavailable: blocks.filter((_, position) => position !== index) })}>Remove</button>
                </div>
              ))}
              <button type="button" className="ui-link mt-2" onClick={() => change({ unavailable: [...blocks, { from: '', to: '' }] })}>+ Add leave or other booking</button>
            </fieldset>

            <label>Internal notes<textarea rows={2} value={editing.draft.notes || ''} onChange={event => change({ notes: event.target.value })} /></label>
            <label className="oc-check"><input type="checkbox" checked={editing.draft.active} onChange={event => change({ active: event.target.checked })} /> Active (can be assigned to events)</label>
          </div>
        </Drawer>
      )}
    </div>
  );
};
