import { UserPlus, X } from 'lucide-react';
import { today } from '../../shared/dates';
import { AGES, GENDERS, MAX_FAMILY } from '../../shared/rules';
import { DateField, SelectField } from './fields';
import { Button, IconButton, TextField } from './ui';

/** Someone who came with the first guest. Their own days count only when the family doesn't share them. */
export interface Member { guestName: string; gender: string; ageCategory: string; arrive: string; leave: string }
/** The first guest's days, and whether everyone has the same */
export interface Days { arrive: string; leave: string; same: boolean }

/**
 * Everyone who came with the first guest. They share the city and phone, and with
 * `days.same` the days too. `choose` leaves the gender open until someone picks it.
 */
export function People({ people, days, onChange, onSame, arrives = true, max, choose }: {
  people: Member[]; days: Days; onChange: (p: Member[]) => void; onSame: (same: boolean) => void;
  /** off when they all arrive now */ arrives?: boolean; /** the last day to arrive */ max?: string; choose?: boolean;
}) {
  const set = (i: number, patch: Partial<Member>) => onChange(people.map((p, n) => (n === i ? { ...p, ...patch } : p)));
  return (
    <div className="col-span-full space-y-3">
      {people.length > 0 && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] border border-line px-4 py-2">
          <input type="checkbox" className="size-5 flex-none accent-(--accent-fill)" checked={days.same} onChange={e => {
            // Their own days start from the shared ones
            if (!e.target.checked) onChange(people.map(p => ({ ...p, arrive: days.arrive, leave: days.leave })));
            onSame(e.target.checked);
          }} />
          <span><span className="block font-semibold">Same dates for everyone</span>
            <span className="block text-[14px] text-muted">{days.same ? 'Untick it if someone comes or leaves on another day' : 'Each person below has their own dates'}</span></span>
        </label>
      )}
      {people.map((p, i) => (
        <fieldset key={i} className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-3 rounded-[14px] border border-line p-4">
          <legend className="sr-only">Family member {i + 2}</legend>
          <div className="col-span-full flex items-end gap-1">
            <div className="min-w-0 flex-1"><TextField label={`Name of guest ${i + 2}`} required maxLength={100} autoFocus={!p.guestName} value={p.guestName} onChange={e => set(i, { guestName: e.target.value })} /></div>
            <IconButton icon={X} label={`Take guest ${i + 2} off`} onClick={() => onChange(people.filter((_, n) => n !== i))} />
          </div>
          <SelectField label="Gender" options={choose ? CHOOSE : GENDERS} value={p.gender} onChange={v => set(i, { gender: v })} />
          <SelectField label="Age group" options={AGES} value={p.ageCategory} onChange={v => set(i, { ageCategory: v })} />
          {!days.same && <>
            {arrives && <DateField label="Arrives on" required min={today()} max={max} value={p.arrive} onChange={v => set(i, { arrive: v })} />}
            <DateField label="Leaves on" min={(arrives ? p.arrive : days.arrive) || today()} value={p.leave} onChange={v => set(i, { leave: v })} />
          </>}
        </fieldset>
      ))}
      {people.length < MAX_FAMILY - 1 && <Button small icon={UserPlus} onClick={() => onChange([...people, { guestName: '', gender: choose ? '' : 'Male', ageCategory: 'Adult', arrive: days.arrive, leave: days.leave }])}>Add a family member</Button>}
    </div>
  );
}

/** For the public page, where rooms go by it and nobody should get one by default */
export const CHOOSE = [{ value: '', label: 'Choose' }, ...GENDERS.map(value => ({ value: value as string, label: value as string }))];
