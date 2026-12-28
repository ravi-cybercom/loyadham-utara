import { useState, type MouseEvent } from 'react';
import { IndianRupee, ListChecks, Pencil, Trash2, Users, X } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate } from '../../shared/dates';
import { amountDue, BOOKING_STATUSES, GENDERS, rupees, stayDays } from '../../shared/rules';
import type { Booking, GuestChoices, Page, RoomWithCounts } from '../../shared/types';
import { useBadges } from '../components/badge';
import { useBeddingKinds, WhatsAppLink } from '../components/bookings';
import EditDialog from '../components/editbooking';
import { ExportButton } from '../components/excel';
import { DateField, Filter, Filters, PickField, SearchBox } from '../components/fields';
import { MassBar, SelectBox } from '../components/mass';
import { PayChip, PayDialog } from '../components/payments';
import { toast } from '../components/toast';
import { Badge, BookingChip, Button, Confirm, Empty, IconButton, Loaded, Notice, PageHead, Pager, Scroll, useAction } from '../components/ui';
import { api } from '../lib/api';
import { query, refresh, useApi, useDebounced } from '../lib/data';
import { allPages, bookingSheet } from '../lib/excel';
import { useCan, useOver } from '../lib/session';
import { useWho } from '../lib/who';
import { familyOf } from '../lib/whatsapp';

const NONE = { q: '', room: '', roomType: '', badge: '', city: '', status: '', bookingType: '', gender: '', payment: '', from: '', to: '' };

/** A press on the row itself: its buttons do their own work, and marking a phone number to copy it isn't a press. */
const pressed = (e: MouseEvent) => !(e.target as Element).closest('button, a, input') && !window.getSelection()?.toString();

/** The box for the whole page: all of them, or only some */
const onPage = (data: Booking[], mass: Map<string, Booking>) => {
  const n = data.filter(b => mass.has(b.id)).length;
  return { checked: n > 0 && n === data.length, some: n > 0 };
};

export default function Guests() {
  const [filters, setFilters] = useState(NONE);
  const [page, setPage] = useState(1);
  const slow = useDebounced(filters);
  const who = useWho();
  const kinds = useBeddingKinds();
  const badges = useBadges();
  const state = useApi<Page<Booking>>(`/api/bookings${query({ ...slow, page })}`, true);
  const choices = useApi<GuestChoices>('/api/bookings/choices').data;
  const rooms = useApi<RoomWithCounts[]>('/api/rooms').data ?? [];
  // Rooms that are gone still have their past bookings
  const roomList = [...rooms.map(r => ({ value: r.number, note: [r.dormName, r.type].filter(Boolean).join(', ') })),
    ...(choices?.rooms ?? []).filter(n => !rooms.some(r => r.number === n)).map(value => ({ value, note: 'No longer in Rooms' }))];
  const types = [...new Set(rooms.map(r => r.type).filter(Boolean))];
  const turn = (p: number) => { setPage(p); window.scrollTo(0, 0); };
  const canEdit = useCan(ROUTES['PUT /api/bookings/:id']);
  const over = useOver();
  const opens = canEdit && !over;
  const canTake = useCan(ROUTES['POST /api/bookings/:id/payment']);
  const act = canEdit || canTake;
  const [paying, setPaying] = useState<Booking | null>(null);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [deleting, setDeleting] = useState<Booking | null>(null);
  // One change for many: who is ticked, also on other pages. Another search starts again.
  const canMass = useCan(ROUTES['POST /api/bookings/mass']);
  const [ticked, setTicked] = useState<Map<string, Booking> | null>(null);
  const mass = canMass && opens ? ticked : null;
  const tick = (list: Booking[], on: boolean) => setTicked(old => {
    if (!old) return old; // closed in the meantime
    const next = new Map(old);
    for (const b of list) if (on) next.set(b.id, b); else next.delete(b.id);
    return next;
  });
  const search = (next: (f: typeof NONE) => typeof NONE) => { setFilters(next); setPage(1); setTicked(old => old && new Map()); };
  const set = (patch: Partial<typeof NONE>) => search(f => ({ ...f, ...patch }));
  const everyPage = () => allPages<Booking>(n => `/api/bookings${query({ ...filters, page: n, pageSize: 200 })}`);
  const all = useAction();
  const count = Object.entries(filters).filter(([key, value]) => key !== 'q' && value).length;
  const any = count > 0 || !!filters.q;
  const found = Object.values(slow).some(Boolean); // what the list on the screen was asked for

  return (
    <>
      <PageHead title="Guests" note={state.data && `${state.data.total} booking${state.data.total === 1 ? '' : 's'}${found ? ' found' : ''}`}>
        {!!state.data?.total && <ExportButton name="guests" sheets={async () => [bookingSheet(await everyPage(), who, kinds)]} />}
        {canMass && (!!state.data?.total || mass) && <Button edits icon={mass ? X : ListChecks} aria-pressed={!!mass} onClick={() => setTicked(mass ? null : new Map())}>{mass ? 'Close mass action' : 'Mass action'}</Button>}
      </PageHead>
      <SearchBox label="Name, phone or city" className="mb-3" value={filters.q} onChange={q => set({ q })} />
      <Filters count={count} onClear={() => search(f => ({ ...NONE, q: f.q }))} className="grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        <DateField label="Arrived from" max={filters.to} value={filters.from} onChange={from => set({ from })} />
        <DateField label="Arrived until" min={filters.from} value={filters.to} onChange={to => set({ to })} />
        <PickField label="Room" all="Any room" none="No room matches" value={filters.room} options={roomList} onChange={room => set({ room })} />
        <Filter label="Room type" all="Any type" value={filters.roomType} options={types} onChange={roomType => set({ roomType })} />
        {(badges.length > 0 || filters.badge) && <Filter label="Badge" all="Any badge" value={filters.badge} options={badges} onChange={badge => set({ badge })} />}
        <PickField label="City" all="Any city" none="No city matches" value={filters.city} options={(choices?.cities ?? []).map(value => ({ value }))} onChange={city => set({ city })} />
        <Filter label="Status" all="Any status" value={filters.status} options={BOOKING_STATUSES} onChange={status => set({ status })} />
        <Filter label="Kind" all="Any kind" value={filters.bookingType} options={[{ value: 'Walk-In', label: 'Walk-ins' }, { value: 'Reservation', label: 'Reservations' }]} onChange={bookingType => set({ bookingType })} />
        <Filter label="Gender" all="Any gender" value={filters.gender} options={GENDERS} onChange={gender => set({ gender })} />
        <Filter label="Payment" all="Any payment" value={filters.payment} options={[{ value: 'paid', label: 'Paid' }, { value: 'part', label: 'Part paid' }, { value: 'due', label: 'Not paid' }]} onChange={payment => set({ payment })} />
      </Filters>
      {all.error && <Notice tone="red">{all.error}</Notice>}
      <Loaded state={state}>{({ data, pages, total }) => <>
        {mass && <MassBar selected={[...mass.values()].map(b => data.find(x => x.id === b.id) ?? b)} onSaved={() => setTicked(new Map())}>
          {/* A phone has no table head, so the box for all of them is here */}
          <label className="flex min-h-9 items-center gap-2 md:hidden"><SelectBox label="Select everyone on this page" {...onPage(data, mass)} onChange={on => tick(data, on)} />Everyone on this page</label>
          {pages > 1 && mass.size < total && <Button small busy={all.busy} onClick={() => all.run(async () => tick(await everyPage(), true))}>Select all {total}</Button>}
          {mass.size > 0 && <Button small onClick={() => setTicked(new Map())}>Select none</Button>}
        </MassBar>}
        <div className={`card overflow-hidden transition-opacity ${state.stale ? 'opacity-60' : ''}`} aria-busy={state.stale}>
          <Pager top page={page} pages={pages} total={total} onPage={setPage} />
          {data.length ? (
            <Scroll label="Bookings">
              <table className="table table-cards table-short">
                <thead><tr><th>{mass ? <span className="flex items-center gap-3"><span className="flex max-md:hidden"><SelectBox label="Select everyone on this page" {...onPage(data, mass)} onChange={on => tick(data, on)} /></span>Guest</span> : 'Guest'}</th><th>Room</th><th>City</th><th className="num">Days</th><th>Stay</th><th>Status</th><th>Payment</th>{act && <th><span className="sr-only">Actions</span></th>}</tr></thead>
                <tbody>
                  {data.map(b => (
                    <tr key={b.id} className={`${opens ? 'row-press' : ''} ${mass?.has(b.id) ? 'row-ticked' : ''}`} onClick={opens ? e => { if (pressed(e)) { if (mass) tick([b], !mass.has(b.id)); else setEditing(b); } } : undefined}>
                      <td className="lead"><div className={mass ? 'flex items-center gap-3' : undefined}>{mass && <SelectBox label={`Select ${b.guestName}`} checked={mass.has(b.id)} onChange={on => tick([b], on)} />}<div><div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">{b.guestName}<Badge name={b.badge} /></div><div className="text-[13px] font-normal whitespace-nowrap text-muted">No. {b.bookingId}, {b.bookingType === 'Walk-In' ? 'walk-in' : 'reservation'}</div></div></div></td>
                      <td data-label="Room" className="whitespace-nowrap">{b.roomNo}</td>
                      <td data-label="City" className={b.city || b.contact ? '' : 'max-md:hidden'}><div className="max-md:flex max-md:flex-wrap max-md:gap-x-3">{b.city || '–'}<div className="text-[13px] whitespace-nowrap text-muted max-md:text-[14px]">{b.contact}</div></div></td>
                      <td data-label="Days" className={`num ${stayDays(b) === null ? 'max-md:hidden' : ''}`}>{stayDays(b) ?? <span className="text-muted">–</span>}</td>
                      <td data-label="Stay" className="whitespace-nowrap"><div className="max-md:flex max-md:gap-x-1.5">
                        {b.checkIn ? showDate(b.checkIn) : <span className="text-muted">due {showDate(b.estCheckIn)}</span>}
                        {(b.checkOut || b.status === 'Checked In') && <div className="text-[13px] text-muted max-md:text-[14px]">{b.checkOut ? `to ${showDate(b.checkOut)}` : 'still here'}</div>}
                      </div></td>
                      <td data-label="Status" className="side"><BookingChip status={b.status} /></td>
                      <td data-label="Payment" className={b.price || b.paid ? '' : 'max-md:hidden'}>{b.price || b.paid ? <div className="flex flex-wrap gap-1"><PayChip booking={b} /></div> : <span className="text-muted">–</span>}</td>
                      {act && (
                        <td className="actions">
                          {b.status !== 'Cancelled' && <WhatsAppLink guests={familyOf(b, data)} />}
                          {canTake && amountDue(b) > 0 && <IconButton edits icon={IndianRupee} label={`Take payment from ${b.guestName}`} onClick={() => setPaying(b)} />}
                          {canEdit && <IconButton edits icon={Pencil} label={`Edit ${b.guestName}’s booking`} onClick={() => setEditing(b)} />}
                          {canEdit && <IconButton edits icon={Trash2} label={`Delete ${b.guestName}’s booking`} onClick={() => setDeleting(b)} />}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          ) : <Empty icon={Users} title={any ? 'No booking matches' : 'No bookings yet'} />}
          <Pager page={page} pages={pages} total={total} onPage={turn} />
        </div>
      </>}</Loaded>
      {paying && <PayDialog booking={paying} onClose={() => setPaying(null)} />}
      {editing && <EditDialog booking={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm title={`Delete ${deleting.guestName}’s booking?`} action="Delete booking" look="danger" onClose={() => setDeleting(null)} onConfirm={async () => {
          await api('DELETE', `/api/bookings/${deleting.id}`);
          refresh();
          toast('The booking is deleted');
        }}>Booking {deleting.bookingId}, room {deleting.roomNo}. It leaves Guests and the reports{deleting.amountPaid > 0 ? `, with the ${rupees(deleting.amountPaid)} that was paid` : ''}.</Confirm>
      )}
    </>
  );
}
