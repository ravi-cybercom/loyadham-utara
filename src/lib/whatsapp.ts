// Messages that open in WhatsApp already written. The person still presses Send there.
import { t } from '../i18n';
import { showDate } from '../../shared/dates';
import { amountDue, rupees } from '../../shared/rules';
import type { Booking, EventInfo } from '../../shared/types';

/** A chat with this number, or a list of chats to choose from when there is no usable number. */
export function whatsApp(phone: string, text: string) {
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '');
  const to = digits.length === 10 ? `91${digits}` : digits.length > 10 && digits.length <= 15 ? digits : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

/** One receipt for a guest, or for everyone who came with them. */
export function receipt(all: Booking[], event: Pick<EventInfo, 'name' | 'place'>) {
  const [b] = all;
  const paid = all.filter(x => x.paid);
  const due = all.reduce((n, x) => n + amountDue(x), 0);
  const got = paid.reduce((n, x) => n + x.amountPaid, 0);
  const via = [...new Set(paid.map(x => x.paidVia).filter(Boolean))].join(', ');
  const from = b.checkIn || b.estCheckIn;
  const to = b.checkOut || b.estCheckOut;
  return [
    `*${event.name}*, ${event.place}`,
    '',
    `Booking: ${b.bookingId}`,
    `${all.length > 1 ? 'Guests' : 'Guest'}: ${all.map(x => x.guestName).join(', ')}`,
    `Room: ${b.roomNo}`,
    `${b.status === 'Reserved' ? 'Arrival' : 'Check-in'}: ${showDate(from)}`,
    to && `${b.checkOut ? 'Check-out' : 'Leaving'}: ${showDate(to)}`,
    paid.length > 0 && `Paid: ${rupees(got)}${via ? ` (${via})` : ''}`,
    due > 0 && `Still to pay: ${rupees(due)}`,
  ].filter((line): line is string => typeof line === 'string').map((line, i) => (i ? t(line) : line)).join('\n');
}

/** Everyone who booked together and is at the same point, this one first. */
export const familyOf = (b: Booking, list: Booking[]) =>
  (b.familyId ? [b, ...list.filter(x => x.familyId === b.familyId && x.id !== b.id && x.status === b.status).sort((x, y) => x.bookingId - y.bookingId)] : [b]);
