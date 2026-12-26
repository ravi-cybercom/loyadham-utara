// People who booked on one form can arrive, leave and pay together, or only some of them.
import { useState } from 'react';
import { ROUTES } from '../../shared/access';
import { showNear, today } from '../../shared/dates';
import { dueOut } from '../../shared/rules';
import type { Booking } from '../../shared/types';
import { useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { familyOf } from '../lib/whatsapp';

export interface Family {
  others: Booking[];
  /** the ones this will change, the pressed one first */
  all: Booking[];
  /** the others among them, for the server */
  ids: string[];
  toggle: (id: string, on: boolean) => void;
}

const later = (a: string, b: string) => (a > b ? a : b);
/** Someone who comes tomorrow doesn't check in with the ones who are here, and one who stays on doesn't leave. */
export const comesToo = (o: Booking, b: Booking) => o.estCheckIn <= later(today(), b.estCheckIn);
export const leavesToo = (o: Booking, b: Booking) => !dueOut(o) || dueOut(o) <= later(today(), dueOut(b));

export function useFamily(b: Booking, start: (other: Booking, b: Booking) => boolean = () => true): Family {
  const allowed = useCan(ROUTES['GET /api/bookings/active']);
  const active = useApi<Booking[]>(b.familyId && allowed ? '/api/bookings/active' : null).data;
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const others = familyOf(b, active ?? []).slice(1);
  const chosen = others.filter(o => changed[o.id] ?? start(o, b));
  return { others, all: [b, ...chosen], ids: chosen.map(o => o.id), toggle: (id, on) => setChanged(c => ({ ...c, [id]: on })) };
}

export function FamilyList({ family: f, onChange }: { family: Family; onChange?: () => void }) {
  if (!f.others.length) return null;
  return (
    <fieldset className="min-w-0 rounded-[14px] border border-line px-4 py-2">
      <legend className="sr-only">Their family</legend>
      <p className="pt-1 text-[14px] font-semibold" aria-hidden>Together with</p>
      {f.others.map(o => (
        <label key={o.id} className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="block [overflow-wrap:anywhere]" translate="no">{o.guestName}</span>
            <span className="block text-[14px] text-muted">{[`Room ${o.roomNo}`, o.status === 'Reserved' && `arrives ${showNear(o.estCheckIn)}`, dueOut(o) && `leaves ${showNear(dueOut(o))}`].filter(Boolean).join(', ')}</span>
          </span>
          <input type="checkbox" className="size-5 flex-none accent-(--accent-fill)" checked={f.ids.includes(o.id)} onChange={e => { f.toggle(o.id, e.target.checked); onChange?.(); }} />
        </label>
      ))}
    </fieldset>
  );
}

/** "room A-101" or "rooms A-101, B-102" */
export const roomsOf = (all: Pick<Booking, 'roomNo'>[]) => {
  const list = [...new Set(all.map(b => b.roomNo))];
  return list.length === 1 ? `room ${list[0]}` : `rooms ${list.join(', ')}`;
};
