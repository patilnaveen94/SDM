import React from 'react';
import { completedMeta, flagMeta } from './attention';
import { Badge, Drawer } from './ui/kit';

export const StatusGuide: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Drawer title="What the statuses mean" subtitle="An order can have more than one. The most urgent decides its colour." onClose={onClose} wide>
    <ul className="guide-list">
      {[...Object.values(flagMeta), completedMeta].map(status => (
        <li key={status.label}>
          <Badge tone={status.tone}>{status.label}</Badge>
          <p>{status.meaning}</p>
          <small>Next: {status.next}</small>
        </li>
      ))}
    </ul>
    <p className="ui-muted">Money is tracked separately: Unpaid, Part paid or Paid. You can record a payment at any time before the order is completed.</p>
  </Drawer>
);
