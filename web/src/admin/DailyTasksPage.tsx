import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { getOrderBalance, getOrders, Order } from '../store/dataStore';
import { getActivityFeed, getSchedule } from './activity';
import { ActionCard } from './ActionCard';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { getAttention, orderFlags, URGENT_FLAGS } from './attention';
import { ScheduleList } from './ScheduleList';
import { useDataVersion } from './useDataVersion';
import { useOrderActions } from './useOrderActions';
import { addDays, Card, formatDay, formatTime, fromDateKey, money, Segmented, toDateKey } from './ui/kit';

type Kind = 'handover' | 'return' | 'event' | 'collect';
type Filter = 'all' | Kind;

interface Task {
  id: string;
  kind: Kind;
  time: string;
  order: Order;
  done: boolean;
}

const kindLabel: Record<Kind, string> = { handover: 'Hand over', return: 'Return', event: 'Event', collect: 'Collect' };

function getTasks(orders: Order[], date: string, today: string): Task[] {
  const tasks: Task[] = [];
  const add = (kind: Kind, order: Order, time: string, done: boolean) => tasks.push({ id: `${kind}-${order.id}`, kind, order, time, done });
  orders.forEach(order => {
    const open = order.status === 'active' || order.status === 'partially_returned' || order.status === 'overdue';
    if (order.type === 'event_booking') {
      if (order.startDate <= date && order.endDate >= date) add('event', order, order.startDate === date ? order.startTime || '' : '', date < today);
    } else {
      if (order.startDate === date) add('handover', order, order.startTime || '', order.deliveryStatus !== 'pending');
      if (order.endDate === date && order.deliveryStatus !== 'pending') add('return', order, order.endTime || '', !open);
    }
    if (date === today && order.status === 'returned_pending_payment' && getOrderBalance(order) > 0) add('collect', order, '', false);
  });
  return tasks.sort((a, b) => Number(a.done) - Number(b.done) || (a.time || '99').localeCompare(b.time || '99'));
}

export const DailyTasksPage: React.FC = () => {
  useDataVersion();
  const today = toDateKey(new Date());
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState<Filter>('all');
  const actions = useOrderActions();

  const orders = getOrders();
  const isToday = date === today;
  const tasks = getTasks(orders, date, today);
  // Late and part-returned orders are pinned above the day's agenda, so they are not listed twice.
  const urgent = isToday
    ? getAttention(orders).actionable.filter(item => item.flags.some(flag => URGENT_FLAGS.includes(flag)))
    : [];
  const urgentIds = new Set(urgent.map(item => item.order.id));
  const agenda = tasks.filter(task => !(task.kind === 'return' && !task.done && urgentIds.has(task.order.id)));
  const shown = agenda.filter(task => filter === 'all' || task.kind === filter);

  const done = tasks.filter(task => task.done).length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const collected = getSchedule(orders, date, date).filter(entry => entry.kind === 'payment').reduce((sum, entry) => sum + (entry.amount || 0), 0);
  const toCollect = tasks.filter(task => task.kind === 'collect').reduce((sum, task) => sum + getOrderBalance(task.order), 0);
  const left = (kind: Kind) => tasks.filter(task => task.kind === kind && !task.done).length;

  const weekStart = addDays(date, -((fromDateKey(date).getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const feed = getActivityFeed(orders).filter(event => toDateKey(new Date(event.at)) === date);
  const upcoming = Array.from({ length: 7 }, (_, index) => addDays(date, index + 1))
    .map(day => ({ day, entries: getSchedule(orders, day, day).filter(entry => !entry.done && (entry.kind === 'out' || entry.kind === 'due' || entry.kind === 'event')) }))
    .filter(group => group.entries.length > 0);
  const openFromList = (id: string) => {
    const order = orders.find(candidate => candidate.id === id);
    if (order) actions.view(order);
  };

  return (
    <div>
      <AdminPageHeading
        title="Daily activity"
        subtitle={formatDay(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        action={(
          <Link to="/admin/orders" state={{ newOrder: true }} className="admin-button-primary">
            <AdminIcon name="plus" className="h-4 w-4" /> New order
          </Link>
        )}
      />

      <div className="week-strip">
        <button type="button" className="week-arrow" aria-label="Previous week" onClick={() => setDate(addDays(date, -7))}>‹</button>
        <div className="week-days">
          {week.map(day => {
            const open = getTasks(orders, day, today).filter(task => !task.done && task.kind !== 'collect').length;
            return (
              <button key={day} type="button" className="week-day" aria-pressed={day === date} data-today={day === today} onClick={() => setDate(day)}>
                <span>{formatDay(day, { weekday: 'short' })}</span>
                <strong>{fromDateKey(day).getDate()}</strong>
                <small data-empty={!open}>{open || '·'}</small>
              </button>
            );
          })}
        </div>
        <button type="button" className="week-arrow" aria-label="Next week" onClick={() => setDate(addDays(date, 7))}>›</button>
        <input type="date" value={date} onChange={event => event.target.value && setDate(event.target.value)} aria-label="Jump to date" className="week-jump" />
        {!isToday && <button type="button" className="admin-button" onClick={() => setDate(today)}>Today</button>}
      </div>

      <div className="day-summary">
        <div className="day-ring" role="img" aria-label={`${done} of ${tasks.length} tasks done`}>
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15.9" />
            {progress > 0 && <circle cx="18" cy="18" r="15.9" className="day-ring-value" strokeDasharray={`${progress} 100`} />}
          </svg>
          <strong>{progress}%</strong>
        </div>
        <dl>
          <div><dt>Done</dt><dd>{done} of {tasks.length}</dd></div>
          <div data-tone="primary"><dt>To hand over</dt><dd>{left('handover')}</dd></div>
          <div data-tone="warning"><dt>To receive</dt><dd>{left('return') + (isToday ? urgent.filter(item => item.flags.includes('out') && item.order.endDate !== today).length : 0)}</dd></div>
          <div data-tone="violet"><dt>To collect</dt><dd>{money(toCollect)}</dd></div>
          <div data-tone="success"><dt>Collected</dt><dd>{money(collected)}</dd></div>
        </dl>
      </div>

      <div className="day-grid">
        <div className="min-w-0">
          {urgent.length > 0 && (
            <section className="day-urgent" aria-label="Orders needing attention now">
              <h2><i aria-hidden="true" /> Needs attention now <span>{urgent.length}</span></h2>
              <div className="act-list">
                {urgent.map((item, index) => <ActionCard key={item.order.id} item={item} actions={actions} index={index} />)}
              </div>
            </section>
          )}

          <div className="ui-bar">
            <h2 className="dash-title">{isToday ? "Today's agenda" : 'Agenda'}</h2>
            <Segmented<Filter>
              label="Show"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: agenda.length },
                ...(['handover', 'return', 'collect', 'event'] as Kind[])
                  .filter(kind => agenda.some(task => task.kind === kind))
                  .map(kind => ({ value: kind as Filter, label: kindLabel[kind], count: agenda.filter(task => task.kind === kind).length })),
              ]}
            />
          </div>
          {shown.length === 0 ? (
            <div className="ui-card dash-clear"><span aria-hidden="true">✓</span><p>Nothing scheduled</p><small>Pick another day in the strip above.</small></div>
          ) : (
            <ol className="agenda" key={`${date}-${filter}`}>
              {shown.map((task, index) => (
                <li key={task.id} data-done={task.done}>
                  <div className="agenda-time">
                    <strong>{task.time || 'Any'}</strong>
                    <span>{kindLabel[task.kind]}</span>
                  </div>
                  <ActionCard item={{ order: task.order, flags: orderFlags(task.order) }} actions={actions} index={index} done={task.done} />
                </li>
              ))}
            </ol>
          )}
        </div>

        <aside className="dash-side">
          <Card title="Activity log">
            {feed.length === 0 ? <p className="ui-muted">Nothing recorded on this day.</p> : (
              <ul className="ui-timeline">
                {feed.map(event => (
                  <li key={event.id} data-tone={event.tone}>
                    <button type="button" onClick={() => actions.view(event.order)}>
                      <p>{event.title} · {event.order.customerName}</p>
                      <span>{event.detail}</span>
                      <time dateTime={event.at}>{formatTime(event.at)}</time>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Next 7 days" action={<Link to="/admin/calendar" className="ui-link">Calendar</Link>} flush>
            {upcoming.length === 0 ? <p className="ui-list-empty">Nothing booked in the coming week.</p> : upcoming.map(group => (
              <div key={group.day}>
                <h3 className="ui-group-title">{formatDay(group.day, { weekday: 'long', day: 'numeric', month: 'short' })}</h3>
                <ScheduleList entries={group.entries} onOpen={openFromList} />
              </div>
            ))}
          </Card>
        </aside>
      </div>
      {actions.dialogs}
    </div>
  );
};
