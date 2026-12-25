// People who booked on one form can arrive, leave and pay together.
import { useState } from 'react';
import { ROUTES } from '../../shared/access';
import type { Booking } from '../../shared/types';
import { useApi } from '../lib/data';
import { useCan } from '../lib/session';
import { familyOf } from '../lib/whatsapp';
import { Switch } from './ui';

export interface Family { others: Booking[]; on: boolean; setOn: (on: boolean) => void; /** the ones this will change, the pressed one first */ all: Booking[] }

export function useFamily(b: Booking, start = true): Family {
  const allowed = useCan(ROUTES['GET /api/bookings/active']);
  const active = useApi<Booking[]>(b.familyId && allowed ? '/api/bookings/active' : null).data;
  const [on, setOn] = useState(start);
  const others = familyOf(b, active ?? []).slice(1);
  const both = on && others.length > 0;
  return { others, on: both, setOn, all: both ? [b, ...others] : [b] };
}

export const names = (list: Booking[]) => list.map(b => b.guestName).join(', ');

export function FamilySwitch({ family }: { family: Family }) {
  if (!family.others.length) return null;
  return (
    <div className="rounded-[14px] border border-line px-4 py-2">
      <Switch label="Whole family" hint={`With ${names(family.others)}`} checked={family.on} onChange={family.setOn} />
    </div>
  );
}
