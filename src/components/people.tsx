import { UserPlus, X } from 'lucide-react';
import { today } from '../../shared/dates';
import { AGES, GENDERS, MAX_FAMILY, RELATIONS } from '../../shared/rules';
import type { Ask } from '../../shared/types';
import { BadgeField } from './badge';
import { DateField, SelectField } from './fields';
import { Button, IconButton, PhoneField, TextField } from './ui';

/** Someone who came with the first guest. Their own phone and days count only when the family doesn't share them. */
export interface Member { guestName: string; gender: string; ageCategory: string; contact: string; arrive: string; leave: string; badge: string; /** asked on the public page only */ relation?: string }
/** What everyone has the same as the first guest */
export interface Same { phone: boolean; dates: boolean; badge: boolean }
export const ALL_SAME: Same = { phone: true, dates: true, badge: true };
/** What the server needs of each one: their own phone only when they don't share the first guest's */
export const ownPhone = ({ contact }: Member, same: Same) => (same.phone ? {} : { contact });

const SameBox = ({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2">
    <input type="checkbox" className="size-5 flex-none accent-(--accent-fill)" checked={checked} onChange={e => onChange(e.target.checked)} />
    <span><span className="block font-semibold">{label}</span><span className="block text-[14px] text-muted">{hint}</span></span>
  </label>
);

/**
 * Everyone who came with the first guest. They share the city, and what `same` says.
 * `choose` leaves the gender open until someone picks it.
 */
export function People({ people, days, same, onChange, onSame, arrives = true, max, choose, badges = [], badge = '', ages = true, leaves = 'optional', open = false }: {
  people: Member[]; /** the first guest's */ days: { arrive: string; leave: string }; same: Same; onChange: (p: Member[]) => void; onSame: (same: Same) => void;
  /** off when they all arrive now */ arrives?: boolean; /** the last day to arrive */ max?: string; choose?: boolean;
  /** whether to ask who is a child, and when they leave */ ages?: boolean; leaves?: Ask;
  /** the public page: a wide form that also asks how they are related */ open?: boolean;
  /** the event's badges, and the first guest's */ badges?: string[]; badge?: string;
}) {
  const set = (i: number, patch: Partial<Member>) => onChange(people.map((p, n) => (n === i ? { ...p, ...patch } : p)));
  const takeOff = (i: number) => <IconButton icon={X} label={`Take guest ${i + 2} off`} onClick={() => onChange(people.filter((_, n) => n !== i))} />;
  return (
    <div className="col-span-full space-y-3">
      {people.length > 0 && (
        <div className="divide-y divide-line rounded-[14px] border border-line">
          <SameBox label="Same phone number for everyone" hint={same.phone ? 'Untick it to add a number for each person' : 'Each person below has their own number'} checked={same.phone} onChange={phone => onSame({ ...same, phone })} />
          <SameBox label="Same dates for everyone" hint={same.dates ? 'Untick it if someone comes or leaves on another day' : 'Each person below has their own dates'} checked={same.dates} onChange={dates => {
            // Their own days start from the shared ones
            if (!dates) onChange(people.map(p => ({ ...p, arrive: days.arrive, leave: days.leave })));
            onSame({ ...same, dates });
          }} />
          {badges.length > 0 && <SameBox label="Same badge for everyone" hint={same.badge ? 'Untick it to choose one for each person' : 'Each person below has their own badge'} checked={same.badge} onChange={on => {
            if (!on) onChange(people.map(p => ({ ...p, badge })));
            onSame({ ...same, badge: on });
          }} />}
        </div>
      )}
      {people.map((p, i) => (
        <fieldset key={i} className={`grid min-w-0 grid-cols-2 gap-x-3 gap-y-3 rounded-[14px] border border-line p-4 ${open ? 'lg:grid-cols-4' : ''}`}>
          <legend className="sr-only">Family member {i + 2}</legend>
          {open && <div className="col-span-full -mb-1 flex items-center justify-between gap-3"><span className="font-semibold">Guest {i + 2}</span>{takeOff(i)}</div>}
          <div className={open ? 'max-lg:col-span-2' : 'col-span-full flex items-end gap-1'}>
            <div className="min-w-0 flex-1"><TextField label={`Name of guest ${i + 2}`} required maxLength={100} autoFocus={!p.guestName} value={p.guestName} onChange={e => set(i, { guestName: e.target.value })} /></div>
            {!open && takeOff(i)}
          </div>
          {open && <SelectField label="Relation to you" options={RELATED} value={p.relation ?? ''} onChange={relation => set(i, { relation, ...(p.gender || !GENDER_OF[relation] ? {} : { gender: GENDER_OF[relation] }) })} />}
          <SelectField label="Gender" options={choose ? CHOOSE : GENDERS} value={p.gender} onChange={v => set(i, { gender: v })} />
          {ages && <SelectField label="Age group" options={AGES} value={p.ageCategory} onChange={v => set(i, { ageCategory: v })} />}
          {!same.phone && <PhoneField wide autoComplete="off" value={p.contact} onChange={contact => set(i, { contact })} />}
          {!same.badge && <BadgeField badges={badges} value={p.badge} onChange={v => set(i, { badge: v })} />}
          {!same.dates && <>
            {arrives && <DateField label="Arrives on" required min={today()} max={max} value={p.arrive} onChange={v => set(i, { arrive: v })} />}
            {leaves !== 'off' && <DateField label="Leaves on" required={leaves === 'must'} min={(arrives ? p.arrive : days.arrive) || today()} value={p.leave} onChange={v => set(i, { leave: v })} />}
          </>}
        </fieldset>
      ))}
      {people.length < MAX_FAMILY - 1 && <Button small icon={UserPlus} onClick={() => onChange([...people, { guestName: '', gender: choose ? '' : 'Male', ageCategory: 'Adult', contact: '', arrive: days.arrive, leave: days.leave, badge }])}>Add a family member</Button>}
    </div>
  );
}

const RELATED = [{ value: '', label: 'Choose' }, ...RELATIONS.map(value => ({ value: value as string, label: value as string }))];
/** What some relations already say */
const GENDER_OF: Record<string, string> = {
  Husband: 'Male', Father: 'Male', Son: 'Male', Brother: 'Male', Grandfather: 'Male', Grandson: 'Male',
  Wife: 'Female', Mother: 'Female', Daughter: 'Female', Sister: 'Female', Grandmother: 'Female', Granddaughter: 'Female',
};

/** For the public page, where rooms go by it and nobody should get one by default */
export const CHOOSE = [{ value: '', label: 'Choose' }, ...GENDERS.map(value => ({ value: value as string, label: value as string }))];
