import { useState, type MouseEvent } from 'react';
import { IndianRupee, Pencil, Trash2, Users } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate } from '../../shared/dates';
import { amountDue, BOOKING_STATUSES, GENDERS, rupees, stayDays } from '../../shared/rules';
import type { Booking, GuestChoices, Page, RoomWithCounts } from '../../shared/types';
import { useBadges } from '../components/badge';
import { useBeddingKinds, WhatsAppLink } from '../components/bookings';
import EditDialog from '../components/editbooking';
import { ExportButton } from '../components/excel';
import { DateField, Filter, Filters, PickField, SearchBox } from '../components/fields';
import { PayChip, PayDialog } from '../components/payments';
import { toast } from '../components/toast';
import { Badge, BookingChip, Confirm, Empty, IconButton, Loaded, PageHead, Pager, Scroll } from '../components/ui';
import { api } from '../lib/api';
import { query, refresh, useApi, useDebounced } from '../lib/data';
import { allPages, bookingSheet } from '../lib/excel';
import { useCan } from '../lib/session';
import { useWho } from '../lib/who';
import { familyOf } from '../lib/whatsapp';

const NONE = { q: '', room: '', roomType: '', badge: '', city: '', status: '', bookingType: '', gender: '', payment: '', from: '', to: '' };

/** A press on the row itself: its buttons do their own work, and marking a phone number to copy it isn't a press. */
const pressed = (e: MouseEvent) => !(e.target as Element).closest('button, a') && !window.getSelection()?.toString();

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
  const canTake = useCan(ROUTES['POST /api/bookings/:id/payment']);
  const act = canEdit || canTake;
  const [paying, setPaying] = useState<Booking | null>(null);
  const [editing, setEditing] = useState<Booking | null>(null);
  const [deleting, setDeleting] = useState<Booking | null>(null);
  const set = (patch: Partial<typeof NONE>) => { setFilters(f => ({ ...f, ...patch })); setPage(1); };
  const count = Object.entries(filters).filter(([key, value]) => key !== 'q' && value).length;
  const any = count > 0 || !!filters.q;
  const found = Object.values(slow).some(Boolean); // what the list on the screen was asked for

  return (
    <>
      <PageHead title="Guests" note={state.data && `${state.data.total} booking${state.data.total === 1 ? '' : 's'}${found ? ' found' : ''}`}>
        {!!state.data?.total && <ExportButton name="guests" sheets={async () => [bookingSheet(await allPages(n => `/api/bookings${query({ ...filters, page: n, pageSize: 200 })}`), who, kinds)]} />}
      </PageHead>
      <SearchBox label="Name, phone or city" className="mb-3" value={filters.q} onChange={q => set({ q })} />
      <Filters count={count} onClear={() => { setFilters(f => ({ ...NONE, q: f.q })); setPage(1); }} className="grid grid-cols-2 items-end gap-3 md:grid-cols-4">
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
      <Loaded state={state}>{({ data, pages, total }) => (
        <div className={`card overflow-hidden transition-opacity ${state.stale ? 'opacity-60' : ''}`} aria-busy={state.stale}>
          <Pager top page={page} pages={pages} total={total} onPage={setPage} />
          {data.length ? (
            <Scroll label="Bookings">
              <table className="table table-cards">
                <thead><tr><th>Guest</th><th>Room</th><th>City</th><th className="num">Days</th><th>Stay</th><th>Status</th><th>Payment</th>{act && <th><span className="sr-only">Actions</span></th>}</tr></thead>
                <tbody>
                  {data.map(b => (
                    <tr key={b.id} className={canEdit ? 'row-press' : undefined} onClick={canEdit ? e => { if (pressed(e)) setEditing(b); } : undefined}>
                      <td className="lead"><div><div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">{b.guestName}<Badge name={b.badge} /></div><div className="text-[13px] font-normal whitespace-nowrap text-muted">No. {b.bookingId}, {b.bookingType === 'Walk-In' ? 'walk-in' : 'reservation'}</div></div></td>
                      <td data-label="Room" className="whitespace-nowrap">{b.roomNo}</td>
                      <td data-label="City"><div>{b.city || '–'}<div className="text-[13px] whitespace-nowrap text-muted">{b.contact}</div></div></td>
                      <td data-label="Days" className="num">{stayDays(b) ?? <span className="text-muted">–</span>}</td>
                      <td data-label="Stay" className="whitespace-nowrap"><div>
                        {b.checkIn ? showDate(b.checkIn) : <span className="text-muted">due {showDate(b.estCheckIn)}</span>}
                        {(b.checkOut || b.status === 'Checked In') && <div className="text-[13px] text-muted">{b.checkOut ? `to ${showDate(b.checkOut)}` : 'still here'}</div>}
                      </div></td>
                      <td data-label="Status"><BookingChip status={b.status} /></td>
                      <td data-label="Payment">{b.price || b.paid ? <div className="flex flex-wrap gap-1 max-md:justify-end"><PayChip booking={b} /></div> : <span className="text-muted">–</span>}</td>
                      {act && (
                        <td className="actions">
                          {b.status !== 'Cancelled' && <WhatsAppLink guests={familyOf(b, data)} />}
                          {canTake && amountDue(b) > 0 && <IconButton icon={IndianRupee} label={`Take payment from ${b.guestName}`} onClick={() => setPaying(b)} />}
                          {canEdit && <IconButton icon={Pencil} label={`Edit ${b.guestName}’s booking`} onClick={() => setEditing(b)} />}
                          {canEdit && <IconButton icon={Trash2} label={`Delete ${b.guestName}’s booking`} onClick={() => setDeleting(b)} />}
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
      )}</Loaded>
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
