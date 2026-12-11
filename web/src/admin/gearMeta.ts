import { GearItem } from '../store/dataStore';

export const CATEGORIES: { value: GearItem['category']; label: string; emoji: string }[] = [
  { value: 'camera', label: 'Camera', emoji: '🎥' },
  { value: 'action_camera', label: 'Action Camera', emoji: '🎬' },
  { value: 'lens', label: 'Lens', emoji: '🔭' },
  { value: 'anamorphic', label: 'Anamorphic', emoji: '🎞️' },
  { value: 'drone', label: 'Drone', emoji: '🚁' },
  { value: 'gimbal', label: 'Gimbal', emoji: '🎯' },
  { value: 'audio', label: 'Audio Equipment', emoji: '🎙️' },
  { value: 'lighting', label: 'Lighting', emoji: '💡' },
  { value: 'accessory', label: 'Accessory', emoji: '🔧' },
  { value: 'filters', label: 'Filters', emoji: '🔘' },
  { value: 'tripod', label: 'Tripod', emoji: '📷' },
  { value: 'monopod', label: 'Monopod', emoji: '📸' },
  { value: 'monitor', label: 'Monitor', emoji: '🖥️' },
  { value: 'flash', label: 'Flash', emoji: '⚡' },
  { value: 'memory_card', label: 'Memory Card', emoji: '💾' },
  { value: 'card_reader', label: 'Card Reader', emoji: '💳' },
  { value: 'battery', label: 'Battery', emoji: '🔋' },
  { value: 'battery_charger', label: 'Battery Charger', emoji: '🔌' },
  { value: 'cable', label: 'Cable', emoji: '🔗' },
  { value: 'headphones', label: 'Headphones', emoji: '🎧' },
];

export const categoryInfo = (value: GearItem['category']) =>
  CATEGORIES.find(category => category.value === value) || { value, label: value, emoji: '📦' };

export interface SpecRow {
  name: string;
  value: string;
}

/** Specs are stored as plain strings; "Name: value" entries render as a two-column spec sheet. */
export function parseSpec(spec: string): SpecRow {
  const separator = spec.indexOf(': ');
  return separator > 0
    ? { name: spec.slice(0, separator), value: spec.slice(separator + 2) }
    : { name: '', value: spec };
}

export const formatSpec = ({ name, value }: SpecRow) =>
  name.trim() && value.trim() ? `${name.trim()}: ${value.trim()}` : (value.trim() || name.trim());
