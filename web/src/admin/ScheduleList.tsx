import React from 'react';
import { ScheduleEntry, scheduleMeta } from './activity';
import { Badge } from './ui/kit';

interface ScheduleListProps {
  entries: ScheduleEntry[];
  onOpen: (orderId: string) => void;
  compact?: boolean;
  emptyText?: string;
}

export const ScheduleList: React.FC<ScheduleListProps> = ({ entries, onOpen, compact, emptyText = 'Nothing scheduled.' }) => {
  if (entries.length === 0) return <p className="ui-list-empty">{emptyText}</p>;
  return (
    <ul className="ui-schedule">
      {entries.map(entry => (
        <li key={entry.id}>
          <button type="button" onClick={() => onOpen(entry.order.id)} data-tone={scheduleMeta[entry.kind].tone}>
            <span className="ui-schedule-time">{entry.time || '—'}</span>
            <span className="min-w-0 flex-1">
              <strong>{entry.order.customerName}</strong>
              <span>{entry.detail}</span>
              {compact && <small>{scheduleMeta[entry.kind].label}</small>}
            </span>
            {!compact && <Badge tone={scheduleMeta[entry.kind].tone}>{scheduleMeta[entry.kind].label}</Badge>}
          </button>
        </li>
      ))}
    </ul>
  );
};
