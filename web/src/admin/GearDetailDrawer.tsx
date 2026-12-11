import React, { useState } from 'react';
import { GearImageGallery } from '../components/GearImageGallery';
import { GearInventoryBreakdown, GearItem, getOrders } from '../store/dataStore';
import { orderRef, unitsBookedOn } from './activity';
import { orderStage } from './attention';
import { categoryInfo, parseSpec } from './gearMeta';
import { OrderDetailDrawer } from './OrderDetailDrawer';
import { addDays, Badge, Drawer, EmptyState, formatDay, money, Segmented, Stat, toDateKey } from './ui/kit';

type GearTab = 'details' | 'availability' | 'history';

export const GearDetailDrawer: React.FC<{
  gear: GearItem;
  stock?: GearInventoryBreakdown;
  onClose: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}> = ({ gear, stock, onClose, onEdit, onDuplicate, onDelete }) => {
  const [tab, setTab] = useState<GearTab>('details');
  const [imageIndex, setImageIndex] = useState(0);
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const category = categoryInfo(gear.category);
  const orders = getOrders();
  const history = orders
    .filter(order => order.items.some(item => item.gearId === gear.id))
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const grossValue = history.reduce((sum, order) => sum + order.items
    .filter(item => item.gearId === gear.id && !item.includedAddon)
    .reduce((itemSum, item) => itemSum + item.dailyRate * item.quantity * order.days, 0), 0);
  const specs = gear.specs.map(parseSpec);
  const today = toDateKey(new Date());
  const upcoming = Array.from({ length: 30 }, (_, index) => addDays(today, index));
  const openOrder = orders.find(order => order.id === openOrderId);

  return (
    <>
      <Drawer
        wide
        onClose={onClose}
        title={gear.name}
        subtitle={`${gear.brand || 'Unbranded'} · ${category.label}${gear.serialNumber ? ` · S/N ${gear.serialNumber}` : ''}`}
        footer={(
          <>
            <button type="button" className="admin-button admin-button-primary" onClick={onEdit}>Edit</button>
            <button type="button" className="admin-button" onClick={onDuplicate}>Duplicate</button>
            <button type="button" className="admin-button admin-button-danger ml-auto" onClick={onDelete}>Delete</button>
          </>
        )}
      >
        <div data-theme-contrast="true" className="ui-gallery">
          <GearImageGallery
            images={gear.images?.length ? gear.images : (gear.image ? [gear.image] : [])}
            currentIndex={imageIndex}
            label={gear.name}
            onChange={setImageIndex}
            stageClassName="h-52 sm:h-64"
            activeThumbnailClassName="border-blue-400"
            fallback={<div className="absolute inset-0 grid place-items-center text-6xl">{category.emoji}</div>}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="ui-price">{money(gear.dailyRate)}<small> / day</small></span>
          <Badge tone={gear.available ? 'success' : 'danger'}>{gear.available ? 'Listed for rent' : 'Unavailable'}</Badge>
          <Badge tone={gear.publiclyVisible === false ? 'warning' : 'info'}>{gear.publiclyVisible === false ? 'Internal only' : 'On website'}</Badge>
          {gear.rentalTier && <Badge tone="violet">{gear.rentalTier === 'hobbyist' ? 'Casual hire' : 'Professional'}</Badge>}
        </div>

        <div className="ui-stats ui-stats-tight">
          <Stat label="Total units" value={gear.totalStock} />
          <Stat label="Available" value={stock?.available ?? 0} tone="success" />
          <Stat label="Out" value={stock?.out ?? 0} tone="warning" />
          <Stat label="Booked" value={(stock?.blocked ?? 0) + (stock?.upcoming ?? 0)} tone="primary" />
        </div>
        {Boolean(stock?.missing) && <p className="ui-error">{stock?.missing} unit(s) marked missing.</p>}

        <Segmented
          label="Gear sections"
          value={tab}
          onChange={setTab}
          options={[{ value: 'details', label: 'Details' }, { value: 'availability', label: 'Availability' }, { value: 'history', label: 'Rentals', count: history.length }]}
        />

        {tab === 'details' && (
          <>
            <div className="ui-section">
              <h3>Description</h3>
              {gear.description ? <p className="whitespace-pre-line leading-6">{gear.description}</p> : <p className="ui-muted">No description yet. Edit this item to add one.</p>}
            </div>
            <div className="ui-section">
              <h3>Specifications</h3>
              {specs.length === 0 ? <p className="ui-muted">No specifications yet.</p> : (
                <dl className="ui-specs">
                  {specs.map((spec, index) => (
                    <div key={`${spec.name}-${spec.value}-${index}`}>
                      <dt>{spec.name || 'Feature'}</dt>
                      <dd>{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </>
        )}

        {tab === 'availability' && (
          <div className="ui-section">
            <h3>Free units, next 30 days</h3>
            <div className="ui-availability">
              {upcoming.map(day => {
                const booked = unitsBookedOn(orders, gear.id, day);
                const free = Math.max(0, gear.totalStock - booked);
                return (
                  <div key={day} data-level={booked === 0 ? 'free' : free === 0 ? 'full' : 'part'} title={`${formatDay(day)}: ${free} free, ${booked} booked`}>
                    <span>{formatDay(day, { day: 'numeric', month: 'short' })}</span>
                    <strong>{free}</strong>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'history' && (history.length === 0 ? <EmptyState title="Never rented yet" /> : (
          <>
            <p className="ui-muted">Gross rental value before discounts: <strong>{money(grossValue)}</strong></p>
            <ul className="ui-schedule">
              {history.map(order => (
                <li key={order.id}>
                  <button type="button" data-tone={orderStage(order).tone} onClick={() => setOpenOrderId(order.id)}>
                    <span className="min-w-0 flex-1">
                      <strong>{order.customerName}</strong>
                      <span>{orderRef(order)} · {formatDay(order.startDate)} – {formatDay(order.endDate)}</span>
                    </span>
                    <Badge tone={orderStage(order).tone}>{orderStage(order).label}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ))}
      </Drawer>
      {openOrder && <OrderDetailDrawer order={openOrder} onClose={() => setOpenOrderId(null)} />}
    </>
  );
};
