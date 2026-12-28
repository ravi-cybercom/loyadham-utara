// Pieces that more than one page uses to show and move bookings.
import { useMemo, useRef, useState } from 'react';
import { BedDouble, Check, Clock, MessageCircle, TriangleAlert } from 'lucide-react';
import { showDate, showNear, today } from '../../shared/dates';
import { ROUTES } from '../../shared/access';
import { addUp, amountDue, bedsFor, beddingCount, beddingText, dueOut, dueState, occupancyStatus, rupees, withOwn } from '../../shared/rules';
import type { Bedding as Counts, BeddingState, Booking, Nights, RoomWithCounts, Settings } from '../../shared/types';
import { api, HttpError } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useCan, useEvent, useOver } from '../lib/session';
import { familyOf, receipt, whatsApp } from '../lib/whatsapp';
import EditDialog from './editbooking';
import { comesToo, FamilyList, leavesToo, roomsOf, useFamily } from './family';
import { Drop } from './fields';
import { NOT_PAID, PayChip, PayDialog, payBody, PaymentFields, payNote } from './payments';
import { toast } from './toast';
import { Badge, Bedding, Button, Chip, Confirm, Dialog, Field, Notice, Switch, useAction } from './ui';


/** A line may break between these facts, never inside one. */
export const Facts = ({ of }: { of: string[] }) => {
  const facts = of.filter(Boolean);
  return facts.map((f, i) => <span key={i}><span className="whitespace-nowrap">{f}{i < facts.length - 1 && ','}</span> </span>);
};

const person = (b: Pick<Booking, 'gender' | 'ageCategory' | 'city'>) => [b.ageCategory === 'Child' ? `Child (${b.gender.toLowerCase()})` : b.gender, b.city].filter(Boolean);

export function DueChip({ booking }: { booking: Booking }) {
  const due = dueState(booking);
  if (!due) return null;
  const leaving = booking.status === 'Checked In';
  return due === 'overdue'
    ? <Chip tone="red" icon={TriangleAlert}>{leaving ? 'Overdue' : 'Late'}</Chip>
    : <Chip tone="amber" icon={Clock}>{leaving ? 'Leaves today' : 'Arrives today'}</Chip>;
}

const stayLine = (b: Booking) => [
  b.status === 'Reserved' ? `Arrives ${showNear(b.estCheckIn)}` : `Since ${showNear(b.checkIn)}`,
  dueOut(b) && `leaves ${showNear(dueOut(b))}`,
];

/** What those who still owe have paid so far */
const partOf = (all: Booking[]) => all.reduce((n, b) => n + (amountDue(b) ? b.amountPaid : 0), 0);
const dueOf = (all: Booking[]) => all.reduce((n, b) => n + amountDue(b), 0);
/** "Asha Patel" or "Asha Patel and 2 others" */
const whom = (all: Booking[]) => (all.length === 1 ? all[0].guestName : `${all[0].guestName} and ${all.length - 1} ${all.length === 2 ? 'other' : 'others'}`);
const areIs = (all: Booking[]) => (all.length === 1 ? 'is' : 'are');

const NO_KINDS: string[] = [];
/** The kinds of bedding that this event has, in the order of Settings */
export const useBeddingKinds = () => useApi<Settings>('/api/settings').data?.beddingKinds ?? NO_KINDS;

/** How much bedding is left to give, once someone has filled in how much there is. */
export function useBeddingLeft(kinds: string[]) {
  const allowed = useCan(ROUTES['GET /api/bedding']);
  const data = useApi<BeddingState>(allowed && kinds.length ? '/api/bedding' : null).data;
  const left = kinds.filter(k => data?.stock[k]).map(k => `${data!.stock[k] - (data!.out[k] ?? 0) - (data!.missing[k] ?? 0)} × ${k}`);
  return left.length ? `Left to give: ${left.join(', ')}` : undefined;
}

export function CheckInDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const kinds = useBeddingKinds();
  const [bedding, setBedding] = useState<Counts>({});
  const [pay, setPay] = useState(NOT_PAID);
  const family = useFamily(booking, comesToo);
  const left = useBeddingLeft(kinds);
  const due = dueOf(family.all);
  const save = useForceable(async force => {
    await api('POST', `/api/bookings/${booking.id}/check-in`, { bedding, ...payBody(pay), family: family.ids, force });
    refresh();
    toast(`${whom(family.all)} ${areIs(family.all)} checked in`);
    onClose();
  });
  return (
    <Dialog title={`Check in ${whom(family.all)}`} note={`Room ${booking.roomNo}`} width={460} onClose={onClose}
      onSubmit={save.submit}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={save.busy} icon={Check}>Check in</Button></>}>
      {save.error && <Notice tone="red">{save.error}</Notice>}
      {booking.estCheckIn > today() && <Notice tone="amber">They are expected on {showDate(booking.estCheckIn)}, not today.</Notice>}
      <p className="mb-4 text-muted">{person(booking).join(', ')}</p>
      <div className="space-y-4">
        <FamilyList family={family} onChange={() => setPay(NOT_PAID)} />
        {due > 0 ? <PaymentFields price={due} people={family.all.length} before={partOf(family.all)} note={payNote(booking)} value={pay} onChange={setPay} /> : booking.paid && <PayChip booking={booking} />}
        <Bedding kinds={kinds} value={bedding} onChange={setBedding} hint={left} />
      </div>
      {save.question}
    </Dialog>
  );
}

export function CheckOutDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const family = useFamily(booking, leavesToo);
  const kinds = useBeddingKinds();
  const given = addUp(family.all.map(b => b.bedding));
  const due = dueOf(family.all);
  const [pay, setPay] = useState(NOT_PAID);
  const [back, setBack] = useState(true);
  const [missing, setMissing] = useState<Counts>({});
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Check out ${whom(family.all)}?`} width={440} onClose={onClose}
      onSubmit={() => run(async () => {
        await api('POST', `/api/bookings/${booking.id}/check-out`, { ...payBody(pay), family: family.ids, missing: back ? {} : missing });
        refresh();
        toast(`${whom(family.all)} ${areIs(family.all)} checked out`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Check out</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <div className="space-y-4">
        <p>{family.all.length > 1 ? `This frees ${family.all.length} beds in ${roomsOf(family.all)}.` : `This frees their bed in room ${booking.roomNo}.`}</p>
        <FamilyList family={family} onChange={() => { setPay(NOT_PAID); setMissing({}); setBack(true); }} />
        {beddingCount(given) > 0 && <div className="space-y-3 rounded-[14px] border border-line p-4">
          <Switch label="All bedding is back" hint={`They were given ${beddingText(given, kinds)}`} checked={back} onChange={on => { setBack(on); setMissing(on ? {} : given); }} />
          {!back && <Bedding title="Not returned" kinds={withOwn(kinds, given).filter(k => given[k])} max={given} value={missing} onChange={setMissing} />}
        </div>}
        {due > 0 && <div>
          {!pay.paid && <Notice tone="amber">{rupees(due)} is not paid yet. If they leave without paying, it stays on the not paid list.</Notice>}
          <PaymentFields price={due} people={family.all.length} before={partOf(family.all)} note={payNote(booking)} value={pay} onChange={setPay} />
        </div>}
      </div>
    </Dialog>
  );
}

export function CancelDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [refunded, setRefunded] = useState(false);
  const family = useFamily(booking, () => false);
  const several = family.all.length > 1;
  const paid = family.all.reduce((n, b) => n + b.amountPaid, 0);
  return (
    <Confirm title={`Cancel ${booking.guestName}’s reservation?`} action={several ? `Cancel ${family.all.length} reservations` : 'Cancel reservation'} look="danger" onClose={onClose} onConfirm={async () => {
      await api('POST', `/api/bookings/${booking.id}/cancel`, { refunded, family: family.ids });
      refresh();
      toast(several ? 'The reservations are cancelled' : 'The reservation is cancelled');
    }}>
      <div className="space-y-4">
        <p>{several ? `${family.all.length} beds in ${roomsOf(family.all)} become free. The bookings stay in Guests as cancelled.` : `The bed in room ${booking.roomNo} becomes free. The booking stays in Guests as cancelled.`}</p>
        <FamilyList family={family} />
        {paid > 0 && <div className="border-t border-line pt-3">
          <Switch label={`Give back ${rupees(paid)}`} hint={refunded ? 'It no longer counts as money received' : 'Off: you keep the money, and it stays in the reports'} checked={refunded} onChange={setRefunded} />
        </div>}
      </div>
    </Confirm>
  );
}

export type Move = { kind: 'in' | 'out' | 'cancel' | 'pay' | 'edit'; booking: Booking } | null;

export function MoveDialog({ move, onClose }: { move: Move; onClose: () => void }) {
  if (!move) return null;
  if (move.kind === 'in') return <CheckInDialog booking={move.booking} onClose={onClose} />;
  if (move.kind === 'out') return <CheckOutDialog booking={move.booking} onClose={onClose} />;
  if (move.kind === 'edit') return <EditDialog booking={move.booking} onClose={onClose} />;
  if (move.kind === 'pay') return <PayDialog booking={move.booking} onClose={onClose} />;
  return <CancelDialog booking={move.booking} onClose={onClose} />;
}

/** Opens WhatsApp with their receipt written; the desk presses Send there. */
export function WhatsAppLink({ guests, label }: { guests: Booking[]; label?: string }) {
  const event = useEvent();
  if (!event) return null;
  const props = { href: whatsApp(guests[0].contact, receipt(guests, event)), target: '_blank', rel: 'noopener noreferrer' };
  if (label) return <a {...props} className="btn btn-quiet btn-small"><MessageCircle size={17} aria-hidden />{label}</a>;
  const name = `Send ${guests[0].guestName}’s receipt on WhatsApp`;
  return <a {...props} className="icon-btn" aria-label={name} title={name}><MessageCircle size={19} aria-hidden /></a>;
}

/** Their name; pressing it opens their details, for those who may change them. */
function GuestName({ booking: b, act }: { booking: Booking; act?: (m: Move) => void }) {
  const over = useOver();
  const canEdit = useCan(ROUTES['PUT /api/bookings/:id']) && !over;
  return act && canEdit
    ? <button className="link py-0.5 text-left font-semibold [overflow-wrap:anywhere]" aria-label={`Edit ${b.guestName}’s booking`} title="See and change the details" onClick={() => act({ kind: 'edit', booking: b })}>{b.guestName}</button>
    : <span className="font-semibold [overflow-wrap:anywhere]">{b.guestName}</span>;
}

function NextStep({ booking: b, act }: { booking: Booking; act: (m: Move) => void }) {
  return b.status === 'Reserved' ? <>
    <Button edits small onClick={() => act({ kind: 'cancel', booking: b })} aria-label={`Cancel ${b.guestName}’s reservation`}>Cancel</Button>
    <Button edits small look="main" onClick={() => act({ kind: 'in', booking: b })} aria-label={`Check in ${b.guestName}`}>Check in</Button>
  </> : <Button edits small onClick={() => act({ kind: 'out', booking: b })} aria-label={`Check out ${b.guestName}`}>Check out</Button>;
}

/** Everyone in one room. */
export function RoomGuests({ bookings, act }: { bookings: Booking[]; act?: (m: Move) => void }) {
  return (
    <table className="table table-cards">
      <thead><tr><th>Guest</th><th>City</th><th>Arrival</th><th>Check-out</th>{act && <th>Receipt</th>}{act && <th><span className="sr-only">Actions</span></th>}</tr></thead>
      <tbody>
        {bookings.map(b => (
          <tr key={b.id}>
            <td className="lead"><div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <GuestName booking={b} act={act} />
                <Badge name={b.badge} />
                {b.status === 'Reserved' && <Chip tone="blue">Reserved</Chip>}
                <DueChip booking={b} />
                <PayChip booking={b} onPay={act && (() => act({ kind: 'pay', booking: b }))} />
              </div>
              <div className="mt-0.5 text-[14px] font-normal text-muted"><Facts of={[b.contact, b.gender, b.ageCategory]} /></div>
            </div></td>
            <td data-label="City" className="[overflow-wrap:anywhere]">{b.city || <span className="text-muted">–</span>}</td>
            <td data-label="Arrival" className="whitespace-nowrap">{showDate(b.status === 'Reserved' ? b.estCheckIn : b.checkIn)}</td>
            <td data-label="Check-out" className="whitespace-nowrap">{showDate(dueOut(b))}</td>
            {act && <td data-label="Receipt" className="max-md:items-center"><WhatsAppLink guests={familyOf(b, bookings)} /></td>}
            {act && <td className="actions"><div className="flex items-center gap-2 max-md:w-full max-md:[&>button]:flex-1 md:justify-end">
              <NextStep booking={b} act={act} />
            </div></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One guest with the button for what comes next. `all` is the list to find their family in. */
export function GuestRow({ booking: b, act, all }: { booking: Booking; act?: (m: Move) => void; all: Booking[] }) {
  const family = familyOf(b, all);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 last:border-0">
      <span className="grid min-h-11 w-16 flex-none place-items-center rounded-[11px] bg-sunken px-1 text-center text-[14px] leading-tight font-semibold [overflow-wrap:anywhere]"><span className="sr-only">Room</span>{b.roomNo}</span>
      <div className="min-w-0 flex-1 basis-52">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <GuestName booking={b} act={act} />
          <Badge name={b.badge} />
          <DueChip booking={b} />
          <PayChip booking={b} />
        </div>
        <div className="text-[14px] text-muted"><Facts of={[...person(b), b.contact]} /></div>
        <div className="text-[14px] text-muted"><Facts of={stayLine(b)} /></div>
      </div>
      {act && (
        <div className="ml-auto flex items-center gap-2 max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:px-2">
          <WhatsAppLink guests={family} />
          {amountDue(b) > 0 && <Button edits small onClick={() => act({ kind: 'pay', booking: b })} aria-label={`Take payment from ${b.guestName}`}>Take payment</Button>}
          <NextStep booking={b} act={act} />
        </div>
      )}
    </li>
  );
}

// ── Choosing a room ───────────────────────────────────────────────────────────
/** `nights` are the days the bed is for, where the event counts beds by date; without them it's about today. */
export function bedsText(r: RoomWithCounts, nights?: Nights[]) {
  const free = r.capacity - bedsFor(r, nights).taken;
  if (!r.active) return { text: 'Closed', tone: 'grey' as const };
  if (free > 0) return { text: `${free} free`, tone: 'green' as const };
  return free === 0 ? { text: 'Full', tone: 'red' as const } : { text: `Over by ${-free}`, tone: 'purple' as const };
}

/** Type part of a room number or a building name, then pick from the list. */
/** Who sleeps in this room, where it isn't for everyone. */
export const ForChip = ({ room }: { room: Pick<RoomWithCounts, 'forGender'> }) => (room.forGender ? <Chip tone={room.forGender === 'Male' ? 'blue' : 'purple'}>{FOR[room.forGender]}</Chip> : null);
export const FOR = { '': 'Anyone', Male: 'Men', Female: 'Women' } as const;

export function RoomPicker({ rooms, value, onChange, repairs, nights, label = 'Room' }: {
  rooms: RoomWithCounts[]; value: string; onChange: (roomNo: string) => void; /** for a ticket, closed rooms count too */ repairs?: boolean; /** the days they stay */ nights?: Nights[]; label?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const open = text !== null;
  const picked = rooms.find(r => r.number === value);
  const found = useMemo(() => {
    const words = (text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    return rooms.filter(r => r.active || repairs)
      .filter(r => words.every(w => `${r.number} ${r.number.replace(/\W/g, '')} ${r.dormName} ${r.type} ${r.forGender && FOR[r.forGender]}`.toLowerCase().includes(w)));
  }, [rooms, text, repairs]);

  const pick = (r: RoomWithCounts) => { onChange(r.number); setText(null); };
  const go = (i: number) => {
    const next = Math.max(0, Math.min(found.length - 1, i));
    setAt(next);
    document.getElementById(`${input.current?.id}-${next}`)?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <Field label={label} wide={!repairs} hint={picked && !open && !repairs && <RoomHint room={picked} nights={nights} />}>
      {id => (
        <div>
          <input ref={input} id={id} className="input" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
            aria-activedescendant={open && found[at] ? `${id}-${at}` : undefined} autoComplete="off" required
            placeholder={repairs ? 'Choose a room' : 'Room number or building'} value={text ?? (picked ? `${picked.number}, ${picked.dormName || picked.type}` : value)}
            onFocus={e => { setText(''); setAt(0); e.target.select(); }}
            onBlur={() => setText(null)}
            onChange={e => { setText(e.target.value); setAt(0); }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); if (open) go(at + 1); else setText(''); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); go(at - 1); }
              else if (e.key === 'Enter' && open) { e.preventDefault(); if (found[at]) pick(found[at]); }
              else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setText(null); }
            }} />
          {open && (
            <Drop anchor={input} list id={`${id}-list`} role="listbox" aria-label="Rooms">
              {found.map((r, i) => {
                const beds = bedsText(r, nights);
                return (
                  <div key={r.id} id={`${id}-${i}`} role="option" aria-selected={i === at} data-at={i === at || undefined} className="option !font-normal" onClick={() => pick(r)}>
                    <span className="font-semibold">{r.number}</span>
                    <span className="min-w-0 flex-1 truncate text-[14px] text-muted">{r.dormName}, {r.type}{r.price > 0 && `, ${rupees(r.price)}`}</span>
                    {bedsFor(r, nights).badges.map(b => <Badge key={b} name={b} />)}
                    <ForChip room={r} />
                    <Chip tone={beds.tone}>{beds.text}</Chip>
                  </div>
                );
              })}
              {!found.length && <div className="px-3 py-2.5 text-muted">{rooms.length ? 'No open room matches' : 'Add a room first, on the Rooms page'}</div>}
            </Drop>
          )}
        </div>
      )}
    </Field>
  );
}

function RoomHint({ room, nights }: { room: RoomWithCounts; nights?: Nights[] }) {
  const { taken, day, badges } = bedsFor(room, nights);
  const status = occupancyStatus(taken, room.capacity);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="flex gap-1.5"><BedDouble size={15} className="mt-0.5 flex-none" aria-hidden /><span>      {room.price > 0 ? `${rupees(room.price)} for each guest, ` : 'No charge, '}{taken} of {room.capacity} beds taken{day && ` on ${showDate(day)}`}{status === 'Full' || status === 'Overbooked' ? ', so you’ll be asked before adding more' : ''}</span></span>
      {badges.map(b => <Badge key={b} name={b} />)}
      <ForChip room={room} />
    </span>
  );
}

/**
 * Saves a booking, and asks first when the room is already full or has an important guest.
 * Returns what to show for that question, if anything.
 */
export function useForceable(send: (force: boolean) => Promise<void>) {
  const action = useAction();
  const [asked, setAsked] = useState<{ lines: string[]; full: boolean; kept: boolean } | null>(null);
  const submit = () => action.run(async () => {
    try {
      await send(false);
    } catch (e) {
      const code = e instanceof HttpError ? e.code ?? '' : '';
      const [full, kept] = [code.includes('ROOM_FULL'), code.includes('ROOM_KEPT')];
      if (!full && !kept) throw e;
      setAsked({ lines: (e as HttpError).message.split('; '), full, kept });
    }
  });
  const many = (asked?.lines.length ?? 0) > 1;
  const question = asked && (
    <Confirm title={asked.full && asked.kept ? 'Add them anyway?' : asked.kept ? 'Share the room with this guest?' : many ? 'Overbook these rooms?' : 'Overbook this room?'}
      action="Add anyway" onClose={() => setAsked(null)} onConfirm={() => send(true)}>
      {asked.lines.map(line => <span key={line} className="mb-1 block [overflow-wrap:anywhere]">{line}</span>)}
      {asked.full && <span className="block">{many ? 'These rooms will show as overbooked.' : 'The room will show as overbooked.'}</span>}
    </Confirm>
  );
  return { ...action, submit, question };
}

