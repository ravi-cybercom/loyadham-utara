import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarCheck, Check, Search, Users } from 'lucide-react';
import { today } from '../../shared/dates';
import { AGES, dueState, GENDERS } from '../../shared/rules';
import type { Booking, RoomWithCounts } from '../../shared/types';
import { GuestRow, MoveDialog, RoomPicker, useForceable, type Move } from '../components/bookings';
import { toast } from '../components/toast';
import { Bedding, Button, Empty, Loaded, NO_EXTRAS, Notice, PageHead, Segments, SelectField, TextArea, TextField } from '../components/ui';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';

type Kind = 'Walk-In' | 'Reservation';

export default function Bookings() {
  const [params, setParams] = useSearchParams();
  const kind: Kind = params.get('tab') === 'reservations' ? 'Reservation' : 'Walk-In';
  const active = useApi<Booking[]>('/api/bookings/active');
  const rooms = useApi<RoomWithCounts[]>('/api/rooms');
  const held = active.data?.filter(b => b.status === 'Reserved').length;

  return (
    <>
      <PageHead title="Bookings">
        <Segments label="Kind of booking" value={kind} onChange={k => setParams(k === 'Reservation' ? { tab: 'reservations' } : {}, { replace: true })}
          options={[{ value: 'Walk-In', label: 'Check in now' }, { value: 'Reservation', label: 'Reservations', count: held }]} />
      </PageHead>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Loaded state={rooms}>{list => <BookingForm key={`${kind}-${params.get('room')}`} kind={kind} rooms={list} room={params.get('room') ?? ''} />}</Loaded>
        <Loaded state={active}>{list => <GuestList key={kind} kind={kind} bookings={list} />}</Loaded>
      </div>
    </>
  );
}

const blank = (roomNo: string, kind: Kind) => ({
  roomNo, guestName: '', gender: 'Male', ageCategory: 'Adult', city: '', contact: '',
  checkIn: kind === 'Walk-In' ? today() : '', estCheckIn: kind === 'Reservation' ? today() : '', estCheckOut: '', notes: '', ...NO_EXTRAS,
});

function BookingForm({ kind, rooms, room }: { kind: Kind; rooms: RoomWithCounts[]; room: string }) {
  const [form, setForm] = useState(() => blank(rooms.some(r => r.number === room && r.active) ? room : '', kind));
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const walkIn = kind === 'Walk-In';
  const arrival = walkIn ? form.checkIn : form.estCheckIn;

  const save = useForceable(async force => {
    const b = await api<Booking>('POST', '/api/bookings', { ...form, bookingType: kind, force });
    refresh();
    toast(`${b.guestName} is ${walkIn ? 'checked in to' : 'booked into'} ${b.roomNo}, booking ${b.bookingId}`);
    // Families check in together, so the room, city and dates stay for the next person
    setForm(f => ({ ...f, guestName: '', contact: '', notes: '', ...NO_EXTRAS }));
    document.getElementById('guest-name')?.focus();
  });

  return (
    <form className="card p-5" onSubmit={e => { e.preventDefault(); void save.submit(); }}>
      <h2 className="mb-4 text-[21px]">{walkIn ? 'Check a guest in' : 'New reservation'}</h2>
      {save.error && <Notice tone="red">{save.error}</Notice>}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <RoomPicker rooms={rooms} value={form.roomNo} onChange={roomNo => set({ roomNo })} />
        <div className="col-span-full">
          <label htmlFor="guest-name" className="mb-1 block text-[14px] font-semibold">Guest’s name</label>
          <input id="guest-name" className="input" required maxLength={100} autoComplete="off" value={form.guestName} onChange={e => set({ guestName: e.target.value })} />
        </div>
        <SelectField label="Gender" options={GENDERS} value={form.gender} onChange={e => set({ gender: e.target.value })} />
        <SelectField label="Age group" options={AGES} value={form.ageCategory} onChange={e => set({ ageCategory: e.target.value })} />
        <TextField label="City" maxLength={50} value={form.city} onChange={e => set({ city: e.target.value })} />
        <TextField label="Phone" type="tel" inputMode="tel" maxLength={20} value={form.contact} onChange={e => set({ contact: e.target.value })} />
        {walkIn
          ? <TextField label="Check-in date" type="date" required max={today()} value={form.checkIn} onChange={e => set({ checkIn: e.target.value })} />
          : <TextField label="Arrives on" type="date" required min={today()} value={form.estCheckIn} onChange={e => set({ estCheckIn: e.target.value })} />}
        <TextField label="Leaves on" type="date" min={arrival || today()} value={form.estCheckOut} onChange={e => set({ estCheckOut: e.target.value })} />
        {walkIn && <Bedding value={form} onChange={extras => set(extras)} />}
        <TextArea label="Notes (optional)" wide rows={2} maxLength={500} value={form.notes} onChange={e => set({ notes: e.target.value })} />
      </div>
      <Button look="main" type="submit" busy={save.busy} icon={walkIn ? Check : CalendarCheck} className="mt-5 w-full">{walkIn ? 'Check in' : 'Save reservation'}</Button>
      {save.question}
    </form>
  );
}

function GuestList({ kind, bookings }: { kind: Kind; bookings: Booking[] }) {
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(50);
  const [move, setMove] = useState<Move>(null);
  const walkIn = kind === 'Walk-In';
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (b: Booking) => ({ overdue: 0, today: 1, none: 2 })[dueState(b) ?? 'none'];
    return bookings
      .filter(b => b.status === (walkIn ? 'Checked In' : 'Reserved'))
      .filter(b => words.every(w => `${b.guestName} ${b.roomNo} ${b.city} ${b.contact}`.toLowerCase().includes(w)))
      .sort((a, b) => rank(a) - rank(b) || (walkIn ? 0 : a.estCheckIn.localeCompare(b.estCheckIn)));
  }, [bookings, q, walkIn]);

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="text-[21px]">{walkIn ? 'Guests staying' : 'Reservations'} <span className="font-normal text-muted">{list.length}</span></h2>
        <div className="relative max-sm:w-full">
          <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" className="input !rounded-full !pl-10" aria-label="Find by name, room, city or phone" placeholder="Name, room, city or phone" value={q} onChange={e => setQ(e.target.value)} />
        </div>
      </div>
      {list.length ? <>
        <ul>{list.slice(0, limit).map(b => <GuestRow key={b.id} booking={b} room act={setMove} />)}</ul>
        {list.length > limit && <div className="border-t border-line p-4 text-center"><Button small onClick={() => setLimit(n => n + 100)}>Show more</Button></div>}
      </> : <Empty icon={walkIn ? Users : CalendarCheck} title={q ? 'No match' : walkIn ? 'No one is checked in' : 'No reservations'} />}
      <MoveDialog move={move} onClose={() => setMove(null)} />
    </section>
  );
}
