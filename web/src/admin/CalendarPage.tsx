import React, { useState } from 'react';
import { useDataVersion } from './useDataVersion';
import { Link } from 'react-router-dom';
import { getGearInventory, getOrders } from '../store/dataStore';
import { getSchedule, ScheduleEntry, ScheduleKind, scheduleMeta, unitsBookedOn } from './activity';
import { AdminIcon } from './AdminIcon';
import { AdminPageHeading } from './AdminPageHeading';
import { OrderDetailDrawer } from './OrderDetailDrawer';
import { ScheduleList } from './ScheduleList';
import { addDays, Card, EmptyState, formatDay, fromDateKey, Segmented, toDateKey } from './ui/kit';

type CalendarView = 'month' | 'week' | 'availability';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const KINDS: ScheduleKind[] = ['out', 'due', 'overdue', 'event', 'returned', 'payment'];
const AVAILABILITY_DAYS = 14;
const MONTH_CHIPS = 3;

const startOfWeek = (key: string) => addDays(key, -((fromDateKey(key).getDay() + 6) % 7));

export const CalendarPage: React.FC = () => {
  const today = toDateKey(new Date());
  const [view, setView] = useState<CalendarView>('month');
  const [cursor, setCursor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [hidden, setHidden] = useState<ScheduleKind[]>(['payment']);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const [gearSearch, setGearSearch] = useState('');
  const [, setRefresh] = useState(0);

  useDataVersion();
  const orders = getOrders();
  const monthStart = `${cursor.slice(0, 7)}-01`;
  const gridStart = view === 'month' ? startOfWeek(monthStart) : view === 'week' ? startOfWeek(cursor) : cursor;
  const dayCount = view === 'month' ? 42 : view === 'week' ? 7 : AVAILABILITY_DAYS;
  const days = Array.from({ length: dayCount }, (_, index) => addDays(gridStart, index));
  const schedule = getSchedule(orders, days[0], days[days.length - 1]);
  const visible = schedule.filter(entry => !hidden.includes(entry.kind));
  const byDay = new Map<string, ScheduleEntry[]>(days.map(day => [day, []]));
  visible.forEach(entry => byDay.get(entry.date)?.push(entry));
  const priority = (entry: ScheduleEntry) => KINDS.indexOf(entry.kind === 'overdue' ? 'out' : entry.kind) - (entry.kind === 'overdue' ? 1 : 0);
  byDay.forEach(entries => entries.sort((a, b) => priority(a) - priority(b) || a.time.localeCompare(b.time)));
  const selectedEntries = getSchedule(orders, selected, selected).filter(entry => !hidden.includes(entry.kind));

  const move = (direction: number) => {
    if (view === 'month') {
      const date = fromDateKey(monthStart);
      date.setMonth(date.getMonth() + direction);
      setCursor(toDateKey(date));
      setSelected(toDateKey(date));
      return;
    }
    const next = addDays(cursor, direction * (view === 'week' ? 7 : AVAILABILITY_DAYS));
    setCursor(next);
    setSelected(next);
  };

  const title = view === 'month'
    ? formatDay(monthStart, { month: 'long', year: 'numeric' })
    : `${formatDay(days[0], { day: 'numeric', month: 'short' })} – ${formatDay(days[days.length - 1])}`;

  const gear = getGearInventory()
    .filter(item => `${item.name} ${item.brand} ${item.category}`.toLowerCase().includes(gearSearch.trim().toLowerCase()))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const openOrder = orders.find(order => order.id === openOrderId);

  return (
    <div>
      <AdminPageHeading
        title="Calendar"
        subtitle="Handovers, returns, events and gear availability"
        action={(
          <Link to="/admin/orders" state={{ newOrder: true }} className="admin-button-primary">
            <AdminIcon name="plus" className="h-4 w-4" /> New booking
          </Link>
        )}
      />

      <div className="ui-bar">
        <div className="flex items-center gap-1">
          <button type="button" className="admin-button" onClick={() => { setCursor(today); setSelected(today); }}>Today</button>
          <button type="button" className="admin-icon-button" aria-label="Previous period" onClick={() => move(-1)}>‹</button>
          <button type="button" className="admin-icon-button" aria-label="Next period" onClick={() => move(1)}>›</button>
          <h2 className="ui-period" aria-live="polite">{title}</h2>
        </div>
        <Segmented
          label="Calendar view"
          value={view}
          onChange={next => { setView(next); setCursor(selected); }}
          options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'availability', label: 'Availability' }]}
        />
      </div>

      {view !== 'availability' && (
        <div className="admin-chip-row" role="group" aria-label="Show on calendar">
          {KINDS.map(kind => (
            <button
              key={kind}
              type="button"
              aria-pressed={!hidden.includes(kind)}
              onClick={() => setHidden(current => current.includes(kind) ? current.filter(item => item !== kind) : [...current, kind])}
              className="ui-legend"
              data-tone={scheduleMeta[kind].tone}
            >
              {scheduleMeta[kind].label}
            </button>
          ))}
        </div>
      )}

      {view === 'month' && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="ui-month">
            {WEEKDAYS.map(day => <div key={day} className="ui-weekday">{day}</div>)}
            {days.map(day => {
              const entries = byDay.get(day) || [];
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelected(day)}
                  aria-pressed={selected === day}
                  aria-label={`${formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${entries.length} item${entries.length === 1 ? '' : 's'}`}
                  className="ui-day"
                  data-outside={day.slice(0, 7) !== monthStart.slice(0, 7)}
                  data-today={day === today}
                >
                  <span className="ui-day-number">{Number(day.slice(8))}</span>
                  {entries.slice(0, MONTH_CHIPS).map(entry => (
                    <span key={entry.id} className="ui-event" data-tone={scheduleMeta[entry.kind].tone}>
                      {entry.time && <b>{entry.time}</b>} {entry.order.customerName}
                    </span>
                  ))}
                  {entries.length > MONTH_CHIPS && <span className="ui-more">+{entries.length - MONTH_CHIPS} more</span>}
                  <span className="ui-dots" aria-hidden="true">
                    {entries.slice(0, 4).map(entry => <i key={entry.id} data-tone={scheduleMeta[entry.kind].tone} />)}
                  </span>
                </button>
              );
            })}
          </div>
          <Card title={formatDay(selected, { weekday: 'long', day: 'numeric', month: 'long' })} flush>
            <ScheduleList entries={selectedEntries} onOpen={setOpenOrderId} />
          </Card>
        </div>
      )}

      {view === 'week' && (
        <div className="ui-week">
          {days.map(day => (
            <section key={day} className="ui-week-day" data-today={day === today}>
              <h3>{formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' })}<small>{byDay.get(day)?.length || ''}</small></h3>
              <ScheduleList entries={byDay.get(day) || []} onOpen={setOpenOrderId} compact emptyText="Free" />
            </section>
          ))}
        </div>
      )}

      {view === 'availability' && (
        <>
          <div className="admin-toolbar">
            <input type="search" value={gearSearch} onChange={event => setGearSearch(event.target.value)} placeholder="Find gear" aria-label="Find gear" />
          </div>
          {gear.length === 0 ? <div className="ui-card"><EmptyState title="No gear to show" /></div> : (
            <div className="ui-card ui-matrix-wrap">
              <table className="ui-matrix">
                <thead>
                  <tr>
                    <th scope="col">Gear</th>
                    {days.map(day => (
                      <th key={day} scope="col" data-today={day === today}>
                        <span>{formatDay(day, { weekday: 'narrow' })}</span>{Number(day.slice(8))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gear.map(item => (
                    <tr key={item.id}>
                      <th scope="row">{item.name}<small>{item.totalStock} unit{item.totalStock === 1 ? '' : 's'}</small></th>
                      {days.map(day => {
                        const booked = unitsBookedOn(orders, item.id, day);
                        const free = Math.max(0, item.totalStock - booked);
                        const level = booked === 0 ? 'free' : free === 0 ? 'full' : 'part';
                        return (
                          <td key={day} data-level={level} title={`${item.name}, ${formatDay(day)}: ${free} free, ${booked} booked`}>
                            {free}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="ui-muted mt-2 text-xs">Numbers are free units. Green: nothing booked. Amber: partly booked. Red: fully booked.</p>
        </>
      )}

      {openOrder && <OrderDetailDrawer order={openOrder} onClose={() => setOpenOrderId(null)} onChanged={() => setRefresh(value => value + 1)} />}
    </div>
  );
};
