import { memo, useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, Clock, DoorClosed, IndianRupee, Plus, TriangleAlert, Wrench } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { amountDue, dueState, occupancyStatus, rupees } from '../../shared/rules';
import type { Dashboard, RoomWithGuests } from '../../shared/types';
import { beddingText, FOR, ForChip, GuestRow, MoveDialog, type Move } from '../components/bookings';
import { Filter, Filters, SearchBox } from '../components/fields';
import { payLine } from '../components/payments';
import { Chip, Dialog, Empty, Loaded, OCCUPANCY_TONE, PageHead, Stat } from '../components/ui';
import { useApi } from '../lib/data';
import { useCan } from '../lib/session';

const NONE = { q: '', dorm: '', type: '', status: '', city: '', gender: '', who: '', closed: false, reserved: false, due: false, unpaid: false };
type Filters = typeof NONE;
const KEY = 'utara-occupancy';

const remembered = (): Filters => {
  try {
    return { ...NONE, ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), q: '' };
  } catch {
    return NONE;
  }
};

export default function Occupancy() {
  const state = useApi<Dashboard>('/api/dashboard');
  const canBook = useCan(ROUTES['POST /api/bookings']);
  const [filters, setFilters] = useState(remembered);
  const [open, setOpen] = useState<string | null>(null);
  const [move, setMove] = useState<Move>(null);

  const change = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage is blocked */ }
  };
  const room = state.data?.rooms.find(r => r.id === open);

  return (
    <>
      <PageHead title="Occupancy" note="Press a room to see who is in it" />
      <Loaded state={state} rows={8}>{data => <Grid data={data} filters={filters} change={change} onOpen={setOpen} />}</Loaded>
      {room && !move && (
        <Dialog title={`Room ${room.number}`} width={720} onClose={() => setOpen(null)}
          note={`${room.dormName ? `${room.dormName}, ` : ''}${room.type}, ${room.guests.length} of ${room.capacity} beds taken${room.price ? `, ${rupees(room.price)} a guest` : ''}${room.forGender ? `, only for ${FOR[room.forGender].toLowerCase()}` : ''}`}
          footer={canBook && room.active && <Link className="btn btn-main" to={`/bookings?room=${encodeURIComponent(room.number)}`}><Plus size={17} aria-hidden />Add a guest</Link>}>
          {room.description && <p className="mb-3 text-muted">{room.description}</p>}
          {room.guests.length
            ? <ul className="-mx-5 -my-2">{room.guests.map(b => (
              <GuestRow key={b.id} booking={b} act={canBook ? setMove : undefined}>
                {beddingText(b) && <div className="text-[14px] text-muted">Bedding: {beddingText(b)}</div>}
                {payLine(b) && <div className="text-[14px] text-muted">Paid {payLine(b)}</div>}
                {b.notes && <div className="text-[14px]">{b.notes}</div>}
              </GuestRow>))}
            </ul>
            : <Empty icon={BedDouble} title={room.active ? 'This room is empty' : 'This room is closed'} />}
        </Dialog>
      )}
      <MoveDialog move={move} onClose={() => setMove(null)} />
    </>
  );
}

const unique = (list: string[]) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));

function Grid({ data, filters: f, change, onOpen }: { data: Dashboard; filters: Filters; change: (p: Partial<Filters>) => void; onOpen: (id: string) => void }) {
  const { rooms, today } = data;
  const lists = useMemo(() => ({
    dorms: unique(rooms.map(r => r.dormName)),
    types: unique(rooms.map(r => r.type)),
    cities: unique(rooms.flatMap(r => r.guests.map(g => g.city))),
  }), [rooms]);

  // A remembered choice that no longer exists must not hide every room
  const dorm = lists.dorms.includes(f.dorm) ? f.dorm : '';
  const type = lists.types.includes(f.type) ? f.type : '';
  const city = lists.cities.includes(f.city) ? f.city : '';

  // Payments show only where some room or guest has a price
  const charges = useMemo(() => rooms.some(r => r.price > 0 || r.guests.some(g => g.price > 0)), [rooms]);
  const unpaid = f.unpaid && charges;
  const split = useMemo(() => rooms.some(r => r.forGender), [rooms]);
  const who = split ? f.who : '';

  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return rooms.filter(r =>
      (f.closed || r.active)
      && (!dorm || r.dormName === dorm)
      && (!type || r.type === type)
      && (!f.status || occupancyStatus(r.guests.length, r.capacity) === f.status)
      && (!city || r.guests.some(g => g.city === city))
      && (!f.gender || r.guests.some(g => g.gender === f.gender))
      && (!who || FOR[r.forGender] === who)
      && (!f.reserved || r.reserved > 0)
      && (!f.due || r.guests.some(g => dueState(g, today)))
      && (!unpaid || r.guests.some(g => amountDue(g) > 0))
      && (!q || r.number.toLowerCase().includes(q) || r.guests.some(g => g.guestName.toLowerCase().includes(q))));
  }, [rooms, today, f, dorm, type, city, unpaid, who]);

  const count = (n: (r: RoomWithGuests) => number) => shown.reduce((sum, r) => sum + n(r), 0);
  const beds = count(r => (r.active ? r.capacity : 0));
  const picked = [dorm, type, f.status, city, f.gender, who].filter(Boolean).length + [f.closed, f.reserved, f.due, unpaid].filter(Boolean).length;
  const buildings = unique(shown.map(r => r.dormName || 'Other rooms'));
  const open = useCallback((id: string) => onOpen(id), [onOpen]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Guests staying" value={count(r => r.checkedIn)} note={beds ? `${Math.round((count(r => r.checkedIn) / beds) * 100)}% of the beds` : undefined} />
        <Stat label="Beds free" value={count(r => (r.active ? Math.max(0, r.capacity - r.guests.length) : 0))} note={`of ${beds}`} />
        <Stat label="Reserved" value={count(r => r.reserved)} note="still to arrive" />
        <Stat label="Rooms shown" value={shown.length} note={`of ${rooms.length}`} />
      </div>

      <div>
        <SearchBox label="Find a room or guest" className="mb-3" value={f.q} onChange={q => change({ q })} />
        <Filters count={picked} onClear={() => change({ ...NONE, q: f.q })} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Filter all="All buildings" value={dorm} options={lists.dorms} onChange={v => change({ dorm: v })} />
          <Filter all="All types" value={type} options={lists.types} onChange={v => change({ type: v })} />
          <Filter all="Any occupancy" value={f.status} options={['Vacant', 'Partial', 'Full', 'Overbooked']} onChange={v => change({ status: v })} />
          <Filter all="All cities" value={city} options={lists.cities} onChange={v => change({ city: v })} />
          <Filter all="Any gender" value={f.gender} options={['Male', 'Female', 'Other']} onChange={v => change({ gender: v })} />
          {split && <Filter all="All rooms" value={who} options={[{ value: 'Men', label: 'Only for men' }, { value: 'Women', label: 'Only for women' }, { value: 'Anyone', label: 'For anyone' }]} onChange={v => change({ who: v })} />}
          {([['due', 'Due today or late'], ...(charges ? [['unpaid', 'Not paid'] as const] : []), ['reserved', 'With reservations'], ['closed', 'Show closed rooms']] as const).map(([key, label]) => (
            <button key={key} className="toggle-chip max-sm:justify-center max-sm:!rounded-[11px] max-sm:!px-2" aria-pressed={f[key]} onClick={() => change({ [key]: !f[key] })}>{label}</button>
          ))}
        </Filters>
      </div>

      {!shown.length && <div className="card"><Empty icon={BedDouble} title={rooms.length ? 'No room matches these filters' : 'No rooms yet'} /></div>}
      {buildings.map(b => {
        const here = shown.filter(r => (r.dormName || 'Other rooms') === b);
        return (
          <section key={b}>
            <h2 className="mb-3 text-[21px]">{b} <span className="font-normal text-muted">{here.length}</span></h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {here.map(r => <RoomCard key={r.id} room={r} today={today} onOpen={open} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

const RoomCard = memo(function RoomCard({ room: r, today, onOpen }: { room: RoomWithGuests; today: string; onOpen: (id: string) => void }) {
  const taken = r.guests.length;
  const status = occupancyStatus(taken, r.capacity);
  const due = r.guests.map(g => dueState(g, today));
  const owing = r.guests.filter(g => amountDue(g) > 0).length;
  const n = (f: (g: RoomWithGuests['guests'][number]) => boolean) => r.guests.filter(f).length;
  const children = n(g => g.ageCategory === 'Child');
  const people = [
    [n(g => g.gender === 'Male' && g.ageCategory !== 'Child'), 'men'], [n(g => g.gender === 'Female' && g.ageCategory !== 'Child'), 'women'],
    [children, children === 1 ? 'child' : 'children'],
  ].filter(([c]) => c).map(([c, label]) => `${c} ${c === 1 && label === 'men' ? 'man' : c === 1 && label === 'women' ? 'woman' : label}`);
  const sum = (k: 'mattress' | 'pillow' | 'blanket') => r.guests.reduce((s, g) => s + g[k], 0);
  const bedding = beddingText({ mattress: sum('mattress'), pillow: sum('pillow'), blanket: sum('blanket') });

  return (
    <button onClick={() => onOpen(r.id)} className={`card flex min-w-0 flex-col items-stretch gap-2 p-4 text-left transition-transform active:scale-[.98] ${r.active ? '' : 'opacity-65'}`}>
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-[19px] font-semibold tracking-tight">{r.number}</span>
        {r.active ? <Chip tone={OCCUPANCY_TONE[status]}>{status}</Chip> : <Chip tone="grey" icon={DoorClosed}>Closed</Chip>}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted"><span>{r.type}{r.price > 0 && `, ${rupees(r.price)} a guest`}</span><ForChip room={r} /></span>
      <Beds checkedIn={r.checkedIn} reserved={r.reserved} capacity={r.capacity} />
      <span className="text-[14px]"><strong>{taken}</strong> of {r.capacity} beds{r.reserved > 0 && <span className="text-blue">, {r.reserved} reserved</span>}</span>
      {people.length > 0 && <span className="text-[14px] text-muted">{people.join(', ')}</span>}
      {bedding && <span className="text-[13px] text-muted max-sm:hidden">{bedding}</span>}
      {(due.some(Boolean) || r.needsRepair || owing > 0) && (
        <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {due.includes('overdue') ? <Chip tone="red" icon={TriangleAlert}>Late</Chip> : due.includes('today') && <Chip tone="amber" icon={Clock}>Due today</Chip>}
          {owing > 0 && <Chip tone="amber" icon={IndianRupee}>{owing} not paid</Chip>}
          {r.needsRepair && <Chip tone="grey" icon={Wrench}>Repair</Chip>}
        </span>
      )}
    </button>
  );
});

/** One small block for each bed: filled is taken, striped is reserved. */
function Beds({ checkedIn, reserved, capacity }: { checkedIn: number; reserved: number; capacity: number }) {
  if (capacity > 16) {
    return (
      <span className="flex h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
        <span className="bg-(--accent-fill)" style={{ width: `${(checkedIn / capacity) * 100}%` }} />
        <span className="beds-held" style={{ width: `${(reserved / capacity) * 100}%` }} />
      </span>
    );
  }
  return (
    <span className="flex gap-[3px]" aria-hidden>
      {Array.from({ length: Math.max(capacity, Math.min(checkedIn + reserved, 20)) }, (_, i) => (
        <span key={i} className={`h-2 min-w-1 flex-1 rounded-[3px] ${i < checkedIn ? 'bg-(--accent-fill)' : i < checkedIn + reserved ? 'beds-held' : 'bg-sunken ring-1 ring-line ring-inset'}`} />
      ))}
    </span>
  );
}
