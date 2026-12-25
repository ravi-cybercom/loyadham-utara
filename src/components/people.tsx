import { UserPlus, X } from 'lucide-react';
import { AGES, GENDERS, MAX_FAMILY } from '../../shared/rules';
import { SelectField } from './fields';
import { Button, IconButton, TextField } from './ui';

export interface Member { guestName: string; gender: string; ageCategory: string }

/** Everyone who came with the first guest. They share the room, city, phone and dates. */
export function People({ people, onChange }: { people: Member[]; onChange: (p: Member[]) => void }) {
  const set = (i: number, patch: Partial<Member>) => onChange(people.map((p, n) => (n === i ? { ...p, ...patch } : p)));
  return (
    <div className="col-span-full space-y-3">
      {people.map((p, i) => (
        <fieldset key={i} className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-3 rounded-[14px] border border-line p-4">
          <legend className="sr-only">Family member {i + 2}</legend>
          <div className="col-span-full flex items-end gap-1">
            <div className="min-w-0 flex-1"><TextField label={`Name of guest ${i + 2}`} required maxLength={100} autoFocus={!p.guestName} value={p.guestName} onChange={e => set(i, { guestName: e.target.value })} /></div>
            <IconButton icon={X} label={`Take guest ${i + 2} off`} onClick={() => onChange(people.filter((_, n) => n !== i))} />
          </div>
          <SelectField label="Gender" options={GENDERS} value={p.gender} onChange={v => set(i, { gender: v })} />
          <SelectField label="Age group" options={AGES} value={p.ageCategory} onChange={v => set(i, { ageCategory: v })} />
        </fieldset>
      ))}
      {people.length < MAX_FAMILY - 1 && <Button small icon={UserPlus} onClick={() => onChange([...people, { guestName: '', gender: 'Male', ageCategory: 'Adult' }])}>Add a family member</Button>}
    </div>
  );
}
