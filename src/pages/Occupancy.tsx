import { memo, useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BedDouble, Clock, DoorClosed, Plus, TriangleAlert, Wrench } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate } from '../../shared/dates';
import { addUp, amountDue, dueState, occupancyStatus, roomOn, rupees, beddingText } from '../../shared/rules';
import type { Booking, Dashboard, RoomWithGuests } from '../../shared/types';
import { FOR, ForChip, MoveDialog, RoomGuests, useBeddingKinds, type Move } from '../components/bookings';
import { DateField, Filter, Filters, SearchBox } from '../components/fields';
import { Badge, Button, Chip, Count, Dialog, Empty, Loaded, OCCUPANCY_TONE, PageHead, Stat } from '../components/ui';
import { useApi } from '../lib/data';
import { useCan } from '../lib/session';

const NONE = { q: '', dorm: '', type: '', status: '', city: '', gender: '', who: '', badge: '', closed: false, reserved: false, due: false, unpaid: false };
type Filters = typeof NONE;
const KEY = 'utara-occupancy';

const remembered = (): Filters => {
  try {
    return { ...NONE, ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), q: '' };
  } catch {
    return NONE;
  }
};

/** `other` are its guests on other days than the one shown, where the event counts beds by date */
type RoomShown = RoomWithGuests & { other?: Booking[] };

export default function Occupancy() {
  const state = useApi<Dashboard>('/api/dashboard');
  const canBook = useCan(ROUTES['POST /api/bookings']);
  const [filters, setFilters] = useState(remembered);
  const [open, setOpen] = useState<string | null>(null);
  const [move, setMove] = useState<Move>(null);
  const navigate = useNavigate();
  const [picked, setDay] = useState('');
  const { data } = state;
  const day = data && picked > data.today ? picked : data?.today ?? '';
  const later = !!data?.byDate && day > data.today;
  const rooms: RoomShown[] | undefined = useMemo(() => (data?.byDate ? data.rooms.map(r => roomOn(r, day, data.today)) : data?.rooms), [data, day]);

  const change = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage is blocked */ }
  };
  const room = rooms?.find(r => r.id === open);

  return (
    <>
      <PageHead title="Occupancy" />
      {data?.byDate && (
        <div className="mb-5 flex max-w-sm items-end gap-2">
          <div className="min-w-0 flex-1"><DateField label="Beds on" min={data.today} value={day} onChange={setDay} /></div>
          {later && <Button onClick={() => setDay('')}>Today</Button>}
        </div>
      )}
      <Loaded state={state} rows={8}>{data => <Grid rooms={rooms ?? data.rooms} today={data.today} filters={filters} change={change} onOpen={setOpen} />}</Loaded>
      {room && !move && (
        <Dialog title={`Room ${room.number}`} width={1080} onClose={() => setOpen(null)}
          note={`${room.dormName ? `${room.dormName}, ` : ''}${room.type}, ${room.guests.length} of ${room.capacity} beds taken${later ? ` on ${showDate(day)}` : ''}${room.price ? `, ${rupees(room.price)} a guest` : ''}${room.forGender ? `, only for ${FOR[room.forGender].toLowerCase()}` : ''}`}
          footer={canBook && room.active && <Button edits look="main" icon={Plus} onClick={() => navigate(`/bookings?${later ? `tab=reservations&day=${day}&` : ''}room=${encodeURIComponent(room.number)}`)}>Add a guest</Button>}>
          {room.description && <p className="mb-3 text-muted">{room.description}</p>}
          {room.guests.length
            ? <div className="-mx-5 -my-2 overflow-x-auto"><RoomGuests bookings={room.guests} act={canBook ? setMove : undefined} /></div>
            : <Empty icon={BedDouble} title={!room.active ? 'This room is closed' : later ? 'This room is empty on this day' : 'This room is empty'} />}
          {!!room.other?.length && <>
            <h3 className="mt-6 mb-3 text-[17px]">On other days <Count n={room.other.length} /></h3>
            <div className="-mx-5 -mb-2 overflow-x-auto border-t border-line"><RoomGuests bookings={room.other} act={canBook ? setMove : undefined} /></div>
          </>}
        </Dialog>
      )}
      <MoveDialog move={move} onClose={() => setMove(null)} />
    </>
  );
}

const unique = (list: string[]) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));

function Grid({ rooms, today, filters: f, change, onOpen }: { rooms: RoomShown[]; today: string; filters: Filters; change: (p: Partial<Filters>) => void; onOpen: (id: string) => void }) {
  const lists = useMemo(() => ({
    dorms: unique(rooms.map(r => r.dormName)),
    types: unique(rooms.map(r => r.type)),
    cities: unique(rooms.flatMap(r => r.guests.map(g => g.city))),
    badges: unique(rooms.flatMap(r => r.badges)),
  }), [rooms]);

  // A remembered choice that no longer exists must not hide every room
  const dorm = lists.dorms.includes(f.dorm) ? f.dorm : '';
  const type = lists.types.includes(f.type) ? f.type : '';
  const city = lists.cities.includes(f.city) ? f.city : '';
  const badge = lists.badges.includes(f.badge) ? f.badge : '';

  // Payments show only where some room or guest has a price
  const charges = useMemo(() => rooms.some(r => r.price > 0 || r.guests.some(g => g.price > 0)), [rooms]);
  const unpaid = f.unpaid && charges;
  const split = useMemo(() => rooms.some(r => r.forGender), [rooms]);
  const who = split ? f.who : '';
  // Closed rooms by themselves, or all the others
  const anyClosed = useMemo(() => rooms.some(r => !r.active), [rooms]);
  const closed = f.closed && anyClosed;

  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return rooms.filter(r =>
      r.active !== closed
      && (!dorm || r.dormName === dorm)
      && (!type || r.type === type)
      && (!f.status || occupancyStatus(r.guests.length, r.capacity) === f.status)
      && (!badge || r.badges.includes(badge))
      && (!city || r.guests.some(g => g.city === city))
      && (!f.gender || r.guests.some(g => g.gender === f.gender))
      && (!who || FOR[r.forGender] === who)
      && (!f.reserved || r.reserved > 0)
      && (!f.due || r.guests.some(g => dueState(g, today)))
      && (!unpaid || r.guests.some(g => amountDue(g) > 0))
      && (!q || r.number.toLowerCase().includes(q) || [...r.guests, ...(r.other ?? [])].some(g => g.guestName.toLowerCase().includes(q))));
  }, [rooms, today, f, dorm, type, city, badge, unpaid, who, closed]);

  const count = (n: (r: RoomWithGuests) => number) => shown.reduce((sum, r) => sum + n(r), 0);
  const beds = count(r => (r.active ? r.capacity : 0));
  const picked = [dorm, type, f.status, city, badge, f.gender, who].filter(Boolean).length + [closed, f.reserved, f.due, unpaid].filter(Boolean).length;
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
          {lists.badges.length > 0 && <Filter all="Any badge" value={badge} options={lists.badges} onChange={v => change({ badge: v })} />}
          <Filter all="Any gender" value={f.gender} options={['Male', 'Female', 'Other']} onChange={v => change({ gender: v })} />
          {split && <Filter all="All rooms" value={who} options={[{ value: 'Men', label: 'Only for men' }, { value: 'Women', label: 'Only for women' }, { value: 'Anyone', label: 'For anyone' }]} onChange={v => change({ who: v })} />}
          {([['due', 'Due today or late'], ...(charges ? [['unpaid', 'Not paid'] as const] : []), ['reserved', 'With reservations'], ...(anyClosed ? [['closed', 'Show closed rooms'] as const] : [])] as const).map(([key, label]) => (
            <button key={key} className="toggle-chip max-sm:justify-center max-sm:!rounded-[11px] max-sm:!px-2" aria-pressed={f[key]} onClick={() => change({ [key]: !f[key] })}>{label}</button>
          ))}
        </Filters>
      </div>

      {!shown.length && <div className="card"><Empty icon={BedDouble} title={rooms.length ? 'No room matches these filters' : 'No rooms yet'} /></div>}
      {buildings.map(b => {
        const here = shown.filter(r => (r.dormName || 'Other rooms') === b);
        return (
          <section key={b}>
            <h2 className="mb-3 text-[21px]">{b} <Count n={here.length} /></h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {here.map(r => <RoomCard key={r.id} room={r} today={today} onOpen={open} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

const RoomCard = memo(function RoomCard({ room: r, today, onOpen }: { room: RoomShown; today: string; onOpen: (id: string) => void }) {
  const taken = r.guests.length;
  const status = occupancyStatus(taken, r.capacity);
  const due = r.guests.map(g => dueState(g, today));
  const owing = r.guests.reduce((sum, g) => sum + amountDue(g), 0);
  const n = (f: (g: RoomWithGuests['guests'][number]) => boolean) => r.guests.filter(f).length;
  const children = n(g => g.ageCategory === 'Child');
  const people = [
    [n(g => g.gender === 'Male' && g.ageCategory !== 'Child'), 'men'], [n(g => g.gender === 'Female' && g.ageCategory !== 'Child'), 'women'],
    [children, children === 1 ? 'child' : 'children'],
  ].filter(([c]) => c).map(([c, label]) => `${c} ${c === 1 && label === 'men' ? 'man' : c === 1 && label === 'women' ? 'woman' : label}`);
  const bedding = beddingText(addUp(r.guests.map(g => g.bedding)), useBeddingKinds());

  return (
    <button onClick={() => onOpen(r.id)} className={`card flex min-w-0 flex-col items-stretch gap-2 p-4 text-left card-press ${r.active ? '' : 'opacity-65'}`}>
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-[19px] font-semibold tracking-tight">{r.number}</span>
        {r.active ? <Chip tone={OCCUPANCY_TONE[status]}>{status}</Chip> : <Chip tone="grey" icon={DoorClosed}>Closed</Chip>}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted"><span>{r.type}{r.price > 0 && `, ${rupees(r.price)} a guest`}</span><ForChip room={r} /></span>
      {r.badges.length > 0 && <span className="flex flex-wrap gap-1.5">{r.badges.map(b => <Badge key={b} name={b} />)}</span>}
      <Beds checkedIn={r.checkedIn} reserved={r.reserved} capacity={r.capacity} />
      <span className="text-[14px]"><strong>{taken}</strong> of {r.capacity} beds{r.reserved > 0 && <span className="text-blue">, {r.reserved} reserved</span>}</span>
      {!!r.other?.length && <span className="text-[14px] text-muted">{r.other.length} more on other days</span>}
      {people.length > 0 && <span className="text-[14px] text-muted">{people.join(', ')}</span>}
      {bedding && <span className="text-[13px] text-muted max-sm:hidden">{bedding}</span>}
      {(due.some(Boolean) || r.needsRepair || owing > 0) && (
        <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {due.includes('overdue') ? <Chip tone="red" icon={TriangleAlert}>Late</Chip> : due.includes('today') && <Chip tone="amber" icon={Clock}>Due today</Chip>}
          {owing > 0 && <Chip tone="amber">{rupees(owing)} not paid</Chip>}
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
