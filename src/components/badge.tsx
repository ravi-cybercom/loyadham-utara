// The marks for important guests, which each event chooses in Settings.
import type { Settings } from '../../shared/types';
import { useApi } from '../lib/data';
import { SelectField } from './fields';

const NONE: string[] = [];
/** The badges that this event gives to important guests */
export const useBadges = () => useApi<Settings>('/api/settings').data?.badges ?? NONE;
/** What a guest's badge can be. `own` is the one they have. */
export function BadgeField({ badges, value, own, label = 'Badge', onChange }: { badges: string[]; value: string; own?: string; label?: string; onChange: (badge: string) => void }) {
  const list = own && !badges.includes(own) ? [own, ...badges] : badges;
  if (!list.length) return null;
  return <SelectField label={label} wide options={[{ value: '', label: 'No badge' }, ...list.map(b => ({ value: b, label: b }))]} value={value} onChange={onChange} />;
}
