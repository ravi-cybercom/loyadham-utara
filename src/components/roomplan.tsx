// Which room each person gets. Men and women of one family can have rooms of their own.
import { useState } from 'react';
import { fits } from '../../shared/rules';
import type { Nights, RoomWithCounts } from '../../shared/types';
import { RoomPicker } from './bookings';
import { Segments, Switch } from './ui';

type Side = 'Male' | 'Female';
interface Who { guestName: string; gender: string; ageCategory: string }

/** `free`: nobody chose a gender yet, so every room may still be picked */
export function useRoomPlan(rooms: RoomWithCounts[], people: Who[], first: string, free = false) {
  const [picked, setPicked] = useState({ one: first, Male: '', Female: '' });
  const [apart, setApart] = useState<boolean | null>(null);
  const [with_, setWith] = useState<Record<number, Side>>({});

  const adult = (g: Side) => people.some(p => p.ageCategory !== 'Child' && p.gender === g);
  const mixed = adult('Male') && adult('Female');
  // Where rooms are set aside for men or women, a family starts out in two rooms
  const separate = mixed && (apart ?? rooms.some(r => r.forGender));
  const side = (p: Who, i: number): Side => (p.ageCategory !== 'Child' && p.gender !== 'Other' ? p.gender as Side : with_[i] ?? (p.gender === 'Male' ? 'Male' : 'Female'));
  /** the days of those who sleep there */
  const nightsOf = (nights: Nights[], g?: Side) => nights.filter((_, i) => !g || side(people[i], i) === g);
  const room = (number: string) => rooms.find(r => r.number === number);
  const allowed = (number: string, who: Who[]) => { const r = room(number); return !!r && r.active && (free || who.every(p => fits(r, p))); };
  const adults = (g: Side) => [{ guestName: '', gender: g, ageCategory: 'Adult' }];

  // A room picked before they were known to be apart stays with the side it suits
  const of = (g: Side) => (allowed(picked[g], adults(g)) ? picked[g] : !picked[g] && room(picked.one)?.forGender === g ? picked.one : '');
  const one = allowed(picked.one, people) ? picked.one : '';
  const roomNos = people.map((p, i) => (separate ? of(side(p, i)) : one));
  return {
    rooms, people, mixed, separate, side, nightsOf, roomNos, one, free, men: of('Male'), women: of('Female'),
    prices: roomNos.map(n => room(n)?.price ?? 0),
    pick: (key: keyof typeof picked, number: string) => setPicked(p => ({ ...p, [key]: number })),
    setApart, setSide: (i: number, s: Side) => setWith(w => ({ ...w, [i]: s })),
    /** for the next guests */
    reset: () => { setPicked({ one: '', Male: '', Female: '' }); setApart(null); setWith({}); },
  };
}
export type RoomPlan = ReturnType<typeof useRoomPlan>;

export function RoomPlanFields({ plan: p, nights, onPick }: { plan: RoomPlan; /** the days of each person, in the same order */ nights: Nights[]; /** after a new room was picked */ onPick?: (room: RoomWithCounts) => void }) {
  const pick = (key: 'one' | Side) => (number: string) => {
    p.pick(key, number);
    onPick?.(p.rooms.find(r => r.number === number)!);
  };
  const only = (g: Side) => p.rooms.filter(r => !r.forGender || r.forGender === g);
  if (!p.mixed) return <RoomPicker rooms={p.free ? p.rooms : p.rooms.filter(r => p.people.every(x => fits(r, x)))} nights={nights} value={p.one} onChange={pick('one')} />;
  return (
    <div role="group" aria-label="Rooms for the family" className="col-span-full space-y-4 rounded-[14px] border border-line p-4">
      <Switch label="Separate rooms for men and women" hint={p.separate ? undefined : 'Off: everyone shares one room'} checked={p.separate} onChange={p.setApart} />
      {p.separate ? <>
        <RoomPicker label="Room for men" rooms={only('Male')} nights={p.nightsOf(nights, 'Male')} value={p.men} onChange={pick('Male')} />
        <RoomPicker label="Room for women" rooms={only('Female')} nights={p.nightsOf(nights, 'Female')} value={p.women} onChange={pick('Female')} />
        {p.people.map((x, i) => (x.ageCategory === 'Child' || x.gender === 'Other') && (
          <div key={i} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 [overflow-wrap:anywhere]"><span translate="no">{x.guestName}</span>{!x.guestName && `Guest ${i + 1}`} <span className="text-muted">stays with</span></span>
            <Segments<Side> label={`${x.guestName || `Guest ${i + 1}`} stays with`} value={p.side(x, i)} onChange={s => p.setSide(i, s)} options={[{ value: 'Male', label: 'Men' }, { value: 'Female', label: 'Women' }]} />
          </div>
        ))}
      </> : <RoomPicker rooms={p.rooms.filter(r => !r.forGender)} nights={nights} value={p.one} onChange={pick('one')} />}
    </div>
  );
}
