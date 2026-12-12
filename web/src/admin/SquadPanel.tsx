import React, { useState } from 'react';
import { getOrders, Order, setOrderSquad, SquadMember, SquadStatus } from '../store/dataStore';
import { crewCost, sendSquadMessage, squadMessage, SquadMessageKind, statusMeta } from './squad';
import { SquadPicker } from './SquadPicker';
import { confirmAction, toast } from './ui/feedback';
import { Badge, money } from './ui/kit';
import './squad.css';

/** Crew of a booked event: send messages, record replies, change the team. */
export const SquadPanel: React.FC<{ order: Order; onChanged?: () => void }> = ({ order: given, onChanged }) => {
  const [, setVersion] = useState(0);
  const [draft, setDraft] = useState<SquadMember[] | null>(null);
  const order = getOrders().find(item => item.id === given.id) || given;
  const squad = order.squad || [];
  const closed = order.status === 'settled';

  const save = (next: SquadMember[]) => {
    setOrderSquad(order.id, next);
    setVersion(version => version + 1);
    onChanged?.();
  };
  const update = (technicianId: string, changes: Partial<SquadMember>) =>
    save(squad.map(member => member.technicianId === technicianId ? { ...member, ...changes } : member));

  const send = (member: SquadMember, kind: SquadMessageKind) => {
    sendSquadMessage(member.phone, squadMessage(kind, member, order, squad));
    if (kind === 'assignment') update(member.technicianId, { status: member.status === 'confirmed' ? 'confirmed' : 'notified', notifiedAt: new Date().toISOString() });
  };

  const saveDraft = async () => {
    const next = draft || [];
    // People who were already told about the event should hear that they are off it.
    const dropped = squad.filter(member => member.status !== 'assigned' && member.status !== 'declined' && !next.some(item => item.technicianId === member.technicianId));
    save(next);
    setDraft(null);
    for (const member of dropped) {
      if (await confirmAction({ title: `Tell ${member.name}?`, message: `${member.name} was already informed about this event. Open WhatsApp with a cancellation message?`, confirmLabel: 'Open WhatsApp' })) {
        sendSquadMessage(member.phone, squadMessage('cancelled', member, order, next));
      }
    }
  };

  const copyBrief = async () => {
    const lines = squad.filter(member => member.status !== 'declined').map(member => `${member.role}: ${member.name}, ${member.phone}${member.callTime ? `, report ${member.callTime}` : ''}`);
    try {
      await navigator.clipboard.writeText([`${order.eventType || 'Event'} – ${order.customerName}`, `${order.startDate} ${order.startTime || ''} to ${order.endDate} ${order.endTime || ''}`, order.venue || '', ...lines].filter(Boolean).join('\n'));
      toast('Crew list copied.');
    } catch {
      toast('Could not copy on this device.', 'danger');
    }
  };

  if (draft) {
    return (
      <div className="sq">
        <SquadPicker squad={draft} onChange={setDraft} period={order} days={order.days} excludeOrderId={order.id} />
        <div className="flex gap-2">
          <button type="button" className="admin-button admin-button-primary" onClick={saveDraft}>Save squad</button>
          <button type="button" className="admin-button" onClick={() => setDraft(null)}>Cancel</button>
        </div>
      </div>
    );
  }

  const confirmed = squad.filter(member => member.status === 'confirmed').length;
  return (
    <div className="sq">
      {squad.length === 0 ? <p className="ui-muted">No one is assigned to this event yet.</p> : (
        <>
          <p className="ui-muted">{confirmed} of {squad.length} confirmed{crewCost(squad, order.days) > 0 ? ` · crew cost ${money(crewCost(squad, order.days))}` : ''}</p>
          <ul className="sq-chosen">
            {squad.map(member => (
              <li key={member.technicianId}>
                <div className="sq-row">
                  <span><strong>{member.name}</strong> <span className="ui-muted">{member.role}{member.callTime ? ` · report ${member.callTime}` : ''}</span></span>
                  <Badge tone={statusMeta[member.status].tone}>{statusMeta[member.status].label}</Badge>
                </div>
                <div className="sq-actions">
                  <button type="button" className="admin-button sq-whatsapp" onClick={() => send(member, 'assignment')}>{member.status === 'assigned' ? 'Send WhatsApp' : 'Resend details'}</button>
                  {member.status !== 'assigned' && <button type="button" className="admin-button" onClick={() => send(member, 'reminder')}>Remind</button>}
                  <a className="admin-button" href={`tel:${member.phone}`}>Call</a>
                  <label>
                    <span className="sr-only">Reply from {member.name}</span>
                    <select value={member.status} onChange={event => update(member.technicianId, { status: event.target.value as SquadStatus })}>
                      {(Object.keys(statusMeta) as SquadStatus[]).map(status => <option key={status} value={status}>{statusMeta[status].label}</option>)}
                    </select>
                  </label>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {!closed && <button type="button" className="admin-button admin-button-primary" onClick={() => setDraft(squad)}>{squad.length ? 'Change squad' : 'Assign squad'}</button>}
        {squad.length > 0 && <button type="button" className="admin-button" onClick={copyBrief}>Copy crew list</button>}
      </div>
    </div>
  );
};
