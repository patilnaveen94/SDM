import React from 'react';
import { toast } from './ui/feedback';
import { Card, toDateKey } from './ui/kit';

// Matches the size limit the database places on each collection.
const LIMIT_BYTES = 5_000_000;

const COLLECTIONS: Array<[string, string]> = [
  ['sdm_orders', 'Orders'],
  ['sdm_gear_inventory', 'Gear'],
  ['sdm_customer_profiles', 'Customers'],
  ['sdm_quotations', 'Quotations'],
  ['sdm_quote_requests', 'Enquiries'],
  ['sdm_updates', 'Website updates'],
  ['sdm_partners', 'Partners'],
  ['sdm_media_config', 'Website media'],
  ['sdm_billing_profile', 'Billing details'],
  ['sdm_technicians', 'Technicians'],
];

export const DataBackupCard: React.FC = () => {
  const sizes = COLLECTIONS.map(([key, label]) => ({ key, label, bytes: new Blob([localStorage.getItem(key) || '']).size }));

  const download = () => {
    const backup = Object.fromEntries(COLLECTIONS.flatMap(([key]) => {
      const raw = localStorage.getItem(key);
      return raw ? [[key, JSON.parse(raw)]] : [];
    }));
    const url = URL.createObjectURL(new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data: backup }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `sdm-backup-${toDateKey(new Date())}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast('Backup downloaded. It contains customer ID numbers, so store it securely.', 'info');
  };

  return (
    <Card
      title="Data and backup"
      className="mt-5 max-w-3xl"
      action={<button type="button" className="admin-button" onClick={download}>Download backup</button>}
    >
      <p className="ui-muted mb-3 text-xs">Each list below has a 5 MB limit in the database. Saving stops when a list is full.</p>
      <ul className="ui-rows">
        {sizes.map(item => {
          const percent = Math.min(100, (item.bytes / LIMIT_BYTES) * 100);
          return (
            <li key={item.key}>
              <span className="w-32">{item.label}</span>
              <span className="admin-meter flex-1" aria-hidden="true"><span style={{ width: `${percent}%` }} /></span>
              <strong className={percent > 70 ? 'ui-due' : undefined}>{(item.bytes / 1000).toFixed(1)} KB · {percent.toFixed(1)}%</strong>
            </li>
          );
        })}
      </ul>
    </Card>
  );
};
