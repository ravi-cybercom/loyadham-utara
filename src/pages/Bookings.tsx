import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarCheck, Check, CheckCircle2, FileUp, Users, X } from 'lucide-react';
import { today } from '../../shared/dates';
import { AGES, amountDue, dueState, GENDERS, rupees } from '../../shared/rules';
import type { Bedding as Counts, Booking, Requests, RoomWithCounts } from '../../shared/types';
import { GuestRow, MoveDialog, useBeddingKinds, useBeddingLeft, useForceable, WhatsAppLink, type Move } from '../components/bookings';
import { ImportDialog } from '../components/excel';
import { DateField, SearchBox, SelectField } from '../components/fields';
import { NOT_PAID, payBody, PaymentFields, payNote } from '../components/payments';
import { BadgeField, useBadges } from '../components/badge';
import { CityField } from '../components/city';
import { roomsOf } from '../components/family';
import { ALL_SAME, ownPhone, People, type Member } from '../components/people';
import { RoomPlanFields, useRoomPlan } from '../components/roomplan';
import RequestList, { shareOut } from '../components/requests';
import { PassDialog, ScanButton } from '../components/scan';
import { toast } from '../components/toast';
import { Bedding, Button, Count, Editable, Empty, IconButton, Loaded, Notice, PageHead, PhoneField, Segments, TextArea } from '../components/ui';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';

type Kind = 'Walk-In' | 'Reservation';
type Tab = Kind | 'Requests';

export default function Bookings() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = ({ reservations: 'Reservation', requests: 'Requests' } as const)[params.get('tab') ?? ''] ?? 'Walk-In';
  const active = useApi<Booking[]>('/api/bookings/active');
  const rooms = useApi<RoomWithCounts[]>('/api/rooms');
  const asked = useApi<Requests>('/api/requests').data?.requests.filter(r => r.status === 'New').length;
  const held = active.data?.filter(b => b.status === 'Reserved').length;
  const [importing, setImporting] = useState(false);
  const [move, setMove] = useState<Move>(null);
  const pass = params.get('pass') ?? '';
  const setPass = (id: string) => setParams(old => { const next = new URLSearchParams(old); if (id) next.set('pass', id); else next.delete('pass'); return next; }, { replace: true });
  const [approved, setApproved] = useState<Booking[]>([]);
  const go = (t: Tab) => { setApproved([]); setParams(t === 'Walk-In' ? {} : { tab: t === 'Requests' ? 'requests' : 'reservations' }, { replace: true }); };

  return (
    <>
      <PageHead title="Bookings">
        <Segments<Tab> label="Kind of booking" value={tab} onChange={go}
          options={[{ value: 'Walk-In', label: 'Check in now' }, { value: 'Reservation', label: 'Reservations', count: held }, { value: 'Requests', label: 'Requests', count: asked || undefined }]} />
        {tab !== 'Requests' && <ScanButton onFound={setPass} />}
        {tab !== 'Requests' && <Button edits icon={FileUp} onClick={() => setImporting(true)}>Import</Button>}
      </PageHead>
      {tab === 'Requests' ? (
        <div className="max-w-3xl">
          {approved.length > 0 && <Saved guests={approved} onClose={() => setApproved([])} />}
          <RequestList rooms={rooms.data ?? []} onSaved={setApproved} />
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <Loaded state={rooms}>{list => <BookingForm key={`${tab}-${params.get('room')}`} kind={tab} rooms={list} room={params.get('room') ?? ''} />}</Loaded>
          <Loaded state={active}>{list => <GuestList key={tab} kind={tab} bookings={list} />}</Loaded>
        </div>
      )}
      {pass && <PassDialog key={pass} id={pass} act={setMove} onClose={() => setPass('')} />}
      <MoveDialog move={move} onClose={() => setMove(null)} />
      {importing && <ImportDialog kind="guests" onClose={() => setImporting(false)} />}
    </>
  );
}

const blank = (kind: Kind) => ({
  guestName: '', gender: 'Male', ageCategory: 'Adult', city: '', contact: '',
  checkIn: kind === 'Walk-In' ? today() : '', estCheckIn: kind === 'Reservation' ? today() : '', estCheckOut: '', notes: '', badge: '', bedding: {} as Counts,
});

function BookingForm({ kind, rooms, room }: { kind: Kind; rooms: RoomWithCounts[]; room: string }) {
  const [form, setForm] = useState(() => ({ ...blank(kind), gender: (rooms.find(r => r.number === room)?.forGender || 'Male') as string }));
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const walkIn = kind === 'Walk-In';
  const [people, setPeople] = useState<Member[]>([]);
  const [same, setSame] = useState(ALL_SAME);
  // Until someone picks a gender, a men's or women's room picks it for them
  const [picked, setPicked] = useState(false);
  const everyone = [form, ...people];
  const plan = useRoomPlan(rooms, everyone, rooms.some(r => r.number === room && r.active) ? room : '', !picked && !people.length);
  const total = plan.prices.reduce((a, b) => a + b, 0);
  const [pay, setPay] = useState(NOT_PAID);
  // The full amount follows the rooms and the number of people; an amount someone typed stays
  const [was, setWas] = useState(total);
  if (was !== total) {
    setWas(total);
    if (pay.paid && pay.amount === String(was)) setPay({ ...pay, amount: String(total) });
  }
  const arrival = walkIn ? form.checkIn : form.estCheckIn;
  const [saved, setSaved] = useState<Booking[]>([]);
  const kinds = useBeddingKinds();
  const badges = useBadges();
  const left = useBeddingLeft(kinds);

  const save = useForceable(async force => {
    const [roomNo, ...theirs] = plan.roomNos;
    const members = people.map((p, i) => ({
      guestName: p.guestName, gender: p.gender, ageCategory: p.ageCategory, ...ownPhone(p, same), roomNo: theirs[i],
      ...(same.badge ? {} : { badge: p.badge }),
      ...(same.dates ? {} : { ...(walkIn ? {} : { estCheckIn: p.arrive }), estCheckOut: p.leave }),
    }));
    const b = await api<Booking>('POST', '/api/bookings', { ...form, roomNo, people: members, ...(total ? payBody(pay) : {}), bookingType: kind, force });
    refresh();
    toast(`${b.guestName}${people.length ? ` and ${people.length} more are` : ' is'} ${walkIn ? 'checked in to' : 'booked into'} ${[...new Set(plan.roomNos)].join(', ')}`);
    // The receipt needs only what the form just sent
    setSaved(shareOut(b, everyone.map((p, i) => ({
      guestName: i ? p.guestName : b.guestName, roomNo: plan.roomNos[i],
      ...(i && !same.dates ? { ...(walkIn ? {} : { estCheckIn: people[i - 1].arrive }), estCheckOut: people[i - 1].leave } : {}),
    })), total, pay));
    // Everything starts empty again for the next guest
    setForm(blank(kind));
    setPeople([]);
    setSame(ALL_SAME);
    setPicked(false);
    plan.reset();
    setPay(NOT_PAID);
    // After the question about a full room is gone, if there was one
    setTimeout(() => document.getElementById('guest-name')?.focus(), 50);
  });
  const roomFields = <RoomPlanFields plan={plan} onPick={r => {
    setPay(NOT_PAID);
    if (plan.free && r.forGender && form.ageCategory !== 'Child') set({ gender: r.forGender });
  }} />;

  return (
    <form className="card p-5" onSubmit={e => { e.preventDefault(); void save.submit(); }}>
      <h2 className="mb-4 text-[21px]">{walkIn ? 'Check a guest in' : 'New reservation'}</h2>
      {save.error && <Notice tone="red">{save.error}</Notice>}
      {saved.length > 0 && !save.error && <Saved guests={saved} onClose={() => setSaved([])} />}
      <Editable>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {!plan.mixed && roomFields}
        <div className="col-span-full">
          <label htmlFor="guest-name" className="mb-1 block text-[14px] font-semibold">Guest’s name</label>
          <input id="guest-name" className="input" required maxLength={100} autoComplete="off" value={form.guestName} onChange={e => set({ guestName: e.target.value })} />
        </div>
        <SelectField label="Gender" options={GENDERS} value={form.gender} onChange={v => { set({ gender: v }); setPicked(true); }} />
        <SelectField label="Age group" options={AGES} value={form.ageCategory} onChange={v => set({ ageCategory: v })} />
        <CityField value={form.city} onChange={city => set({ city })} />
        <PhoneField value={form.contact} onChange={contact => set({ contact })} />
        {walkIn
          ? <DateField label="Check-in date" required max={today()} value={form.checkIn} onChange={v => set({ checkIn: v })} />
          : <DateField label="Arrives on" required min={today()} value={form.estCheckIn} onChange={v => set({ estCheckIn: v })} />}
        <DateField label="Leaves on" min={arrival || today()} value={form.estCheckOut} onChange={v => set({ estCheckOut: v })} />
        <BadgeField badges={badges} value={form.badge} onChange={badge => set({ badge })} />
        <People badges={badges} badge={form.badge} people={people} days={{ arrive: arrival, leave: form.estCheckOut }} same={same} onChange={setPeople} onSame={setSame} arrives={!walkIn} />
        {plan.mixed && roomFields}
        {walkIn && <Bedding kinds={kinds} value={form.bedding} onChange={bedding => set({ bedding })} hint={left} />}
        {total > 0 && <PaymentFields price={total} people={people.length + 1} note={payNote({ guestName: form.guestName, roomNo: plan.roomNos[0] })} value={pay} onChange={setPay} />}
        <TextArea label="Notes (optional)" wide rows={2} maxLength={500} value={form.notes} onChange={e => set({ notes: e.target.value })} />
      </div>
      <Button look="main" type="submit" busy={save.busy} icon={walkIn ? Check : CalendarCheck} className="mt-5 w-full">{walkIn ? (people.length ? `Check in ${people.length + 1} guests` : 'Check in') : people.length ? `Save ${people.length + 1} reservations` : 'Save reservation'}</Button>
      </Editable>
      {save.question}
    </form>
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
        <p className="text-[14px] text-muted">Booking {b.bookingId}, {roomsOf(guests)}{b.amountPaid > 0 && `, ${rupees(b.amountPaid)} paid`}</p>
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
      .filter(b => words.every(w => `${b.guestName} ${b.roomNo} ${b.city} ${b.contact} ${b.badge}`.toLowerCase().includes(w)))
      .sort((a, b) => rank(a) - rank(b) || (walkIn ? 0 : a.estCheckIn.localeCompare(b.estCheckIn)));
  }, [bookings, q, walkIn, onlyOwing]);

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="text-[21px]">{walkIn ? 'Guests staying' : 'Reservations'} <Count n={list.length} /></h2>
        <SearchBox label="Name, room, city or phone" className="flex-1 basis-52 sm:max-w-72" value={q} onChange={setQ} />
        {owe > 0 && <button className="toggle-chip" aria-pressed={onlyOwing} onClick={() => setOwing(o => !o)}>Not paid <span className="font-normal">{owe}</span></button>}
      </div>
      {list.length ? <>
        <ul>{list.slice(0, limit).map(b => <GuestRow key={b.id} booking={b} act={setMove} all={bookings} />)}</ul>
        {list.length > limit && <div className="border-t border-line p-4 text-center"><Button small onClick={() => setLimit(n => n + 100)}>Show more</Button></div>}
      </> : <Empty icon={walkIn ? Users : CalendarCheck} title={q ? 'No match' : walkIn ? 'No one is checked in' : 'No reservations'} />}
      <MoveDialog move={move} onClose={() => setMove(null)} />
    </section>
  );
}
