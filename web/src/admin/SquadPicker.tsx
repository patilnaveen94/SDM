import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { getTechnicians, SquadMember, Technician } from '../store/dataStore';
import { busyReason, crewCost, EventPeriod, ROLES } from './squad';
import { money } from './ui/kit';
import './squad.css';

interface SquadPickerProps {
  squad: SquadMember[];
  onChange: (squad: SquadMember[]) => void;
  period: EventPeriod | null;
  days: number;
  excludeOrderId?: string;
}

const defaultRole = (technician: Technician) =>
  ROLES.find(role => technician.expertise.some(skill => role.split(' ')[0].toLowerCase() === skill.split(' ')[0].toLowerCase()))
  || 'Production assistant';

/** Choose who works an event, filtered by skill, with clashes shown before booking. */
export const SquadPicker: React.FC<SquadPickerProps> = ({ squad, onChange, period, days, excludeOrderId }) => {
  const [search, setSearch] = useState('');
  const [skill, setSkill] = useState('');
  const technicians = getTechnicians();
  const chosen = new Set(squad.map(member => member.technicianId));
  const skills = Array.from(new Set(technicians.flatMap(technician => technician.expertise))).sort();
  const term = search.trim().toLowerCase();
  const candidates = technicians
    .filter(technician => technician.active && !chosen.has(technician.id)
      && (!skill || technician.expertise.includes(skill))
      && `${technician.name} ${technician.city || ''} ${technician.expertise.join(' ')}`.toLowerCase().includes(term))
    .map(technician => ({ technician, busy: busyReason(technician, period, excludeOrderId) }))
    .sort((a, b) => Number(Boolean(a.busy)) - Number(Boolean(b.busy)));
  const update = (technicianId: string, changes: Partial<SquadMember>) =>
    onChange(squad.map(member => member.technicianId === technicianId ? { ...member, ...changes } : member));

  if (!technicians.length) {
    return <p className="ui-muted">No technicians yet. <Link className="ui-link" to="/admin/technicians">Add your team</Link> to build a squad.</p>;
  }

  return (
    <div className="sq">
      {squad.length > 0 && (
        <ul className="sq-chosen">
          {squad.map(member => {
            const technician = technicians.find(item => item.id === member.technicianId);
            const busy = technician && member.status !== 'declined' ? busyReason(technician, period, excludeOrderId) : '';
            return (
              <li key={member.technicianId}>
                <div className="sq-row">
                  <strong>{member.name}</strong>
                  <button type="button" className="ui-link ui-link-danger" onClick={() => onChange(squad.filter(item => item.technicianId !== member.technicianId))}>Remove</button>
                </div>
                <div className="sq-fields">
                  <label>Role
                    <input list="squad-roles" value={member.role} onChange={event => update(member.technicianId, { role: event.target.value })} />
                  </label>
                  <label>Report by
                    <input type="time" value={member.callTime || ''} onChange={event => update(member.technicianId, { callTime: event.target.value || undefined })} />
                  </label>
                  <label>Pay per day (₹)
                    <input type="number" min={0} value={member.dayRate ?? ''} onChange={event => update(member.technicianId, { dayRate: event.target.value ? Math.max(0, Number(event.target.value)) : undefined })} />
                  </label>
                </div>
                {busy && <p className="sq-busy">⚠ {busy}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {squad.length > 0 && crewCost(squad, days) > 0 && (
        <p className="ui-muted">Estimated crew cost: <strong>{money(crewCost(squad, days))}</strong> (internal, not on the invoice)</p>
      )}
      <datalist id="squad-roles">{ROLES.map(role => <option key={role} value={role} />)}</datalist>

      <input type="search" className="oc-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Find a technician by name, skill or city" aria-label="Find technician" />
      {skills.length > 0 && (
        <div className="oc-chips oc-chips-scroll">
          <button type="button" aria-pressed={!skill} onClick={() => setSkill('')}>All skills</button>
          {skills.map(value => <button key={value} type="button" aria-pressed={skill === value} onClick={() => setSkill(value)}>{value}</button>)}
        </div>
      )}
      <ul className="sq-candidates">
        {candidates.map(({ technician, busy }) => (
          <li key={technician.id}>
            <span className="min-w-0 flex-1">
              <strong>{technician.name}</strong>
              <small>{[technician.expertise.join(', '), technician.dayRate ? `${money(technician.dayRate)}/day` : ''].filter(Boolean).join(' · ')}</small>
              <small className={busy ? 'sq-busy' : 'sq-free'}>{busy || (period?.startDate ? 'Free on these dates' : 'Choose dates to check availability')}</small>
            </span>
            <button
              type="button"
              className="oc-add"
              aria-label={`Add ${technician.name} to squad`}
              onClick={() => onChange([...squad, { technicianId: technician.id, name: technician.name, phone: technician.whatsapp || technician.phone, role: defaultRole(technician), dayRate: technician.dayRate, status: 'assigned' }])}
            >
              {busy ? 'Add anyway' : 'Add'}
            </button>
          </li>
        ))}
        {candidates.length === 0 && <li><span className="ui-muted">No one else matches.</span></li>}
      </ul>
    </div>
  );
};
