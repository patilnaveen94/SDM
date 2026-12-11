import React, { useState } from 'react';
import { getOrders } from '../store/dataStore';
import { ActionCard } from './ActionCard';
import { AttentionFlag, flagMeta, getAttention } from './attention';
import { useOrderActions } from './useOrderActions';
import { Drawer, EmptyState, money, Segmented } from './ui/kit';

type Filter = 'all' | AttentionFlag;
const BAR_FLAGS: AttentionFlag[] = ['overdue', 'missing', 'noshow', 'toClose', 'partial', 'handover', 'dueToday', 'payment'];

/** Keeps late, part-returned and unpaid orders visible and actionable from every screen. */
export const AttentionBar: React.FC<{ hidden?: boolean }> = ({ hidden }) => {
  const [filter, setFilter] = useState<Filter | null>(null);
  const actions = useOrderActions();
  const attention = getAttention(getOrders());
  const flags = BAR_FLAGS.filter(flag => attention.count[flag] > 0);
  const list = attention.actionable.filter(item => filter === 'all' || (filter && item.flags.includes(filter)));

  return (
    <>
      {!hidden && flags.length > 0 && (
        <div className="attention-bar" role="region" aria-label="Orders needing attention">
          {flags.map(flag => (
            <button key={flag} type="button" className="attention-pill" data-tone={flagMeta[flag].tone} onClick={() => setFilter(flag)}>
              <i aria-hidden="true" />
              <strong>{attention.count[flag]}</strong>
              <span>{flagMeta[flag].label}{flag === 'payment' ? ` · ${money(attention.pendingAmount)}` : ''}</span>
            </button>
          ))}
        </div>
      )}
      {filter && (
        <Drawer title="Needs attention" subtitle="Act here without leaving the page you are on." onClose={() => setFilter(null)} wide>
          <Segmented
            label="Filter"
            value={filter}
            onChange={setFilter}
            options={[{ value: 'all' as Filter, label: 'All', count: attention.actionable.length }, ...flags.map(flag => ({ value: flag as Filter, label: flagMeta[flag].label, count: attention.count[flag] }))]}
          />
          {list.length === 0
            ? <EmptyState title="All clear" hint="Nothing left in this list." />
            : <div className="act-list">{list.map((item, index) => <ActionCard key={item.order.id} item={item} actions={actions} index={index} />)}</div>}
        </Drawer>
      )}
      {actions.dialogs}
    </>
  );
};
