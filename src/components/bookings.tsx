// Pieces that more than one page uses to show and move bookings.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { BedDouble, Check, Clock, TriangleAlert } from 'lucide-react';
import { showNear } from '../../shared/dates';
import { amountDue, dueOut, dueState, occupancyStatus, rupees } from '../../shared/rules';
import type { Booking, RoomWithCounts } from '../../shared/types';
import { api, HttpError } from '../lib/api';
import { refresh } from '../lib/data';
import { Drop } from './fields';
import { NOT_PAID, PayChip, PayDialog, payBody, PaymentFields } from './payments';
import { toast } from './toast';
import { Bedding, Button, Chip, Confirm, Dialog, Field, NO_EXTRAS, Notice, Switch, useAction } from './ui';

const THINGS = [['mattress', 'mattresses'], ['pillow', 'pillows'], ['blanket', 'blankets']] as const;
/** "2 mattresses, 1 pillow", or nothing when none was given */
export const beddingText = (b: Pick<Booking, 'mattress' | 'pillow' | 'blanket'>) =>
  THINGS.filter(([one]) => b[one]).map(([one, many]) => `${b[one]} ${b[one] === 1 ? one : many}`).join(', ');

/** A line may break between these facts, never inside one. */
const Facts = ({ of }: { of: string[] }) => {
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

export function CheckInDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [extras, setExtras] = useState(NO_EXTRAS);
  const [pay, setPay] = useState(NOT_PAID);
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Check in ${booking.guestName}`} note={`Room ${booking.roomNo}`} width={460} onClose={onClose}
      onSubmit={() => run(async () => {
        await api('POST', `/api/bookings/${booking.id}/check-in`, { ...extras, ...payBody(pay) });
        refresh();
        toast(`${booking.guestName} is checked in`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy} icon={Check}>Check in</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <p className="mb-4 text-muted">{person(booking).join(', ')}</p>
      <div className="space-y-4">
        {amountDue(booking) > 0 ? <PaymentFields price={booking.price} value={pay} onChange={setPay} /> : booking.paid && <PayChip booking={booking} />}
        <Bedding value={extras} onChange={setExtras} />
      </div>
    </Dialog>
  );
}

export function CheckOutDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const items = beddingText(booking);
  const due = amountDue(booking);
  const [pay, setPay] = useState(NOT_PAID);
  const { busy, error, run } = useAction();
  return (
    <Dialog title={`Check out ${booking.guestName}?`} width={420} onClose={onClose}
      onSubmit={() => run(async () => {
        await api('POST', `/api/bookings/${booking.id}/check-out`, payBody(pay));
        refresh();
        toast(`${booking.guestName} is checked out`);
        onClose();
      })}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={busy}>Check out</Button></>}>
      {error && <Notice tone="red">{error}</Notice>}
      <p>This frees their bed in room {booking.roomNo}.</p>
      {items && <p className="mt-2">Bedding to collect: <strong>{items}</strong>.</p>}
      {due > 0 && <div className="mt-4">
        {!pay.paid && <Notice tone="amber">{rupees(due)} is not paid yet. If they leave without paying, it stays on the not paid list.</Notice>}
        <PaymentFields price={due} value={pay} onChange={setPay} />
      </div>}
    </Dialog>
  );
}

export function CancelDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [refunded, setRefunded] = useState(false);
  return (
    <Confirm title={`Cancel ${booking.guestName}’s reservation?`} action="Cancel reservation" look="danger" onClose={onClose} onConfirm={async () => {
      await api('POST', `/api/bookings/${booking.id}/cancel`, { refunded });
      refresh();
      toast('The reservation is cancelled');
    }}>
      The bed in room {booking.roomNo} becomes free. The booking stays in History as cancelled.
      {booking.paid && booking.amountPaid > 0 && <div className="mt-4 border-t border-line pt-3">
        <Switch label={`Give back ${rupees(booking.amountPaid)}`} hint={refunded ? 'It no longer counts as money received' : 'Off: you keep the money, and it stays in the reports'} checked={refunded} onChange={setRefunded} />
      </div>}
    </Confirm>
  );
}

export type Move = { kind: 'in' | 'out' | 'cancel' | 'pay'; booking: Booking } | null;

export function MoveDialog({ move, onClose }: { move: Move; onClose: () => void }) {
  if (!move) return null;
  if (move.kind === 'in') return <CheckInDialog booking={move.booking} onClose={onClose} />;
  if (move.kind === 'out') return <CheckOutDialog booking={move.booking} onClose={onClose} />;
  if (move.kind === 'pay') return <PayDialog booking={move.booking} onClose={onClose} />;
  return <CancelDialog booking={move.booking} onClose={onClose} />;
}

/** One guest with the button for what comes next. */
export function GuestRow({ booking: b, room, act, children }: { booking: Booking; room?: boolean; act?: (m: Move) => void; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 last:border-0">
      {room && <span className="grid min-h-11 w-16 flex-none place-items-center rounded-[11px] bg-sunken px-1 text-center text-[14px] leading-tight font-semibold [overflow-wrap:anywhere]"><span className="sr-only">Room</span>{b.roomNo}</span>}
      <div className="min-w-0 flex-1 basis-52">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold [overflow-wrap:anywhere]">{b.guestName}</span>
          {b.status === 'Reserved' && !room && <Chip tone="blue">Reserved</Chip>}
          <DueChip booking={b} />
          <PayChip booking={b} />
        </div>
        <div className="text-[14px] text-muted"><Facts of={[...person(b), b.contact]} /></div>
        <div className="text-[14px] text-muted"><Facts of={stayLine(b)} /></div>
        {children}
      </div>
      {act && (
        <div className="ml-auto flex gap-2 max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:px-2">
          {amountDue(b) > 0 && <Button small onClick={() => act({ kind: 'pay', booking: b })} aria-label={`Take payment from ${b.guestName}`}>Take payment</Button>}
          {b.status === 'Reserved' ? <>
            <Button small onClick={() => act({ kind: 'cancel', booking: b })} aria-label={`Cancel ${b.guestName}’s reservation`}>Cancel</Button>
            <Button small look="main" onClick={() => act({ kind: 'in', booking: b })} aria-label={`Check in ${b.guestName}`}>Check in</Button>
          </> : <Button small onClick={() => act({ kind: 'out', booking: b })} aria-label={`Check out ${b.guestName}`}>Check out</Button>}
        </div>
      )}
    </li>
  );
}

// ── Choosing a room ───────────────────────────────────────────────────────────
export function bedsText(r: RoomWithCounts) {
  const free = r.capacity - r.checkedIn - r.reserved;
  if (!r.active) return { text: 'Closed', tone: 'grey' as const };
  if (free > 0) return { text: `${free} free`, tone: 'green' as const };
  return free === 0 ? { text: 'Full', tone: 'red' as const } : { text: `Over by ${-free}`, tone: 'purple' as const };
}

/** Type part of a room number or a building name, then pick from the list. */
export function RoomPicker({ rooms, value, onChange, repairs }: { rooms: RoomWithCounts[]; value: string; onChange: (roomNo: string) => void; /** for a ticket, closed rooms count too */ repairs?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const open = text !== null;
  const picked = rooms.find(r => r.number === value);
  const found = useMemo(() => {
    const words = (text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    return rooms.filter(r => r.active || repairs)
      .filter(r => words.every(w => `${r.number} ${r.number.replace(/\W/g, '')} ${r.dormName} ${r.type}`.toLowerCase().includes(w)));
  }, [rooms, text, repairs]);

  const pick = (r: RoomWithCounts) => { onChange(r.number); setText(null); };
  const go = (i: number) => {
    const next = Math.max(0, Math.min(found.length - 1, i));
    setAt(next);
    document.getElementById(`${input.current?.id}-${next}`)?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <Field label="Room" wide={!repairs} hint={picked && !open && !repairs && <RoomHint room={picked} />}>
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
                const beds = bedsText(r);
                return (
                  <div key={r.id} id={`${id}-${i}`} role="option" aria-selected={i === at} data-at={i === at || undefined} className="option !font-normal" onClick={() => pick(r)}>
                    <span className="font-semibold">{r.number}</span>
                    <span className="min-w-0 flex-1 truncate text-[14px] text-muted">{r.dormName}, {r.type}{r.price > 0 && `, ${rupees(r.price)}`}</span>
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

function RoomHint({ room }: { room: RoomWithCounts }) {
  const taken = room.checkedIn + room.reserved;
  const status = occupancyStatus(taken, room.capacity);
  return (
    <span className="flex items-center gap-1.5">
      <BedDouble size={15} aria-hidden />
      {room.price > 0 ? `${rupees(room.price)} for each guest, ` : 'No charge, '}{taken} of {room.capacity} beds taken{status === 'Full' || status === 'Overbooked' ? ', so you’ll be asked before adding more' : ''}
    </span>
  );
}

/**
 * Saves a booking, and asks first when the room is already full.
 * Returns what to show for that question, if anything.
 */
export function useForceable(send: (force: boolean) => Promise<void>) {
  const action = useAction();
  const [full, setFull] = useState('');
  const submit = () => action.run(async () => {
    try {
      await send(false);
    } catch (e) {
      if (e instanceof HttpError && e.code === 'ROOM_FULL') setFull(e.message);
      else throw e;
    }
  });
  const question = full && (
    <Confirm title="Add one more guest?" action="Add anyway" onClose={() => setFull('')} onConfirm={() => send(true)}>
      {full}. The room will show as overbooked.
    </Confirm>
  );
  return { ...action, submit, question };
}

