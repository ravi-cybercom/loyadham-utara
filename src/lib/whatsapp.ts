// Messages that open in WhatsApp already written. The person still presses Send there.
import { t } from '../i18n';
import { showDate } from '../../shared/dates';
import { amountDue, rupees } from '../../shared/rules';
import type { Booking, EventInfo } from '../../shared/types';
import { passLink } from './pass';

/** A chat with this number, or a list of chats to choose from when there is no usable number. */
export function whatsApp(phone: string, text: string) {
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '');
  const to = digits.length === 10 ? `91${digits}` : digits.length > 10 && digits.length <= 15 ? digits : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

/** One receipt for a guest, or for everyone who came with them. */
export function receipt(all: Booking[], event: Pick<EventInfo, 'name' | 'place'>) {
  const [b] = all;
  const paid = all.filter(x => x.paid || x.amountPaid > 0);
  const due = all.reduce((n, x) => n + amountDue(x), 0);
  const got = paid.reduce((n, x) => n + x.amountPaid, 0);
  const via = [...new Set(paid.flatMap(x => (x.receipts.length ? x.receipts.map(r => r.via) : x.paidVia)).filter(Boolean))].join(', ');
  const from = (x: Booking) => x.checkIn || x.estCheckIn;
  const to = (x: Booking) => x.checkOut || x.estCheckOut;
  const shared = all.every(x => x.roomNo === b.roomNo && from(x) === from(b) && to(x) === to(b));
  return [
    `*${event.name}*, ${event.place}`,
    '',
    `Booking: ${b.bookingId}`,
    ...(shared ? [
      `${all.length > 1 ? 'Guests' : 'Guest'}: ${all.map(x => x.guestName).join(', ')}`,
      `Room: ${b.roomNo}`,
      `${b.status === 'Reserved' ? 'Arrival' : 'Check-in'}: ${showDate(from(b))}`,
      to(b) && `${b.checkOut ? 'Check-out' : 'Leaving'}: ${showDate(to(b))}`,
    ] : all.map(x => `${x.guestName}: room ${x.roomNo}, ${showDate(from(x))}${to(x) && ` to ${showDate(to(x))}`}`)),
    paid.length > 0 && `Paid: ${rupees(got)}${via ? ` (${via})` : ''}`,
    due > 0 && `Still to pay: ${rupees(due)}`,
    // Whoever is still to come shows it at the desk
    ...(b.status === 'Reserved' ? ['', 'Your pass. Open it and show the code at the desk when you arrive:', passLink(b.id)] : []),
  ].filter((line): line is string => typeof line === 'string').map((line, i) => (i ? t(line) : line)).join('\n');
}

/** Everyone who booked together and is at the same point, this one first. */
export const familyOf = (b: Booking, list: Booking[]) =>
  (b.familyId ? [b, ...list.filter(x => x.familyId === b.familyId && x.id !== b.id && x.status === b.status).sort((x, y) => x.bookingId - y.bookingId)] : [b]);
