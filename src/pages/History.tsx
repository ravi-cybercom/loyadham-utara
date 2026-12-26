import { useState } from 'react';
import { History as HistoryIcon, IndianRupee, Pencil, Trash2 } from 'lucide-react';
import { ROUTES } from '../../shared/access';
import { showDate } from '../../shared/dates';
import { AGES, amountDue, BOOKING_STATUSES, GENDERS, rupees } from '../../shared/rules';
import type { Booking, HistoryChoices, Page, RoomWithCounts } from '../../shared/types';
import { RoomPicker, useForceable, WhatsAppLink } from '../components/bookings';
import { ExportButton } from '../components/excel';
import { DateField, Filter, Filters, PickField, SearchBox, SelectField } from '../components/fields';
import { NOT_PAID, type Pay, payBody, PayChip, PayDialog, PaymentFields, payLine, payNote } from '../components/payments';
import { toast } from '../components/toast';
import { Bedding, BookingChip, Button, Confirm, Dialog, Empty, IconButton, Loaded, Notice, PageHead, Pager, Scroll, TextArea, TextField } from '../components/ui';
import { api } from '../lib/api';
import { query, refresh, useApi, useDebounced } from '../lib/data';
import { allPages, bookingSheet } from '../lib/excel';
import { useCan } from '../lib/session';
import { familyOf } from '../lib/whatsapp';

const NONE = { name: '', room: '', roomType: '', city: '', status: '', bookingType: '', gender: '', payment: '', from: '', to: '' };

export default function History() {
  const [filters, setFilters] = useState(NONE);
  const [page, setPage] = useState(1);
  const slow = useDebounced(filters);
  const state = useApi<Page<Booking>>(`/api/bookings${query({ ...slow, page })}`, true);
  const choices = useApi<HistoryChoices>('/api/bookings/choices').data;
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
  const count = Object.entries(filters).filter(([key, value]) => key !== 'name' && value).length;
  const any = count > 0 || !!filters.name;
  const found = Object.values(slow).some(Boolean); // what the list on the screen was asked for

  return (
    <>
      <PageHead title="History" note={state.data && `${state.data.total} booking${state.data.total === 1 ? '' : 's'}${found ? ' found' : ''}`}>
        {!!state.data?.total && <ExportButton name="bookings" sheets={async () => [bookingSheet(await allPages(n => `/api/bookings${query({ ...filters, page: n, pageSize: 200 })}`))]} />}
      </PageHead>
      <SearchBox label="Find by guest’s name" className="mb-3" value={filters.name} onChange={name => set({ name })} />
      <Filters count={count} onClear={() => { setFilters(f => ({ ...NONE, name: f.name })); setPage(1); }} className="grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        <DateField label="Arrived from" max={filters.to} value={filters.from} onChange={from => set({ from })} />
        <DateField label="Arrived until" min={filters.from} value={filters.to} onChange={to => set({ to })} />
        <PickField label="Room" all="Any room" none="No room matches" value={filters.room} options={roomList} onChange={room => set({ room })} />
        <Filter label="Room type" all="Any type" value={filters.roomType} options={types} onChange={roomType => set({ roomType })} />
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
                <thead><tr><th>Guest</th><th>Room</th><th>City</th><th>Stay</th><th>Status</th><th>Payment</th>{act && <th><span className="sr-only">Actions</span></th>}</tr></thead>
                <tbody>
                  {data.map(b => (
                    <tr key={b.id}>
                      <td className="lead"><div><div className="font-semibold">{b.guestName}</div><div className="text-[13px] font-normal whitespace-nowrap text-muted">No. {b.bookingId}, {b.bookingType === 'Walk-In' ? 'walk-in' : 'reservation'}</div></div></td>
                      <td data-label="Room" className="whitespace-nowrap">{b.roomNo}</td>
                      <td data-label="City"><div>{b.city || '–'}<div className="text-[13px] whitespace-nowrap text-muted">{b.contact}</div></div></td>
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
          ) : <Empty icon={HistoryIcon} title={any ? 'No booking matches' : 'No bookings yet'} />}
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
        }}>Booking {deleting.bookingId}, room {deleting.roomNo}. It leaves History and the reports{deleting.amountPaid > 0 ? `, with the ${rupees(deleting.amountPaid)} that was paid` : ''}.</Confirm>
      )}
    </>
  );
}

function EditDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const rooms = useApi<RoomWithCounts[]>('/api/rooms').data ?? [];
  const [form, setForm] = useState(booking);
  const [pay, setPay] = useState<Pay>(booking.paid || booking.amountPaid
    ? { paid: true, amount: String(booking.amountPaid), via: booking.paidVia, rest: booking.paid ? 'discount' : 'later' } : NOT_PAID);
  // Another room has another price, unless this one is paid already
  const price = booking.paid || form.roomNo === booking.roomNo ? booking.price : rooms.find(r => r.number === form.roomNo)?.price ?? 0;
  const pays = price > 0 || booking.paid;
  const set = (patch: Partial<Booking>) => setForm(f => ({ ...f, ...patch }));
  const save = useForceable(async force => {
    await api('PUT', `/api/bookings/${booking.id}`, { ...form, ...(pays ? payBody(pay) : {}), updatedAt: booking.updatedAt, force });
    refresh();
    toast('The booking is updated');
    onClose();
  });
  const day = (label: string, key: 'checkIn' | 'checkOut' | 'estCheckIn' | 'estCheckOut', min?: string) =>
    <DateField label={label} min={min} value={form[key]} onChange={v => set({ [key]: v })} />;

  return (
    <Dialog title={`Booking ${booking.bookingId}`} width={640} onClose={onClose} onSubmit={save.submit}
      footer={<><Button onClick={onClose}>Go back</Button><Button look="main" type="submit" busy={save.busy}>Save changes</Button></>}>
      {save.error && <Notice tone="red">{save.error}</Notice>}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <TextField label="Guest’s name" wide required maxLength={100} value={form.guestName} onChange={e => set({ guestName: e.target.value })} />
        <RoomPicker rooms={rooms} value={form.roomNo} onChange={roomNo => set({ roomNo })} />
        <SelectField label="Gender" options={GENDERS} value={form.gender} onChange={v => set({ gender: v })} />
        <SelectField label="Age group" options={AGES} value={form.ageCategory} onChange={v => set({ ageCategory: v })} />
        <TextField label="City" maxLength={50} value={form.city} onChange={e => set({ city: e.target.value })} />
        <TextField label="Phone" type="tel" maxLength={20} value={form.contact} onChange={e => set({ contact: e.target.value })} />
        <SelectField label="Status" wide options={BOOKING_STATUSES} value={form.status} onChange={v => set({ status: v })} />
        {/* Each status has its own pair of dates */}
        {form.status === 'Checked In' && <>{day('Checked in', 'checkIn')}{day('Leaves on', 'estCheckOut', form.checkIn)}</>}
        {form.status === 'Checked Out' && <>{day('Checked in', 'checkIn')}{day('Checked out', 'checkOut', form.checkIn)}</>}
        {(form.status === 'Reserved' || form.status === 'Cancelled') && <>{day('Arrives on', 'estCheckIn')}{day('Leaves on', 'estCheckOut', form.estCheckIn)}</>}
        {pays && <PaymentFields price={price} note={payNote(form)} value={pay} onChange={setPay} />}
        <Bedding value={form} onChange={extras => set(extras)} />
        <TextArea label="Notes" wide rows={2} maxLength={500} value={form.notes} onChange={e => set({ notes: e.target.value })} />
      </div>
      {payLine(booking) && <p className="mt-4 text-[14px] text-muted">Paid {payLine(booking)}</p>}
      <p className="mt-4 text-[14px] text-muted">Added by {booking.createdBy || 'unknown'}{booking.updatedBy && booking.updatedBy !== booking.createdBy ? `, last changed by ${booking.updatedBy}` : ''}</p>
      {save.question}
    </Dialog>
  );
}
