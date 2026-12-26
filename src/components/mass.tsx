// One change for many guests: a badge, a check-in or a check-out. Only for Owners.
import { useState, type ReactNode } from 'react';
import { showDate, today } from '../../shared/dates';
import { amountDue, beddingCount, massFits, type MassAction } from '../../shared/rules';
import type { Booking } from '../../shared/types';
import { api } from '../lib/api';
import { refresh } from '../lib/data';
import { useBadges } from './badge';
import { useForceable } from './bookings';
import { DateField, SelectField } from './fields';
import { toast } from './toast';
import { Button, Notice } from './ui';

const many = (n: number) => `${n} guest${n === 1 ? '' : 's'}`;

/** The box before a name, or the one for the whole page */
export function SelectBox({ label, checked, some, onChange }: { label: string; checked: boolean; /** only a few of them */ some?: boolean; onChange: (on: boolean) => void }) {
  return <input type="checkbox" className="size-5 flex-none cursor-pointer accent-(--accent-fill)" aria-label={label} checked={checked}
    ref={e => { if (e) e.indeterminate = !!some && !checked; }} onChange={e => onChange(e.target.checked)} />;
}

/** What to do with the selected guests. `onSaved` runs after it is done. */
export function MassBar({ selected, onSaved, children }: { selected: Booking[]; onSaved: () => void; children?: ReactNode }) {
  const badges = useBadges();
  const [action, setAction] = useState<MassAction | ''>('');
  const [badge, setBadge] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const fit = action === 'badge' ? (badge === null ? selected : selected.filter(b => massFits('badge', b, badge))) : action ? selected.filter(b => massFits(action, b)) : selected;
  const left = selected.length - fit.length;
  const ready = fit.length > 0 && (action === 'badge' ? badge !== null : !!action && !!date);

  const save = useForceable(async force => {
    const { saved } = await api<{ saved: number }>('POST', '/api/bookings/mass', { ids: fit.map(b => b.id), action, badge: badge ?? '', date, force });
    refresh();
    toast(action === 'badge' ? (badge ? `${many(saved)} got the badge ${badge}` : `${many(saved)} without a badge now`) : `${many(saved)} checked ${action === 'check_in' ? 'in' : 'out'}`);
    setAction('');
    setBadge(null);
    onSaved();
  });

  const about = !selected.length ? 'Tick the guests to change'
    : action === 'check_in' ? `${many(fit.length)} will be checked in${date && ` on ${showDate(date)}`}`
    : action === 'check_out' ? `${many(fit.length)} will be checked out${date && ` on ${showDate(date)}`}`
    : action === 'badge' && badge !== null ? `${many(fit.length)} will change` : `${many(selected.length)} selected`;
  const skipped = left > 0 && (action === 'check_in' ? `${many(left)} without a reservation stay as they are` : action === 'check_out' ? `${many(left)} not staying now stay as they are` : `${many(left)} already set that way`);
  const [due, bedding] = [action === 'check_out' && fit.some(b => amountDue(b) > 0), action === 'check_out' && fit.some(b => beddingCount(b.bedding) > 0)];

  return (
    <form className="card mb-4 p-4 md:sticky md:top-20 md:z-10" aria-label="Mass action" onSubmit={e => { e.preventDefault(); if (ready) void save.submit(); }}>
      {save.error && <Notice tone="red">{save.error}</Notice>}
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <SelectField label="Action" value={action} onChange={v => setAction(v as MassAction | '')}
          options={[{ value: '', label: 'Choose an action' }, ...(badges.length ? [{ value: 'badge', label: 'Badge' }] : []), { value: 'check_in', label: 'Check in' }, { value: 'check_out', label: 'Check out' }]} />
        {action === 'badge' ? (
          <SelectField label="Badge" value={badge ?? '?'} onChange={v => setBadge(v === '?' ? null : v)}
            options={[{ value: '?', label: 'Choose a badge' }, { value: '', label: 'None' }, ...badges.map(b => ({ value: b, label: b }))]} />
        ) : action ? (
          <DateField label={action === 'check_in' ? 'Check-in date' : 'Check-out date'} required max={today()} value={date} onChange={setDate} />
        ) : <span className="max-sm:hidden" />}
        <Button look="main" type="submit" busy={save.busy} disabled={!ready} className="max-sm:w-full">Save</Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]">
        <span className="font-semibold" aria-live="polite">{about}</span>
        {skipped && <span className="text-muted">{skipped}</span>}
        {due && <span className="text-muted">What isn’t paid stays on the not paid list</span>}
        {bedding && <span className="text-muted">Their bedding counts as given back</span>}
        {children}
      </div>
      {save.question}
    </form>
  );
}
