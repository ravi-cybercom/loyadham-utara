// The rules of the house: what a valid booking, room or ticket is, and how
// occupancy and reports are counted. Shared by the server and the test version.
import { addDays, daysBetween, isDate, showDate, today } from './dates.js';
import { PERMISSIONS, ROLES, permissionSet } from './access.js';
import { CITIES } from './cities.js';
import type {
  Bedding, BeddingLot, Booking, BookingStatus, Dashboard, EventInfo, GenderCount, Money, OccupancyStatus, Payment, Permissions, Person, Report, RequestForm, RequestPage, Role,
  Asking, Coming, GuestRequest, GuestChoices, ImportResult, Nights, Room, RoomWithCounts, Receipt, RoomWithGuests, Settings, StaffMember, Stays, Ticket,
} from './types.js';

export class HttpError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const bad = (message: string) => new HttpError(400, message);

export const DEFAULT_SETTINGS: Settings = {
  roomTypes: ['General', 'VIP', 'NRI', 'Guest', 'Volunteer'],
  maintCategories: ['Electrical', 'Plumbing', 'Furniture', 'Cleaning', 'Other'],
  beddingKinds: [],
  badges: [],
  upi: { id: '', name: '' },
  form: { note: '', city: 'optional', leave: 'optional', notes: 'optional', ages: true, family: true, questions: [] },
  bedsByDate: false,
};

const ASKS = ['off', 'optional', 'must'] as const;
export const GENDERS = ['Male', 'Female', 'Other'] as const;
export const AGES = ['Adult', 'Child'] as const;
/** How someone on a request is related to the person who sends it */
export const RELATIONS = ['Husband', 'Wife', 'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister', 'Grandfather', 'Grandmother', 'Grandson', 'Granddaughter', 'Other relative', 'Friend'] as const;
export const BOOKING_STATUSES = ['Checked In', 'Reserved', 'Checked Out', 'Cancelled'] as const;
export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const TICKET_STATUSES = ['Reported', 'In Process', 'Completed'] as const;
export const DEPARTMENTS = ['Management', 'Front Office', 'Housekeeping', 'Kitchen', 'Security', 'Engineering'];

// ── Reading input ─────────────────────────────────────────────────────────────
type Body = Record<string, unknown>;

const text = (value: unknown, max: number): string =>
  (typeof value === 'string' || typeof value === 'number' ? String(value) : '').replace(/\s+/g, ' ').trim().slice(0, max);

const longText = (value: unknown, max: number): string =>
  (typeof value === 'string' ? value : '').trim().slice(0, max);

/** Names keep every script (ગુજરાતી too); only digits are dropped. */
export const cleanName = (value: unknown) => text(value, 200).replace(/\p{Nd}/gu, '').replace(/\s+/g, ' ').trim().slice(0, 100);
/** The ten digits of a phone number: +91 98765-43210 and 098765 43210 are both 9876543210. */
export function phoneDigits(value: unknown): string {
  const digits = text(value, 40).replace(/[૦-૯]/g, d => String(d.charCodeAt(0) - 0xae6)).replace(/\D/g, '');
  return digits.replace(digits.length === 12 ? /^91/ : digits.length === 11 ? /^0/ : /^$/, '');
}
export const PHONE_FAULT = 'A phone number has 10 digits';
/** Empty or ten digits. A number stored before that was asked may stay until someone changes it. */
export function checkPhone(value: unknown, stored?: string): string {
  if (stored && value === stored) return stored;
  const digits = phoneDigits(value);
  if (text(value, 40) && digits.length !== 10) throw bad(PHONE_FAULT);
  return digits;
}
/** What to look for among the guests: a number in the way that it is stored */
export const guestSearch = (q: unknown) => (/^[\d\s+-]{5,}$/.test(text(q, 100)) ? phoneDigits(q) : text(q, 100));

function count(value: unknown, label: string, max = 99): number {
  if (value === undefined || value === null || value === '') return 0;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > max) throw bad(`${label} must be a whole number from 0 to ${max}`);
  return n;
}

const MAX_PRICE = 1_000_000;
function rupeesIn(value: unknown, label: string): number {
  const n = typeof value === 'string' && value.trim() === '' ? NaN : Number(value ?? 0);
  if (!Number.isInteger(n) || n < 0 || n > MAX_PRICE) throw bad(`${label} must be in whole rupees, up to ${rupees(MAX_PRICE)}`);
  return n;
}

/** 1500 -> ₹1,500 */
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

function oneOf<T extends string>(value: unknown, options: readonly T[], label: string, fallback: T): T {
  if (value === undefined || value === null || value === '') return fallback;
  if (!options.includes(value as T)) throw bad(`${label} must be one of: ${options.join(', ')}`);
  return value as T;
}

function date(value: unknown, label: string): string {
  if (value === undefined || value === null || value === '') return '';
  if (!isDate(value)) throw bad(`${label} is not a valid date`);
  return value;
}

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;

export function checkPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 8) throw bad('The password needs at least 8 characters');
  if (value.length > 72) throw bad('The password can have at most 72 characters');
  return value;
}

// ── Bookings ──────────────────────────────────────────────────────────────────
/** What a booking may choose from: the lists of its event */
export type Choices = Pick<Settings, 'beddingKinds' | 'badges'>;
export type BookingFields = Omit<Booking, 'id' | 'bookingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt' | 'familyId' | 'owes' | keyof Payment>;
export const MAX_FAMILY = 20;

/** Puts each status's dates in the right place and works out the length of stay. */
function settleDates(b: BookingFields, now: string): BookingFields {
  const out = { ...b };
  if (out.status === 'Reserved') {
    out.estCheckIn ||= out.checkIn || now;
    out.checkIn = '';
    out.checkOut = '';
  } else if (out.status === 'Checked In') {
    out.checkIn ||= now;
    out.estCheckOut ||= out.checkOut;
    out.checkOut = '';
  } else if (out.status === 'Checked Out') {
    out.checkOut ||= now;
    out.checkIn ||= out.estCheckIn && out.estCheckIn <= out.checkOut ? out.estCheckIn : out.checkOut;
  }
  const from = out.checkIn || out.estCheckIn;
  const to = out.checkOut || out.estCheckOut;
  if (from && to && to < from) throw bad('The departure date is before the arrival date');
  out.daysStay = out.status === 'Checked Out' ? daysBetween(out.checkIn, out.checkOut) : 0;
  return out;
}

export function newBooking(body: Body, lists: Choices, now = today()): BookingFields {
  const bookingType = oneOf(body.bookingType, ['Walk-In', 'Reservation'] as const, 'Booking type', 'Walk-In');
  return checkBooking({
    ...body,
    bookingType,
    status: bookingType === 'Reservation' ? 'Reserved' : 'Checked In',
  }, lists, now);
}

/**
 * Everyone on one form: they share the city, and the phone, room and days unless
 * someone has their own, and the badge too. The bedding stays with the first, and so do the notes.
 */
export function familyBookings(body: Body, lists: Choices, now = today()): BookingFields[] {
  const people = body.people ?? [];
  if (!Array.isArray(people) || people.length >= MAX_FAMILY) throw bad(`A family can have at most ${MAX_FAMILY} people`);
  return [newBooking(body, lists, now), ...people.map((p: Body) => newBooking({
    ...body, guestName: p?.guestName, contact: p?.contact ?? body.contact, gender: p?.gender, ageCategory: p?.ageCategory, bedding: {}, notes: p?.notes ?? '',
    roomNo: p?.roomNo || body.roomNo, estCheckIn: p?.estCheckIn || body.estCheckIn, estCheckOut: p?.estCheckOut ?? body.estCheckOut, badge: p?.badge ?? body.badge,
  }, lists, now))];
}

/** An edit: what the form sent, on top of what is stored. A kind of bedding they have stays, also when it left the list. */
export function editBooking(existing: Booking, body: Body, lists: Choices, now = today()): BookingFields {
  const own = { ...lists, beddingKinds: withOwn(lists.beddingKinds, existing.bedding) };
  return checkBooking({ ...existing, ...body, bookingType: body.bookingType ?? existing.bookingType }, own, now, existing);
}

/** Room for the notes of a request with an answer to every question on its form */
export const NOTES_MAX = 2500;
export const MAX_QUESTIONS = 8;

function checkBooking(b: Body, lists: Choices, now: string, had?: Booking): BookingFields {
  const guestName = cleanName(b.guestName);
  const roomNo = text(b.roomNo, 20);
  if (!guestName) throw bad('Please enter the guest’s name');
  if (!roomNo) throw bad('Please choose a room');
  return settleDates({
    roomNo,
    guestName,
    gender: oneOf(b.gender, GENDERS, 'Gender', 'Male'),
    ageCategory: oneOf(b.ageCategory, AGES, 'Age group', 'Adult'),
    contact: checkPhone(b.contact, had?.contact),
    city: text(b.city, 50),
    checkIn: date(b.checkIn, 'The check-in date'),
    checkOut: date(b.checkOut, 'The check-out date'),
    estCheckIn: date(b.estCheckIn, 'The arrival date'),
    estCheckOut: date(b.estCheckOut, 'The departure date'),
    daysStay: 0,
    status: oneOf(b.status, BOOKING_STATUSES, 'Status', 'Checked In'),
    bookingType: oneOf(b.bookingType, ['Walk-In', 'Reservation'] as const, 'Booking type', 'Walk-In'),
    badge: oneIn(lists.badges, b.badge, 'badges', '', had?.badge),
    bedding: checkBedding(b.bedding, lists.beddingKinds),
    notes: longText(b.notes, NOTES_MAX),
  }, now);
}

// ── Payments ──────────────────────────────────────────────────────────────────
export const unpaid = (price: number): Payment => ({ price, paid: false, amountPaid: 0, receipts: [], paidAt: '', paidBy: '', paidVia: '' });

const viaOf = (via: unknown) => oneOf(via, ['Cash', 'UPI', ''] as const, 'Paid by', '');
/** What is less than the price is a discount, unless they say that the guest pays the rest later. */
const isLater = (body: Body) => oneOf(body.rest, ['later', 'discount', ''] as const, 'The rest', '') === 'later';

/** The payment as its receipts say. */
const settle = (price: number, receipts: Receipt[], later: boolean): Payment => {
  const last = receipts.at(-1);
  if (!last) return unpaid(price);
  const amountPaid = receipts.reduce((n, r) => n + r.amount, 0);
  return { price, receipts, amountPaid, paid: !later || amountPaid >= price, paidAt: last.date, paidBy: last.by, paidVia: last.via };
};
const receive = (had: Payment, amount: number, via: Receipt['via'], by: string, later: boolean): Payment =>
  settle(had.price, amount || !later ? [...had.receipts, { date: today(), amount, via, by }] : had.receipts, later);

/** In another room they owe its price instead, less what they paid already. One who has settled keeps theirs. */
export const inRoomFor = (had: Payment, price: number): Payment => (had.paid ? had : settle(price, had.receipts, true));

/** The payment on an edited booking. The price always comes from the room, never from the form. */
export function checkPayment(before: Payment, body: Body, by: string): Payment {
  if (body.paid === undefined || (before.price === 0 && !before.paid)) return before;
  if (body.paid !== true) return unpaid(before.price);
  const total = rupeesIn(body.amountPaid ?? before.price, 'The amount received');
  const via = viaOf(body.paidVia ?? before.paidVia);
  const later = isLater(body);
  const more = total - before.amountPaid;
  // The rest of a part payment came in; anything else puts a mistake right
  if (!before.receipts.length || (!before.paid && more > 0)) return receive(before, more, via, by, later);
  const receipts = before.receipts.map(r => ({ ...r }));
  receipts[receipts.length - 1].via = via;
  receipts[receipts.length - 1].amount += more;
  while (receipts.length > 1 && receipts[receipts.length - 1].amount <= 0) receipts[receipts.length - 2].amount += receipts.pop()!.amount;
  return settle(before.price, total || !later ? receipts : [], later);
}

/** One payment for several people, shared out by what each one owes, so every report still adds up. */
export function splitPayment(all: Payment[], body: Body, by: string): Payment[] {
  const dues = all.map(p => (p.paid ? 0 : Math.max(0, p.price - p.amountPaid)));
  const total = dues.reduce((a, b) => a + b, 0);
  if (body.paid !== true || !total) return all;
  const amount = rupeesIn(body.amountPaid ?? total, 'The amount received');
  const [via, later] = [viaOf(body.paidVia), isLater(body)];
  const shares = dues.map(due => Math.floor((amount * due) / total));
  let rest = amount - shares.reduce((a, b) => a + b, 0);
  return all.map((p, i) => {
    if (!dues[i]) return p;
    const extra = rest > 0 ? 1 : 0;
    rest -= extra;
    return receive(p, shares[i] + extra, via, by, later);
  });
}

export const paymentOf = ({ price, paid, amountPaid, receipts, paidAt, paidBy, paidVia }: Payment): Payment => ({ price, paid, amountPaid, receipts, paidAt, paidBy, paidVia });

type Paying = Pick<Booking, 'price' | 'paid' | 'amountPaid' | 'status'>;
/** What a guest still has to pay */
export const amountDue = (b: Paying) => (b.paid || b.status === 'Cancelled' ? 0 : Math.max(0, b.price - b.amountPaid));
export const discountOf = (b: Pick<Booking, 'price' | 'paid' | 'amountPaid'>) => (b.paid ? Math.max(0, b.price - b.amountPaid) : 0);

// Moving a booking along: arrive, leave, cancel
function arrive(b: Booking, body: Body, kinds: string[]): Partial<Booking> {
  if (b.status !== 'Reserved') throw new HttpError(409, `${b.guestName} is already ${b.status.toLowerCase()}`);
  const now = today();
  return { status: 'Checked In', checkIn: now, estCheckOut: b.estCheckOut && b.estCheckOut < now ? '' : b.estCheckOut, bedding: checkBedding(body.bedding, kinds) };
}

function leave(b: Booking): Partial<Booking> {
  if (b.status !== 'Checked In') throw new HttpError(409, `${b.guestName} is already ${b.status.toLowerCase()}`);
  const now = today();
  // A check-in dated tomorrow by mistake must not give a stay below zero
  const from = b.checkIn && b.checkIn < now ? b.checkIn : now;
  return { status: 'Checked Out', checkIn: from, checkOut: now, daysStay: daysBetween(from, now) };
}

/** `refunded` says that the guest got their money back, so it no longer counts as received. */
function cancelled(b: Booking, body: Body): Partial<Booking> {
  if (b.status !== 'Reserved') throw new HttpError(409, `Only a reservation can be cancelled, and ${b.guestName} is ${b.status.toLowerCase()}`);
  return { status: 'Cancelled', ...(body.refunded === true ? unpaid(b.price) : {}) };
}

export type Step = 'check_in' | 'check_out' | 'cancel' | 'take_payment' | 'bedding_back';

/**
 * Moves one booking, or a whole family at once. The first is the one that was pressed: bedding
 * belongs to it, and one payment is shared out among everyone who still owes.
 */
export function moveAll(step: Step, all: Booking[], body: Body, by: string, kinds: string[]): Partial<Booking>[] {
  const [lead] = all;
  const dues = all.map(amountDue);
  const paying = step === 'take_payment' || body.paid === true;
  if (paying && !dues.some(Boolean)) {
    // Two desks can't both take the money
    if (lead.paid) throw new HttpError(409, `${lead.guestName} has already paid ${rupees(lead.amountPaid)}`);
    if (step === 'take_payment') throw new HttpError(409, `${lead.guestName} has nothing to pay`);
  }
  const payments = paying ? splitPayment(all.map(paymentOf), { ...body, paid: true }, by) : [];
  const given = addUp(all.map(b => b.bedding));
  return all.map((b, i) => ({
    ...(step === 'check_in' ? arrive(b, i ? {} : body, kinds)
      : step === 'check_out' ? { ...leave(b), owes: i ? {} : notReturned(body.missing, given) }
      : step === 'cancel' ? cancelled(b, body)
      : step === 'bedding_back' ? { owes: {} } : {}),
    ...(dues[i] ? payments[i] : {}),
  }));
}

// ── One change for many guests ────────────────────────────────────────────────
export type MassAction = 'badge' | 'check_in' | 'check_out';
/** Who the change is for: a check-in for reservations, a check-out for guests who are staying */
export const massFits = (action: MassAction, b: Pick<Booking, 'status' | 'badge'>, badge = '') =>
  (action === 'badge' ? b.badge !== badge : b.status === (action === 'check_in' ? 'Reserved' : 'Checked In'));

export interface Mass { action: MassAction; badge: string; date: string; ids: string[] }
export function checkMass(body: Body, badges: string[]): Mass {
  const action = oneOf(body.action, ['badge', 'check_in', 'check_out'] as const, 'The action', '' as MassAction);
  if (!action) throw bad('Please choose what to do');
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)))] : [];
  if (!ids.length) throw bad('Please select at least one guest');
  if (ids.length > MAX_ROWS) throw bad(`Please select at most ${MAX_ROWS} guests at once`);
  const day = action === 'badge' ? '' : date(body.date, 'The date');
  if (action !== 'badge' && !day) throw bad('Please choose a date');
  if (day > today()) throw bad('Please choose today or an earlier day');
  return { action, ids, date: day, badge: action === 'badge' ? oneIn(badges, body.badge, 'badges', '') : '' };
}

/** The selected guests as they become. Those the change isn't for are left out. */
export function massChanges(mass: Mass, selected: Booking[]): Booking[] {
  const { action, badge, date: day } = mass;
  const fit = selected.filter(b => massFits(action, b, badge));
  if (!fit.length) {
    throw new HttpError(409, action === 'badge' ? 'These guests have that already' : action === 'check_in' ? 'None of these guests has a reservation to check in' : 'None of these guests is staying now');
  }
  if (action === 'badge') return fit.map(b => ({ ...b, badge }));
  if (action === 'check_in') {
    return fit.map(b => ({ ...b, status: 'Checked In' as const, checkIn: day, estCheckOut: b.estCheckOut && b.estCheckOut < day ? '' : b.estCheckOut }));
  }
  const late = fit.filter(b => b.checkIn > day);
  if (late.length) throw bad(`These guests arrived after that day: ${few(late.map(b => b.guestName))}`);
  return fit.map(b => ({ ...b, status: 'Checked Out' as const, checkIn: b.checkIn || day, checkOut: day, daysStay: daysBetween(b.checkIn || day, day) }));
}

/** What to ask when badges come or go: `active` is everyone who has a bed, as it was. */
export function massQuestions(before: Booking[], after: Booking[], active: Booking[], byDate: boolean): Question[] {
  const had = new Map(before.map(b => [b.id, b]));
  const changed = after.filter(b => takesBed(b.status) && !b.badge !== !had.get(b.id)!.badge);
  const ids = new Set(after.map(b => b.id));
  return byRoom(changed).flatMap(([roomNo, who]) => badgeQuestion(roomNo, active.filter(b => b.roomNo === roomNo && !ids.has(b.id)), who, byDate));
}

// ── Bedding ───────────────────────────────────────────────────────────────────
export const beddingCount = (b: Bedding) => Object.values(b).reduce((n, x) => n + x, 0);

/** All of it together */
export function addUp(list: Bedding[]): Bedding {
  const sum: Bedding = {};
  for (const b of list) for (const [kind, n] of Object.entries(b)) if (n) sum[kind] = (sum[kind] ?? 0) + n;
  return sum;
}

/** The event's kinds, and after them those that only `b` still has: a kind can leave the list while guests have it. */
export const withOwn = (kinds: string[], ...all: Bedding[]) => [...new Set([...kinds, ...all.flatMap(b => Object.keys(b).filter(k => b[k] > 0))])];

/** "1 × Mattress, 2 × Pillow", in the order of Settings */
export const beddingText = (b: Bedding, kinds: string[]) => withOwn(kinds, b).filter(k => b[k] > 0).map(k => `${b[k]} × ${k}`).join(', ');

/** Counts for the kinds that are allowed, without the empty ones */
function checkBedding(sent: unknown, kinds: string[], max?: number): Bedding {
  const given = new Map<string, number>();
  for (const [name, n] of Object.entries(sent && typeof sent === 'object' ? sent : {})) {
    const amount = count(n, text(name, 30), max);
    if (!amount) continue;
    if (!kinds.includes(name)) throw notIn(text(name, 30), 'bedding');
    given.set(name, amount);
  }
  return Object.fromEntries(kinds.filter(k => given.has(k)).map(k => [k, given.get(k)!]));
}

export function checkLot(body: Body, kinds: string[], existing?: BeddingLot): Omit<BeddingLot, 'id' | 'createdBy'> {
  const b = { ...existing, ...body };
  const lot = { date: date(b.date, 'The date') || today(), note: text(b.note, 100), items: checkBedding(b.items, withOwn(kinds, existing?.items ?? {}), 100_000) };
  if (!beddingCount(lot.items)) throw bad('Please enter how many came in');
  if (lot.date > today()) throw bad('Please choose today or an earlier day');
  return lot;
}
export const stockOf = (lots: BeddingLot[]) => addUp(lots.map(l => l.items));

/** What stays away can't be more than what they were given. */
function notReturned(sent: unknown, given: Bedding): Bedding {
  const b = (sent ?? {}) as Body;
  return addUp(Object.entries(given).map(([kind, n]) => ({ [kind]: Math.min(n, count(b[kind], kind)) })));
}

export const takesBed = (status: BookingStatus) => status === 'Checked In' || status === 'Reserved';

// ── Beds by date ──────────────────────────────────────────────────────────────
// An event can switch this on in Settings. Without it, everyone who is staying or has a
// reservation takes a bed right away, whatever their days are.
type Stay = Pick<Booking, 'status' | 'checkIn' | 'estCheckIn' | 'estCheckOut'>;

/**
 * The days someone has their bed. It is free again on the day they leave, once they have checked out.
 * Someone who is late, to come or to leave, keeps it until the desk says what happened.
 */
export function nightsOf(b: Stay, now = today()): Nights {
  const from = b.status === 'Reserved' && b.estCheckIn > now ? b.estCheckIn : now;
  const to = b.estCheckOut;
  if (to && to < now) return { from, to: '' };
  return { from, to: to && to <= from ? addDays(from, 1) : to };
}
export const hasBedOn = ({ from, to }: Nights, day: string) => from <= day && (!to || day < to);
const overlap = (a: Nights, b: Nights) => (!a.to || b.from < a.to) && (!b.to || a.from < b.to);
/** Whether an edit gives someone their bed on days they didn't have it */
const staysLonger = (before: Nights, after: Nights) => after.from < before.from || (!!before.to && (!after.to || after.to > before.to));

/** The day with the most beds taken while any of `who` is there. Those are left out of `taken`. */
export function fullestDay(here: (Nights & { n?: number })[], who: Nights[]) {
  let most = { day: who[0].from, taken: 0, coming: 0 };
  // The count only goes up on a day when someone comes
  for (const day of new Set([...who, ...here].map(s => s.from))) {
    const coming = who.filter(s => hasBedOn(s, day)).length;
    if (!coming) continue;
    const taken = here.reduce((sum, s) => sum + (hasBedOn(s, day) ? s.n ?? 1 : 0), 0);
    if (taken + coming > most.taken + most.coming) most = { day, taken, coming };
  }
  return most;
}

/** Guests with the same days together, to send with the room */
export function groupStays(guests: Booking[], now = today()): Stays[] {
  const groups = new Map<string, Stays>();
  for (const b of guests) {
    const nights = nightsOf(b, now);
    const key = [b.status, b.badge, nights.from, nights.to].join('|');
    const has = groups.get(key);
    if (has) has.n++;
    else groups.set(key, { ...nights, status: b.status, badge: b.badge, n: 1 });
  }
  return [...groups.values()];
}

/** A room as it is on one day: only who has a bed then counts. The others are in `other`. */
export function roomOn(room: RoomWithGuests, day: string, now = today()): RoomWithGuests & { other: Booking[] } {
  const guests = room.guests.filter(b => hasBedOn(nightsOf(b, now), day));
  return {
    ...room, guests, badges: badgesOf(guests), other: room.guests.filter(b => !guests.includes(b)),
    checkedIn: guests.filter(b => b.status === 'Checked In').length, reserved: guests.filter(b => b.status === 'Reserved').length,
  };
}

/** The room as it would be without this booking, for the desk to choose where it goes */
export function withoutStay(room: RoomWithCounts, b: Booking): RoomWithCounts {
  if (!room.stays || room.number !== b.roomNo || !takesBed(b.status)) return room;
  const own = groupStays([b])[0];
  return { ...room, stays: room.stays.map(s => (s.status === own.status && s.badge === own.badge && s.from === own.from && s.to === own.to ? { ...s, n: s.n - 1 } : s)).filter(s => s.n > 0) };
}

/** What to show for a room while someone chooses one: for their days where the event counts beds by date. */
export function bedsFor(room: RoomWithCounts, nights: Nights[] = []): { taken: number; badges: string[]; day: string } {
  if (!room.stays) return { taken: room.checkedIn + room.reserved, badges: room.badges, day: '' };
  const who = nights.length ? nights : [{ from: today(), to: addDays(today(), 1) }];
  const { taken, day } = fullestDay(room.stays, who);
  return { taken, day, badges: badgesOf(room.stays.filter(s => who.some(w => overlap(s, w)))) };
}

/** Someone who has a bed in a room, or is about to get one */
export type InRoom = Pick<Booking, 'guestName' | 'badge'> & Stay & { familyId?: string };
interface Question { code: 'ROOM_FULL' | 'ROOM_KEPT'; text: string }

/**
 * What to ask before these people, who come together, get a bed in the room: it has too few beds,
 * or it would mix a guest with a badge and one without, who aren't one family.
 */
export function roomQuestions(room: Pick<Room, 'number' | 'capacity' | 'active'> | null, here: InRoom[], who: InRoom[], byDate: boolean): Question[] {
  if (!room) throw bad('That room doesn’t exist');
  if (!room.active) throw new HttpError(409, `Room ${room.number} is closed`);
  const ask: Question[] = [];
  if (byDate) {
    const { day, taken, coming } = fullestDay(here.map(b => nightsOf(b)), who.map(b => nightsOf(b)));
    if (taken + coming > room.capacity) {
      ask.push({ code: 'ROOM_FULL', text: coming > 1
        ? `Room ${room.number} has ${Math.max(0, room.capacity - taken)} free beds for ${coming} people on ${showDate(day)}`
        : `Room ${room.number} is full on ${showDate(day)} (${taken} of ${room.capacity} beds taken)` });
    }
  } else if (here.length + who.length > room.capacity) {
    ask.push({ code: 'ROOM_FULL', text: who.length > 1
      ? `Room ${room.number} has ${Math.max(0, room.capacity - here.length)} free beds for ${who.length} people`
      : `Room ${room.number} is full (${here.length} of ${room.capacity} beds taken)` });
  }
  return [...ask, ...badgeQuestion(room.number, here, who, byDate)];
}

/** Whether an edited booking has to be checked against the room again: they move in, or stay on days they didn't have. */
export const needsBed = (before: Booking, after: Stay & Pick<Booking, 'roomNo'>, byDate: boolean) =>
  takesBed(after.status) && (after.roomNo !== before.roomNo || !takesBed(before.status) || (byDate && staysLonger(nightsOf(before), nightsOf(after))));

/** What to ask when reservations come in before their day, into rooms that others have until then. `active` is everyone who has a bed. */
export function earlyQuestions(before: Booking[], after: Booking[], active: Booking[], rooms: Room[]): Question[] {
  const had = new Map(before.map(b => [b.id, b]));
  const early = after.filter(b => needsBed(had.get(b.id)!, b, true));
  const ids = new Set(early.map(b => b.id));
  return byRoom(early).flatMap(([roomNo, who]) => {
    const room = rooms.find(r => r.number === roomNo);
    // They have the bed already, so a room that closed since then is no reason to stop them
    return room ? roomQuestions({ ...room, active: true }, active.filter(b => b.roomNo === roomNo && !ids.has(b.id)), who, true) : [];
  });
}

/** Whether these people would mix guests with a badge and without one who aren't one family */
export function badgeQuestion(roomNo: string, all: InRoom[], who: InRoom[], byDate: boolean): Question[] {
  const here = byDate ? all.filter(h => who.some(w => overlap(nightsOf(h), nightsOf(w)))) : all;
  const theirFamilies = new Set(who.map(w => w.familyId).filter(Boolean));
  const others = here.filter(h => !h.familyId || !theirFamilies.has(h.familyId));
  const important = others.filter(h => h.badge);
  const families = new Set(important.map(h => h.familyId));
  const general = others.filter(h => !h.badge && !(h.familyId && families.has(h.familyId)));
  const theirs = who.filter(w => w.badge);
  if (important.length && !theirs.length) {
    return [{ code: 'ROOM_KEPT', text: `Room ${roomNo} is for ${withBadges(important)}. Without a badge: ${few(who.map(w => w.guestName))}` }];
  }
  if (general.length && theirs.length) {
    return [{ code: 'ROOM_KEPT', text: `${withBadges(theirs)} would share room ${roomNo} with guests without a badge: ${few(general.map(g => g.guestName))}` }];
  }
  return [];
}
/** "Asha Patel, Kiran Shah, Mina Shah +2" */
const few = (names: string[]) => names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '');
const withBadges = (people: InRoom[]) => few(people.map(p => `${p.guestName} (${p.badge})`));
export const badgesOf = (people: Pick<Booking, 'badge'>[]) => [...new Set(people.map(p => p.badge).filter(Boolean))].sort();

type Sleeper = Pick<Person, 'gender' | 'ageCategory'>;
const ONLY = { Male: 'men', Female: 'women' } as const;

/** Whether this person may sleep in the room. Children go with either parent, and for "Other" the desk decides. */
export const fits = (room: Pick<Room, 'forGender'>, p: { gender: string; ageCategory: string }) =>
  !room.forGender || p.ageCategory === 'Child' || p.gender === 'Other' || p.gender === room.forGender;

export function checkFits(room: Pick<Room, 'number' | 'forGender'>, people: (Sleeper & { guestName: string })[]) {
  const wrong = people.filter(p => !fits(room, p));
  if (wrong.length && room.forGender) {
    throw new HttpError(409, `Room ${room.number} is only for ${ONLY[room.forGender]}, so it can’t take ${wrong.map(p => p.guestName).join(', ')}`);
  }
}

/** A room can't become a men's or women's room around the guests who don't belong in one. */
export function checkRoomChange(room: Pick<Room, 'number' | 'forGender'>, guests: (Sleeper & { guestName: string })[]) {
  const wrong = guests.filter(p => !fits(room, p));
  if (wrong.length && room.forGender) {
    const names = wrong.slice(0, 3).map(p => p.guestName).join(', ');
    throw new HttpError(409, `Room ${room.number} can’t be only for ${ONLY[room.forGender]} yet. Move ${wrong.length > 3 ? `${names} and ${wrong.length - 3} more` : names} first.`);
  }
}

/** Everyone by the room they go to */
export function byRoom<T extends { roomNo: string }>(people: T[]): [string, T[]][] {
  const rooms = new Map<string, T[]>();
  for (const p of people) rooms.set(p.roomNo, [...(rooms.get(p.roomNo) ?? []), p]);
  return [...rooms].sort(([a], [b]) => (a < b ? -1 : 1)); // always in one order, so two desks can't block each other
}
/** All the questions about all the rooms at once. `code` says which kinds they are. */
export function askOnce(questions: Question[]) {
  if (questions.length) throw new HttpError(409, questions.map(q => q.text).join('; '), [...new Set(questions.map(q => q.code))].join(' '));
}

export function checkEdit(sent: unknown, stored: string) {
  if (typeof sent === 'string' && sent && sent !== stored) {
    throw new HttpError(409, 'Someone else changed this booking while you had it open. Close it and open it again.', 'CHANGED');
  }
}

/** The pass is from another event, or its booking was deleted. */
export const noPass = () => new HttpError(404, 'This pass isn’t from this event, or its booking was deleted');

/** When the guest is expected to leave. */
export const dueOut = (b: Pick<Booking, 'estCheckOut' | 'checkOut'>) => b.estCheckOut || b.checkOut;

export function dueState(b: Booking, now = today()): 'overdue' | 'today' | null {
  const due = b.status === 'Checked In' ? dueOut(b) : b.status === 'Reserved' ? b.estCheckIn : '';
  if (!due || due > now) return null;
  return due < now ? 'overdue' : 'today';
}

// ── Rooms ─────────────────────────────────────────────────────────────────────
export function checkRoom(body: Body, types: string[], existing?: Room): Omit<Room, 'id'> {
  const b = { ...existing, ...body };
  const number = existing ? existing.number : text(b.number, 20);
  if (!number) throw bad('Please enter a room number');
  const capacity = Number(b.capacity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) throw bad('Beds must be a whole number from 1 to 500');
  const floor = Number(b.floor ?? 1);
  if (!Number.isInteger(floor) || floor < -5 || floor > 100) throw bad('Please check the floor number');
  return {
    number,
    dormName: text(b.dormName, 50),
    type: oneIn(types, b.type, 'room types', types[0], existing?.type),
    floor,
    capacity,
    active: b.active !== false,
    description: longText(b.description, 500),
    price: rupeesIn(b.price, 'The price'),
    forGender: (b.forGender as unknown) === 'Anyone' ? '' : oneOf(b.forGender, ['', 'Male', 'Female'] as const, 'For', ''),
  };
}

export function occupancyStatus(taken: number, capacity: number): OccupancyStatus {
  if (taken <= 0) return 'Vacant';
  if (taken < capacity) return 'Partial';
  return taken === capacity ? 'Full' : 'Overbooked';
}

const byNumber = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
export const sortRooms = <T extends Pick<Room, 'dormName' | 'number'>>(rooms: T[]): T[] =>
  [...rooms].sort((a, b) => byNumber.compare(a.dormName, b.dormName) || byNumber.compare(a.number, b.number));

export function buildDashboard(rooms: RoomWithCounts[], active: Booking[], money: Pick<Dashboard, 'collected' | 'collectedUpi' | 'byDate' | 'backup'>, now = today()): Dashboard {
  const guests = new Map<string, Booking[]>();
  for (const b of active) {
    const list = guests.get(b.roomNo);
    if (list) list.push(b);
    else guests.set(b.roomNo, [b]);
  }
  const withGuests: RoomWithGuests[] = sortRooms(rooms).map(r => ({
    ...r,
    guests: (guests.get(r.number) ?? []).sort((a, b) => a.guestName.localeCompare(b.guestName)),
  }));
  return { today: now, rooms: withGuests, ...money };
}

const WEEK = 7 * 86_400_000;
/**
 * Whether an event needs a new backup: it has bookings, and changed since the last one, which is a week old
 * or was never made. Times are ISO; `last` and `changed` may be empty.
 */
export function backupState(last: string, changed: string, bookings: boolean, now = Date.now()): Dashboard['backup'] {
  const old = !last || (changed > last && now - Date.parse(last) >= WEEK);
  return { last: last && today(new Date(last)), due: bookings && old };
}

// ── Services ──────────────────────────────────────────────────────────────────
export function checkTicket(body: Body, user: string, kinds: string[], existing?: Ticket, now = today()): Omit<Ticket, 'id'> {
  const b = { ...existing, ...body };
  const roomNo = text(b.roomNo, 20);
  const description = longText(b.description, 500);
  if (!roomNo) throw bad('Please choose a room');
  if (!description) throw bad('Please describe the problem');
  const startDate = date(b.startDate, 'The start date');
  const endDate = date(b.endDate, 'The end date');
  if (startDate && endDate && endDate < startDate) throw bad('The end date is before the start date');
  return {
    dateReported: date(b.dateReported, 'The report date') || now,
    roomNo,
    category: oneIn(kinds, b.category, 'service kinds', kinds.includes('Other') ? 'Other' : kinds[0], existing?.category),
    description,
    priority: oneOf(b.priority, PRIORITIES, 'Priority', 'Medium'),
    reportedBy: text(b.reportedBy, 100) || user,
    assignedTo: text(b.assignedTo, 100),
    status: oneOf(b.status, TICKET_STATUSES, 'Status', 'Reported'),
    startDate,
    endDate,
    comments: longText(b.comments, 1000),
  };
}

const TICKET_ORDER = { 'In Process': 0, Reported: 1, Completed: 2 };
const PRIORITY_ORDER = { Critical: 0, High: 1, Medium: 2, Low: 3 };
export const sortTickets = (tickets: Ticket[]) => [...tickets].sort((a, b) =>
  TICKET_ORDER[a.status] - TICKET_ORDER[b.status]
  || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
  || b.dateReported.localeCompare(a.dateReported));

export const needsRepair = (t: Ticket) => t.status !== 'Completed' && (t.priority === 'High' || t.priority === 'Critical');

// ── Staff, users, settings ────────────────────────────────────────────────────
export function checkStaff(body: Body, existing?: StaffMember): Omit<StaffMember, 'id'> {
  const b = { ...existing, ...body };
  const name = cleanName(b.name);
  if (!name) throw bad('Please enter a name');
  const email = text(b.email, 254);
  if (email && !isEmail(email)) throw bad('That email address doesn’t look right');
  return {
    name,
    role: text(b.role, 100),
    department: text(b.department, 50) || 'Front Office',
    email,
    phone: checkPhone(b.phone, existing?.phone),
    shift: oneOf(b.shift, ['Morning', 'Evening', 'Night'] as const, 'Shift', 'Morning'),
    status: oneOf(b.status, ['Active', 'On Leave', 'Off Duty'] as const, 'Status', 'Active'),
    joinDate: date(b.joinDate, 'The joining date'),
  };
}

export interface UserFields { name: string; role: Role; permissions: Permissions; forceChangePw: boolean }

// ── Events ────────────────────────────────────────────────────────────────────
export function checkEvent(body: Body, existing?: Omit<EventInfo, 'id'>): Omit<EventInfo, 'id'> {
  const b = { ...existing, ...body };
  const name = text(b.name, 100);
  if (!name) throw bad('Please enter the event’s name');
  const place = text(b.place, 100);
  if (!place) throw bad('Please enter the place');
  const startDate = date(b.startDate, 'The first day');
  const endDate = date(b.endDate, 'The last day');
  if (!startDate || !endDate) throw bad('Please enter the first and last day');
  if (endDate < startDate) throw bad('The last day is before the first day');
  return { name, place, startDate, endDate, notes: longText(b.notes, 500) };
}

export type EventState = 'current' | 'upcoming' | 'past';
export const eventState = (e: Pick<EventInfo, 'startDate' | 'endDate'>, now = today()): EventState =>
  (e.endDate < now ? 'past' : e.startDate > now ? 'upcoming' : 'current');

/** After its last day an event can only be looked at. */
export const isOver = (e: Pick<EventInfo, 'endDate'>, now = today()) => e.endDate < now;
export function checkNotOver(e: Pick<EventInfo, 'endDate'>) {
  if (isOver(e)) throw new HttpError(403, `This event ended on ${showDate(e.endDate)}, so nothing in it can be changed`, 'EVENT_OVER');
}

/** Running events first, then the next ones, then the past with the newest on top. */
export function sortEvents<T extends EventInfo>(events: T[], now = today()): T[] {
  const rank = { current: 0, upcoming: 1, past: 2 };
  return [...events].sort((a, b) => {
    const state = eventState(a, now);
    return rank[state] - rank[eventState(b, now)]
      || (state === 'past' ? b.endDate.localeCompare(a.endDate) : a.startDate.localeCompare(b.startDate))
      || a.name.localeCompare(b.name);
  });
}

export function checkUser(body: Body, existing?: UserFields): UserFields {
  const b = { ...existing, ...body };
  const name = cleanName(b.name);
  if (!name) throw bad('Please enter a name');
  const role = oneOf(b.role, ROLES, 'Role', 'Viewer');
  const sent = (b.permissions ?? {}) as Partial<Permissions>;
  return {
    name,
    role,
    permissions: role === 'Owner'
      ? permissionSet('all')
      : permissionSet(PERMISSIONS.map(p => p.key).filter(k => sent[k] === true)),
    forceChangePw: b.forceChangePw !== false,
  };
}

export interface Place { id: string; role: 'Editor' | 'Viewer'; permissions: Permissions }

/** The events someone is in, with a role and pages for each. Nothing sent means nothing changes. */
export function checkPlaces(value: unknown): Place[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 500) throw bad('Please choose the events again');
  const places = value.map((p: Body): Place => {
    const id = text(p?.id, 36);
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw bad('Please choose the events again');
    const sent = (p.permissions ?? {}) as Partial<Permissions>;
    return { id, role: oneOf(p.role, ['Editor', 'Viewer'], 'Role', 'Viewer'), permissions: permissionSet(PERMISSIONS.map(x => x.key).filter(k => sent[k] === true)) };
  });
  return [...new Map(places.map(p => [p.id, p])).values()];
}

export function checkEmail(value: unknown): string {
  const email = text(value, 254).toLowerCase();
  if (!isEmail(email)) throw bad('Please enter a valid email address');
  return email;
}

const UPI_ID = /^[\w.-]{2,100}@[a-z][\w.]{1,60}$/i;

/** A setting that isn't a list */
function checkQuestions(value: unknown): RequestForm['questions'] {
  const list = Array.isArray(value) ? value as Body[] : [];
  if (list.length > MAX_QUESTIONS) throw bad(`The form can have at most ${MAX_QUESTIONS} questions of your own`);
  const all = list.map((q, i) => {
    const words = text(q?.text, 80);
    if (!words) throw bad('Please write every question, or remove the empty one');
    const choices = [...new Set((Array.isArray(q.choices) ? q.choices : []).map(c => text(c, 40)).filter(Boolean))];
    if (choices.length === 1) throw bad(`${words}: give at least 2 answers to choose from, or none`);
    if (choices.length > 12) throw bad(`${words}: give at most 12 answers to choose from`);
    return { id: /^[a-z0-9]{1,12}$/.test(String(q.id)) ? String(q.id) : `q${i}`, text: words, must: q.must === true, choices };
  });
  const seen = new Set<string>();
  for (const q of all) {
    if (seen.has(q.text.toLowerCase())) throw bad(`${q.text} is on the form twice`);
    seen.add(q.text.toLowerCase());
  }
  // An id says which answer belongs to which question
  return all.map((q, i) => (all.findIndex(x => x.id === q.id) === i ? q : { ...q, id: `${q.id.slice(0, 9)}x${i}` }));
}

function checkAnswers(sent: unknown, questions: RequestForm['questions']): GuestRequest['answers'] {
  const given = (sent ?? {}) as Body;
  return questions.flatMap(q => {
    const answer = text(given[q.id], 150);
    if (!answer && q.must) throw bad(`Please answer this question: ${q.text}`);
    if (answer && q.choices.length && !q.choices.includes(answer)) throw bad(`Please choose one of the answers: ${q.text}`);
    return answer ? [{ question: q.text, answer }] : [];
  });
}

export const isOneSetting = (key: unknown) => key === 'upi' || key === 'form' || key === 'bedsByDate';
export function checkSetting(body: Body, role: Role): { [K in 'upi' | 'form' | 'bedsByDate']: { key: K; value: Settings[K] } }['upi' | 'form' | 'bedsByDate'] {
  const { key, value } = body;
  if (key === 'bedsByDate') {
    if (role !== 'Owner') throw new HttpError(403, 'Only an Owner can change how beds are counted');
    return { key, value: value === true };
  }
  if (key === 'form') {
    if (role !== 'Owner') throw new HttpError(403, 'Only an Owner can change the request form');
    const v = (value ?? {}) as Body;
    const ask = (x: unknown) => oneOf(x, ASKS, 'Each question', 'optional');
    return { key, value: { note: longText(v.note, 500), city: ask(v.city), leave: ask(v.leave), notes: ask(v.notes), ages: v.ages !== false, family: v.family !== false, questions: checkQuestions(v.questions) } };
  }
  if (key === 'upi') {
    // Whoever changes this decides where the money goes
    if (role !== 'Owner') throw new HttpError(403, 'Only an Owner can change where UPI payments go');
    const v = (value ?? {}) as Body;
    const id = text(v.id, 200);
    if (id && !UPI_ID.test(id)) throw bad('That UPI ID doesn’t look right. It’s like name@bank.');
    return { key, value: { id, name: id ? text(v.name, 50) : '' } };
  }
  throw bad('Unknown setting');
}

// ── The lists in Settings ─────────────────────────────────────────────────────
/** Their entries are stored by name wherever they are used. `least` must stay, since a room or ticket always has one. */
const LISTS = {
  roomTypes: { most: 50, least: 1 },
  maintCategories: { most: 50, least: 1 },
  beddingKinds: { most: 10, least: 0 },
  badges: { most: 10, least: 0 },
};
export type ListKey = keyof typeof LISTS;
export const LIST_KEYS = Object.keys(LISTS) as ListKey[];

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const notIn = (name: string, list: string) => bad(`${name} isn’t in this event’s ${list}. Add it in Settings, or load the page again.`);

/** One entry of a list, spelled as in Settings. What was there before may stay, whatever the list says. */
function oneIn(list: string[], value: unknown, what: string, empty: string, had?: string): string {
  const name = text(value, 50);
  if (!name) return empty;
  if (name === had) return name;
  const found = list.find(x => same(x, name));
  if (!found) throw notIn(name, what);
  return found;
}

export type ListChange = { key: ListKey; list: string[] } & ({ step: 'add' | 'remove'; name: string } | { step: 'rename'; name: string; to: string });

/** Adds, removes or renames one entry, so that two people can change a list at the same time. */
export function changeList(body: Body, settings: Settings): ListChange {
  const key = LIST_KEYS.find(k => k === body.key);
  if (!key) throw bad('Unknown setting');
  const { most, least } = LISTS[key];
  const list = settings[key];
  const fresh = (value: unknown, others: string[]) => {
    const name = text(value, 30);
    if (!name) throw bad('Please enter a name');
    if (name in {}) throw bad('Please choose another name'); // bedding names are keys of an object later on
    if (others.some(x => same(x, name))) throw new HttpError(409, `${name} is already in the list`);
    return name;
  };
  if (body.add !== undefined) {
    const name = fresh(body.add, list);
    if (list.length >= most) throw bad(`This list can have at most ${most} entries`);
    return { key, step: 'add', name, list: [...list, name] };
  }
  if (body.remove === undefined && body.rename === undefined) throw bad('This page is out of date. Please load it again.');
  const name = text(body.remove ?? body.rename, 50);
  if (!list.includes(name)) throw new HttpError(409, `${name} is no longer in the list. Please load the page again.`);
  const rest = list.filter(x => x !== name);
  if (body.remove !== undefined) {
    if (rest.length < least) throw bad('Keep at least one entry in the list');
    return { key, step: 'remove', name, list: rest };
  }
  const to = fresh(body.to, rest);
  return { key, step: 'rename', name, to, list: list.map(x => (x === name ? to : x)) };
}

/** What uses each entry of each list: how many rooms, tickets, bookings or lots of bedding */
export type Uses = Record<ListKey, Record<string, Partial<Record<UsedBy, number>>>>;
export type UsedBy = 'room' | 'ticket' | 'booking' | 'lot';
export const noUses = (): Uses => ({ roomTypes: {}, maintCategories: {}, beddingKinds: {}, badges: {} });

/** "12 bookings and 1 lot of bedding" */
export const usedBy = (uses: Partial<Record<UsedBy, number>> = {}): string => (['room', 'ticket', 'booking', 'lot'] as const)
  .filter(k => uses[k]).map(k => `${uses[k]} ${k === 'lot' ? (uses[k] === 1 ? 'lot of stock' : 'lots of stock') : uses[k] === 1 ? k : `${k}s`}`).join(' and ');

/** Bedding can leave the list at any time: whoever has some keeps it until it is back, and old bookings still show it. */
export const canGo = (key: ListKey) => key === 'beddingKinds';

export function checkUnused(change: ListChange, uses: Uses) {
  const by = change.step === 'remove' && !canGo(change.key) && usedBy(uses[change.key][change.name]);
  if (by) throw new HttpError(409, `${change.name} is used by ${by}, so it can’t be removed. You can rename it.`);
}

/** Bedding with another name for one kind. Where both names were used, they count together. */
export const renameKind = (b: Bedding, from: string, to: string): Bedding =>
  addUp([Object.fromEntries(Object.entries(b).filter(([k]) => k !== from)), { [to]: b[from] ?? 0 }]);

/** Copying an event: its lists get what they lack from the other one's. */
export function joinLists(to: Settings, from: Settings): Pick<Settings, ListKey> {
  const joined = LIST_KEYS.map(key => [key, [...to[key], ...from[key].filter(x => !to[key].some(y => same(x, y)))].slice(0, LISTS[key].most)]);
  return Object.fromEntries(joined);
}

/** The text a payment app reads from the QR code. */
export const upiLink = (upi: Settings['upi'], amount: number, note: string) =>
  `upi://pay?${Object.entries({ pa: upi.id, pn: upi.name || upi.id, am: String(amount), cu: 'INR', tn: note.slice(0, 60) })
    .map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%40/g, '@')}`).join('&')}`;

// ── Requests from the public page ─────────────────────────────────────────────
export type RequestFields = Pick<GuestRequest, 'people' | 'contact' | 'city' | 'arrive' | 'leave' | 'roomType' | 'notes' | 'answers'>;

/** `form` says what the page asked for. Anything it didn't ask is left out, whoever sends it. */
export function checkRequest(body: Body, event: Pick<EventInfo, 'endDate'>, form: RequestForm, now = today()): RequestFields {
  const sent = Array.isArray(body.people) ? body.people : [];
  if (sent.length > 1 && !form.family) throw bad('Please send one request for each person');
  if (sent.length > MAX_FAMILY) throw bad(`A family can have at most ${MAX_FAMILY} people`);
  if (sent.length && !text(body.contact, 40)) throw bad('Please enter your phone number');
  const contact = checkPhone(body.contact);
  const people = sent.map((p: Body, i): Asking => {
    const guestName = cleanName(p?.guestName);
    if (!guestName) throw bad('Please enter everyone’s name');
    // Rooms go by it, so nobody gets one by default
    if (!p.gender) throw bad('Please choose a gender for everyone');
    if (i && !p.relation) throw bad(`Please choose how ${guestName} is related to you`);
    return {
      guestName, gender: oneOf(p.gender, GENDERS, 'Gender', 'Male'), ageCategory: form.ages ? oneOf(p.ageCategory, AGES, 'Age group', 'Adult') : 'Adult',
      contact: i && p.contact !== undefined ? checkPhone(p.contact) : contact,
      arrive: date(p.arrive || body.arrive, 'The arrival date'), leave: form.leave === 'off' ? '' : date(p.leave ?? body.leave, 'The departure date'),
      relation: i ? oneOf(p.relation, RELATIONS, 'Relation', 'Other relative') : '',
    };
  });
  if (!people.length) throw bad('Please enter your name');
  for (const p of people) {
    const fault = !p.arrive ? 'Please choose the day you arrive'
      : p.arrive < now || p.arrive > event.endDate ? 'Please choose an arrival day before the event ends'
      : p.leave && p.leave < p.arrive ? 'The departure date is before the arrival date'
      : form.leave === 'must' && !p.leave ? 'Please choose the day you leave' : '';
    if (fault) throw bad(people.length > 1 ? `${p.guestName}: ${fault}` : fault);
  }
  const city = form.city === 'off' ? '' : text(body.city, 50);
  if (form.city === 'must' && !city) throw bad('Please enter your city');
  const notes = form.notes === 'off' ? '' : longText(body.notes, 500);
  if (form.notes === 'must' && !notes) throw bad('Please fill in what we should know');
  const days = people.map(p => p.arrive).sort();
  const last = people.map(p => p.leave).sort();
  return { people, contact, city, arrive: days[0], leave: last[0] ? last[last.length - 1] : '', roomType: '', notes, answers: checkAnswers(body.answers, form.questions) };
}

/** An approved request becomes a reservation for everyone on it, in one room or in one for each of them. */
export const requestBooking = (r: RequestFields, body: Body): Body => {
  const rooms = Array.isArray(body.roomNos) ? body.roomNos : [];
  const [first, ...people] = r.people.map((p, i) => ({
    guestName: p.guestName, contact: p.contact, gender: p.gender, ageCategory: p.ageCategory, estCheckIn: p.arrive, estCheckOut: p.leave, roomNo: rooms[i] ?? body.roomNo,
    ...(p.relation ? { notes: `${p.relation} of ${r.people[0].guestName}` } : {}),
  }));
  return {
    ...first, people, badge: body.badge, city: r.city, notes: [r.notes, ...r.answers.map(a => `${a.question} ${a.answer}`)].filter(Boolean).join('\n'), bookingType: 'Reservation',
    force: body.force, paid: body.paid, amountPaid: body.amountPaid, paidVia: body.paidVia,
  };
};

/** What the dates above the list of requests are about */
export type DatesFor = 'arrive' | 'leave' | 'stay' | 'asked';
/**
 * Whether someone on a request fits the dates, both ends included. An empty date has no limit.
 * With "stay", someone without a leaving date is there from their arrival on.
 */
export function fitsDates(p: Pick<Asking, 'arrive' | 'leave'>, asked: string, by: DatesFor, from: string, to: string): boolean {
  if (!from && !to) return true;
  if (by === 'stay') return (!to || p.arrive <= to) && (!from || !p.leave || p.leave >= from);
  const day = by === 'asked' ? asked : p[by];
  return !!day && (!from || day >= from) && (!to || day <= to);
}

export const requestPage = ({ name, place, startDate, endDate }: EventInfo, form: RequestForm): RequestPage => ({ name, place, startDate, endDate, form });

// ── Rows from an Excel file ───────────────────────────────────────────────────
export const MAX_ROWS = 1000;
export const nothingSaved = (errors: ImportResult['errors']): ImportResult => ({ saved: 0, updated: 0, skipped: 0, errors });

function eachRow(rows: unknown, work: (row: Body) => unknown): ImportResult['errors'] {
  if (!Array.isArray(rows) || !rows.length) throw bad('There are no rows in that file');
  if (rows.length > MAX_ROWS) throw bad(`Please send at most ${MAX_ROWS} rows at once`);
  const errors: ImportResult['errors'] = [];
  rows.forEach((row: Body, i) => {
    try {
      work(row ?? {});
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      errors.push({ row: Number(row?.row) || i + 2, message: e.message });
    }
  });
  return errors;
}

/** What to do with each room in the file: add it, change the one that is there, or leave that one alone. */
export function planRooms(rows: unknown, existing: Room[], update: boolean, guests: (Sleeper & { guestName: string; roomNo: string })[], types: string[]) {
  const known = new Map(existing.map(r => [r.number, r]));
  const seen = new Set<string>();
  const add: Omit<Room, 'id'>[] = [];
  const change: Room[] = [];
  let skipped = 0;
  const errors = eachRow(rows, row => {
    const number = text(row.number, 20);
    const old = known.get(number);
    // An empty cell keeps what the room has
    const sent = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== '' && v !== null && v !== undefined));
    const room = checkRoom(sent, types, old);
    if (seen.has(room.number)) throw bad(`Room ${room.number} is in the file twice`);
    seen.add(room.number);
    if (!old) return add.push(room);
    if (!update) return skipped++;
    checkRoomChange(room, guests.filter(g => g.roomNo === room.number));
    change.push({ ...room, id: old.id });
  });
  return { add, change, skipped, errors };
}

export type NewBooking = BookingFields & Payment & { family: string };

/** Checks every guest in the file against the rooms, counting the beds as they fill. */
export function planGuests(rows: unknown, kind: unknown, rooms: Room[], guests: (InRoom & { roomNo: string })[], by: string, lists: Choices & Pick<Settings, 'bedsByDate'>) {
  const bookingType = oneOf(kind, ['Walk-In', 'Reservation'] as const, 'Kind', 'Reservation');
  const beds = new Map(rooms.map(r => [r.number.toLowerCase(), { room: r, here: guests.filter(g => g.roomNo === r.number) as InRoom[] }]));
  const bookings: NewBooking[] = [];
  const errors = eachRow(rows, row => {
    const arriving = bookingType === 'Walk-In' ? { checkIn: row.arrive } : { estCheckIn: row.arrive };
    const b = newBooking({ ...row, ...arriving, checkOut: '', estCheckOut: row.leave, bookingType }, lists);
    const place = beds.get(b.roomNo.toLowerCase());
    if (!place) throw bad(`There is no room ${b.roomNo}`);
    checkFits(place.room, [b]);
    const family = text(row.family, 50).toLowerCase();
    const one: InRoom = { ...b, familyId: family || undefined };
    askOnce(roomQuestions(place.room, place.here, [one], lists.bedsByDate));
    const paid = row.amountPaid !== undefined && row.amountPaid !== null && row.amountPaid !== '';
    if (paid && !place.room.price) throw bad(`Room ${place.room.number} has no price, so it can’t have a payment`);
    const payment = checkPayment(unpaid(place.room.price), { paid, amountPaid: row.amountPaid, paidVia: row.paidVia, rest: 'later' }, by);
    place.here.push(one);
    bookings.push({ ...b, ...payment, roomNo: place.room.number, family });
  });
  return { bookings, errors };
}

// ── Reports ───────────────────────────────────────────────────────────────────
export function reportRange(query: Record<string, unknown>, now = today()) {
  const to = date(query.to, 'The end date') || now;
  const from = date(query.from, 'The start date') || addDays(to, -30);
  if (to < from) throw bad('The end date is before the start date');
  if (daysBetween(from, to) > 366) throw bad('Please choose a range of one year or less');
  return { from, to, dorm: text(query.dorm, 50), city: text(query.city, 50) };
}

/**
 * Counts arrivals and departures as events, so a guest who came and left
 * counts once in each. Bookings that were cancelled count in neither.
 */
export function buildReport(
  bookings: Booking[],
  roomDorms: Map<string, string>,
  range: { from: string; to: string; dorm: string; city: string },
): Report {
  const { from, to, dorm, city } = range;
  const wanted = city.toLowerCase();
  const rows = bookings.filter(b =>
    (!dorm || roomDorms.get(b.roomNo) === dorm) && (!wanted || b.city.toLowerCase().includes(wanted)));

  const empty = (): GenderCount => ({ male: 0, female: 0, other: 0, total: 0 });
  const add = (c: GenderCount, b: Booking) => {
    c[b.gender === 'Male' ? 'male' : b.gender === 'Female' ? 'female' : 'other']++;
    c.total++;
  };
  const cities = new Map<string, Report['cities'][number]>();
  const pending = new Map<string, Report['pending'][number]>();
  const days = new Map<string, Report['daily'][number]>();
  for (let d = from; d <= to; d = addDays(d, 1)) days.set(d, { date: d, checkIns: 0, checkOuts: 0, collected: 0, cash: 0, upi: 0 });

  const none = (): Money => ({ payments: 0, collected: 0, cash: 0, upi: 0, discount: 0, unpaid: 0, due: 0 });
  const all = none();
  const buildings = new Map<string, Money>();

  const coming = (['Checked In', 'Reserved', 'Checked Out'] as const).map((status): Coming => ({ status, guests: 0, part: 0, price: 0, paid: 0, due: 0 }));

  const totals = { checkIns: 0, checkOuts: 0, pending: 0 };
  for (const b of rows) {
    const came = b.receipts.filter(x => days.has(x.date));
    const due = amountDue(b);
    if (came.length || due) {
      const building = roomDorms.get(b.roomNo) || 'Other rooms';
      if (!buildings.has(building)) buildings.set(building, none());
      const sums = [all, buildings.get(building)!];
      for (const x of came) {
        for (const m of [...sums, days.get(x.date)!]) {
          m.collected += x.amount;
          if (x.via) m[x.via === 'UPI' ? 'upi' : 'cash'] += x.amount;
        }
      }
      for (const m of sums) {
        if (came.length) m.payments++;
        if (days.has(b.paidAt)) m.discount += discountOf(b);
        if (due) m.unpaid++;
        m.due += due;
      }
    }
    const row = due ? coming.find(c => c.status === b.status) : undefined;
    if (row) {
      row.guests++;
      if (b.amountPaid) row.part++;
      row.price += b.price;
      row.paid += b.amountPaid;
      row.due += due;
    }
    const name = b.city || 'Not given';
    const key = name.toLowerCase();
    const cityRow = () => {
      if (!cities.has(key)) cities.set(key, { city: name, checkIns: empty(), checkOuts: empty() });
      return cities.get(key)!;
    };
    const stayed = b.status === 'Checked In' || b.status === 'Checked Out';
    const inDay = stayed ? days.get(b.checkIn) : undefined;
    if (inDay) {
      add(cityRow().checkIns, b);
      inDay.checkIns++;
      totals.checkIns++;
    }
    const outDay = b.status === 'Checked Out' ? days.get(b.checkOut) : undefined;
    if (outDay) {
      add(cityRow().checkOuts, b);
      outDay.checkOuts++;
      totals.checkOuts++;
    }
    if (b.status === 'Reserved') {
      if (!pending.has(key)) pending.set(key, { city: name, ...empty() });
      add(pending.get(key)!, b);
      totals.pending++;
    }
  }
  return {
    from,
    to,
    cities: [...cities.values()].sort((a, b) =>
      b.checkIns.total - a.checkIns.total || b.checkOuts.total - a.checkOuts.total || a.city.localeCompare(b.city)),
    pending: [...pending.values()].sort((a, b) => b.total - a.total || a.city.localeCompare(b.city)),
    daily: [...days.values()],
    money: { ...all, buildings: [...buildings].map(([name, m]) => ({ name, ...m })).sort((a, b) => a.name.localeCompare(b.name)), coming },
    totals,
  };
}

// ── Lists in pages ────────────────────────────────────────────────────────────
export function paging(query: Record<string, unknown>) {
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const pageSize = Math.min(200, Math.max(1, Math.floor(Number(query.pageSize)) || 50));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function bookingFilters(query: Record<string, unknown>) {
  const q = (key: string) => text(query[key], 100);
  return {
    room: q('room'), q: guestSearch(query.q), city: q('city'),
    status: q('status'), roomType: q('roomType'), badge: q('badge'), gender: q('gender'), bookingType: q('bookingType'),
    from: date(query.from, 'The start date'), to: date(query.to, 'The end date'),
    payment: oneOf(query.payment, ['paid', 'part', 'due', ''], 'Payment', ''),
  };
}

/** How many days someone stayed, the first and the last counted; until today for who is still here. Null for who hasn't come. */
export const stayDays = (b: Pick<Booking, 'checkIn' | 'checkOut' | 'status'>, now = today()): number | null =>
  (b.checkIn && b.status !== 'Reserved' && b.status !== 'Cancelled' ? Math.max(1, daysBetween(b.checkIn, b.checkOut || now) + 1) : null);

// ── City names ────────────────────────────────────────────────────────────────
const lower = (s: string) => s.trim().toLowerCase();

/** How many letters differ, up to `most` + 1 */
function lettersApart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Known cities that are spelled nearly like this one: "Ahmdabad" finds Ahmedabad. */
export function likeCity(typed: string, known: string[]): string[] {
  const q = lower(typed);
  const all = [...known, ...CITIES];
  if (q.length < 4 || all.some(c => lower(c) === q)) return [];
  const most = q.length < 7 ? 1 : 2;
  return eachOnce(all).filter(c => lettersApart(q, lower(c), most) <= most);
}

/** What to offer while someone types a city: the event's own first, then the usual ones. */
export function suggestCities(typed: string, known: string[]): string[] {
  const q = lower(typed);
  const all = eachOnce([...known, ...CITIES]);
  if (!q) return all;
  if (all.some(c => c === typed)) return [];
  const starts = all.filter(c => lower(c).startsWith(q));
  const like = q.length < 4 ? [] : all.filter(c => lettersApart(q, lower(c).slice(0, q.length), 1) <= 1);
  return [...new Set([...starts, ...likeCity(typed, known), ...like, ...all.filter(c => lower(c).includes(q))])].slice(0, 8);
}

/** One spelling for each city: "surat " becomes the "Surat" that is there already. `known` has the most used first. */
export function tidyCities<T extends { city: string }>(rows: T[], known: string[]): T[] {
  const names = new Map<string, string>();
  for (const c of [...known, ...CITIES]) if (!names.has(lower(c))) names.set(lower(c), c);
  return rows.map(r => {
    const key = lower(r.city);
    if (key && !names.has(key)) names.set(key, r.city);
    return { ...r, city: names.get(key) ?? r.city };
  });
}

/** Each name once, whatever its capital letters, in the order they came */
function eachOnce(all: string[]): string[] {
  const seen = new Map<string, string>();
  for (const x of all) if (x && !seen.has(x.toLowerCase())) seen.set(x.toLowerCase(), x);
  return [...seen.values()];
}

/** What the lists on the Guests page offer: every city guests came from and every room they had, each once. */
export function guestChoices(cities: string[], rooms: string[]): GuestChoices {
  const once = (all: string[]) => eachOnce(all).sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }));
  return { cities: once(cities), rooms: once(rooms) };
}
