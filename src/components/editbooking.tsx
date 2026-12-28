// Changing anything about one booking, from Guests or wherever the guest is shown.
import { useState } from 'react';
import { AGES, BOOKING_STATUSES, GENDERS, NOTES_MAX, nightsOf, withOwn, withoutStay } from '../../shared/rules';
import type { Booking, RoomWithCounts } from '../../shared/types';
import { api } from '../lib/api';
import { refresh, useApi } from '../lib/data';
import { useWho } from '../lib/who';
import { Facts, RoomPicker, useBeddingKinds, useForceable } from './bookings';
import { BadgeField, useBadges } from './badge';
import { CityField } from './city';
import { DateField, SelectField } from './fields';
import { NOT_PAID, type Pay, payBody, PaymentFields, payLines, payNote } from './payments';
import { toast } from './toast';
import { Bedding, Button, Dialog, Notice, PhoneField, TextArea, TextField } from './ui';

export default function EditDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const rooms = useApi<RoomWithCounts[]>('/api/rooms').data ?? [];
  const who = useWho();
  const kinds = useBeddingKinds();
  const badges = useBadges();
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
        <RoomPicker rooms={rooms.map(r => withoutStay(r, booking))} nights={[nightsOf(form)]} value={form.roomNo} onChange={roomNo => set({ roomNo })} />
        <SelectField label="Gender" options={GENDERS} value={form.gender} onChange={v => set({ gender: v })} />
        <SelectField label="Age group" options={AGES} value={form.ageCategory} onChange={v => set({ ageCategory: v })} />
        <CityField value={form.city} onChange={city => set({ city })} />
        <PhoneField value={form.contact} onChange={contact => set({ contact })} />
        <BadgeField badges={badges} own={booking.badge} value={form.badge} onChange={badge => set({ badge })} />
        <SelectField label="Status" wide options={BOOKING_STATUSES} value={form.status} onChange={v => set({ status: v })} />
        {/* Each status has its own pair of dates */}
        {form.status === 'Checked In' && <>{day('Checked in', 'checkIn')}{day('Leaves on', 'estCheckOut', form.checkIn)}</>}
        {form.status === 'Checked Out' && <>{day('Checked in', 'checkIn')}{day('Checked out', 'checkOut', form.checkIn)}</>}
        {(form.status === 'Reserved' || form.status === 'Cancelled') && <>{day('Arrives on', 'estCheckIn')}{day('Leaves on', 'estCheckOut', form.estCheckIn)}</>}
        {pays && <PaymentFields price={price} note={payNote(form)} value={pay} onChange={setPay} />}
        <Bedding kinds={withOwn(kinds, booking.bedding)} value={form.bedding} onChange={bedding => set({ bedding })} />
        <TextArea label="Notes" wide rows={2} maxLength={NOTES_MAX} value={form.notes} onChange={e => set({ notes: e.target.value })} />
      </div>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-[14px] text-muted [overflow-wrap:anywhere]" aria-label="Who did what">
        {payLines(booking, who).map((line, i) => <li key={i}><Facts of={line} /></li>)}
        <li>{booking.createdBy ? `Added by ${who(booking.createdBy)}` : 'Added by someone unknown'}</li>
        {booking.updatedBy && booking.updatedBy !== booking.createdBy && <li>{`Last changed by ${who(booking.updatedBy)}`}</li>}
      </ul>
      {save.question}
    </Dialog>
  );
}
