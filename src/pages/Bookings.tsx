import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarCheck, Check, CheckCircle2, UserPlus, Users, X } from 'lucide-react';
import { today } from '../../shared/dates';
import { AGES, amountDue, dueState, GENDERS, MAX_FAMILY, rupees } from '../../shared/rules';
import type { Booking, RoomWithCounts } from '../../shared/types';
import { GuestRow, MoveDialog, RoomPicker, useBeddingLeft, useForceable, WhatsAppLink, type Move } from '../components/bookings';
import { DateField, SearchBox, SelectField } from '../components/fields';
import { NOT_PAID, payBody, PaymentFields, payNote } from '../components/payments';
import { toast } from '../components/toast';
import { Bedding, Button, Empty, IconButton, Loaded, NO_EXTRAS, Notice, PageHead, Segments, TextArea, TextField } from '../components/ui';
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
  const price = rooms.find(r => r.number === form.roomNo)?.price ?? 0;
  const [pay, setPay] = useState(NOT_PAID);
  const arrival = walkIn ? form.checkIn : form.estCheckIn;
  const [people, setPeople] = useState<Member[]>([]);
  const [saved, setSaved] = useState<Booking[]>([]);
  const left = useBeddingLeft();
  const total = price * (people.length + 1);
  // The full amount follows the number of people; an amount someone typed stays
  const setFamily = (next: Member[]) => {
    setPeople(next);
    if (pay.paid && pay.amount === String(total)) setPay({ ...pay, amount: String(price * (next.length + 1)) });
  };

  const save = useForceable(async force => {
    const b = await api<Booking>('POST', '/api/bookings', { ...form, people, ...(price ? payBody(pay) : {}), bookingType: kind, force });
    refresh();
    toast(`${b.guestName}${people.length ? ` and ${people.length} more are` : ' is'} ${walkIn ? 'checked in to' : 'booked into'} ${b.roomNo}`);
    // The receipt needs only what the form just sent
    const paid = price && pay.paid ? Number(pay.amount) : 0;
    setSaved([{ ...b, amountPaid: paid }, ...people.map(p => ({ ...b, id: p.guestName, guestName: p.guestName, amountPaid: 0, paid: false, price: b.paid ? 0 : b.price }))]);
    setPeople([]);
    // The next family often comes from the same place, so the room, city and dates stay
    setPay(NOT_PAID);
    setForm(f => ({ ...f, guestName: '', contact: '', notes: '', ...NO_EXTRAS }));
    document.getElementById('guest-name')?.focus();
  });

  return (
    <form className="card p-5" onSubmit={e => { e.preventDefault(); void save.submit(); }}>
      <h2 className="mb-4 text-[21px]">{walkIn ? 'Check a guest in' : 'New reservation'}</h2>
      {save.error && <Notice tone="red">{save.error}</Notice>}
      {saved.length > 0 && !save.error && <Saved guests={saved} onClose={() => setSaved([])} />}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <RoomPicker rooms={rooms} value={form.roomNo} onChange={roomNo => { set({ roomNo }); setPay(NOT_PAID); }} />
        <div className="col-span-full">
          <label htmlFor="guest-name" className="mb-1 block text-[14px] font-semibold">Guest’s name</label>
          <input id="guest-name" className="input" required maxLength={100} autoComplete="off" value={form.guestName} onChange={e => set({ guestName: e.target.value })} />
        </div>
        <SelectField label="Gender" options={GENDERS} value={form.gender} onChange={v => set({ gender: v })} />
        <SelectField label="Age group" options={AGES} value={form.ageCategory} onChange={v => set({ ageCategory: v })} />
        <People people={people} onChange={setFamily} />
        <TextField label="City" maxLength={50} value={form.city} onChange={e => set({ city: e.target.value })} />
        <TextField label="Phone" type="tel" inputMode="tel" maxLength={20} value={form.contact} onChange={e => set({ contact: e.target.value })} />
        {walkIn
          ? <DateField label="Check-in date" required max={today()} value={form.checkIn} onChange={v => set({ checkIn: v })} />
          : <DateField label="Arrives on" required min={today()} value={form.estCheckIn} onChange={v => set({ estCheckIn: v })} />}
        <DateField label="Leaves on" min={arrival || today()} value={form.estCheckOut} onChange={v => set({ estCheckOut: v })} />
        {walkIn && <Bedding value={form} onChange={extras => set(extras)} hint={left} />}
        {price > 0 && <PaymentFields price={total} people={people.length + 1} note={payNote(form)} value={pay} onChange={setPay} />}
        <TextArea label="Notes (optional)" wide rows={2} maxLength={500} value={form.notes} onChange={e => set({ notes: e.target.value })} />
      </div>
      <Button look="main" type="submit" busy={save.busy} icon={walkIn ? Check : CalendarCheck} className="mt-5 w-full">{walkIn ? (people.length ? `Check in ${people.length + 1} guests` : 'Check in') : people.length ? `Save ${people.length + 1} reservations` : 'Save reservation'}</Button>
      {save.question}
    </form>
  );
}

interface Member { guestName: string; gender: string; ageCategory: string }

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

/** What was just saved, with its receipt. */
function Saved({ guests, onClose }: { guests: Booking[]; onClose: () => void }) {
  const [b] = guests;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border border-(--green) p-3 pl-4">
      <CheckCircle2 size={20} className="flex-none text-(--green)" aria-hidden />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold [overflow-wrap:anywhere]">{guests.map(g => g.guestName).join(', ')}</p>
        <p className="text-[14px] text-muted">Booking {b.bookingId}, room {b.roomNo}{b.amountPaid > 0 && `, ${rupees(b.amountPaid)} paid`}</p>
      </div>
      <WhatsAppLink guests={guests} label="Send receipt" />
      <IconButton icon={X} label="Hide this" onClick={onClose} />
    </div>
  );
}

function GuestList({ kind, bookings }: { kind: Kind; bookings: Booking[] }) {
  const [q, setQ] = useState('');
  const [owing, setOwing] = useState(false);
  const [limit, setLimit] = useState(50);
  const [move, setMove] = useState<Move>(null);
  const walkIn = kind === 'Walk-In';
  const owe = bookings.filter(b => b.status === (walkIn ? 'Checked In' : 'Reserved') && amountDue(b) > 0).length;
  const onlyOwing = owing && owe > 0;
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (b: Booking) => ({ overdue: 0, today: 1, none: 2 })[dueState(b) ?? 'none'];
    return bookings
      .filter(b => b.status === (walkIn ? 'Checked In' : 'Reserved'))
      .filter(b => !onlyOwing || amountDue(b) > 0)
      .filter(b => words.every(w => `${b.guestName} ${b.roomNo} ${b.city} ${b.contact}`.toLowerCase().includes(w)))
      .sort((a, b) => rank(a) - rank(b) || (walkIn ? 0 : a.estCheckIn.localeCompare(b.estCheckIn)));
  }, [bookings, q, walkIn, onlyOwing]);

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="text-[21px]">{walkIn ? 'Guests staying' : 'Reservations'} <span className="font-normal text-muted">{list.length}</span></h2>
        <SearchBox label="Name, room, city or phone" className="flex-1 basis-52 sm:max-w-72" value={q} onChange={setQ} />
        {owe > 0 && <button className="toggle-chip" aria-pressed={onlyOwing} onClick={() => setOwing(o => !o)}>Not paid <span className="font-normal">{owe}</span></button>}
      </div>
      {list.length ? <>
        <ul>{list.slice(0, limit).map(b => <GuestRow key={b.id} booking={b} room act={setMove} all={bookings} />)}</ul>
        {list.length > limit && <div className="border-t border-line p-4 text-center"><Button small onClick={() => setLimit(n => n + 100)}>Show more</Button></div>}
      </> : <Empty icon={walkIn ? Users : CalendarCheck} title={q ? 'No match' : walkIn ? 'No one is checked in' : 'No reservations'} />}
      <MoveDialog move={move} onClose={() => setMove(null)} />
    </section>
  );
}
