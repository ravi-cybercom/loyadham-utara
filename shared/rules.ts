// The rules of the house: what a valid booking, room or ticket is, and how
// occupancy and reports are counted. Shared by the server and the test version.
import { addDays, daysBetween, isDate, today } from './dates.js';
import { PERMISSIONS, ROLES, permissionSet } from './access.js';
import type {
  Booking, BookingStatus, Dashboard, EventInfo, GenderCount, Money, OccupancyStatus, Payment, Permissions, Report, Role,
  Room, RoomWithCounts, RoomWithGuests, StaffMember, Ticket,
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

export const DEFAULT_SETTINGS = {
  roomTypes: ['General', 'VIP', 'NRI', 'Guest', 'Volunteer'],
  maintCategories: ['Electrical', 'Plumbing', 'Furniture', 'Cleaning', 'Other'],
};

export const GENDERS = ['Male', 'Female', 'Other'] as const;
export const AGES = ['Adult', 'Child'] as const;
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
export const cleanContact = (value: unknown) => text(value, 40).replace(/[^\d+\-\s]/g, '').trim().slice(0, 20);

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
export type BookingFields = Omit<Booking, 'id' | 'bookingId' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt' | keyof Payment>;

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

export function newBooking(body: Body, now = today()): BookingFields {
  const bookingType = oneOf(body.bookingType, ['Walk-In', 'Reservation'] as const, 'Booking type', 'Walk-In');
  return checkBooking({
    ...body,
    bookingType,
    status: bookingType === 'Reservation' ? 'Reserved' : 'Checked In',
  }, now);
}

/** An edit: what the form sent, on top of what is stored. */
export function editBooking(existing: Booking, body: Body, now = today()): BookingFields {
  return checkBooking({ ...existing, ...body, bookingType: body.bookingType ?? existing.bookingType }, now);
}

function checkBooking(b: Body, now: string): BookingFields {
  const guestName = cleanName(b.guestName);
  const roomNo = text(b.roomNo, 20);
  if (!guestName) throw bad('Please enter the guest’s name');
  if (!roomNo) throw bad('Please choose a room');
  return settleDates({
    roomNo,
    guestName,
    gender: oneOf(b.gender, GENDERS, 'Gender', 'Male'),
    ageCategory: oneOf(b.ageCategory, AGES, 'Age group', 'Adult'),
    contact: cleanContact(b.contact),
    city: text(b.city, 50),
    checkIn: date(b.checkIn, 'The check-in date'),
    checkOut: date(b.checkOut, 'The check-out date'),
    estCheckIn: date(b.estCheckIn, 'The arrival date'),
    estCheckOut: date(b.estCheckOut, 'The departure date'),
    daysStay: 0,
    status: oneOf(b.status, BOOKING_STATUSES, 'Status', 'Checked In'),
    bookingType: oneOf(b.bookingType, ['Walk-In', 'Reservation'] as const, 'Booking type', 'Walk-In'),
    pillow: count(b.pillow, 'Pillows'),
    blanket: count(b.blanket, 'Blankets'),
    mattress: count(b.mattress, 'Mattresses'),
    notes: longText(b.notes, 500),
  }, now);
}

export const extras = (body: Body) => ({
  pillow: count(body.pillow, 'Pillows'),
  blanket: count(body.blanket, 'Blankets'),
  mattress: count(body.mattress, 'Mattresses'),
});

// ── Payments ──────────────────────────────────────────────────────────────────
export const unpaid = (price: number): Payment => ({ price, paid: false, amountPaid: 0, paidAt: '', paidBy: '' });

const received = (price: number, amount: unknown, by: string): Payment =>
  ({ price, paid: true, amountPaid: rupeesIn(amount ?? price, 'The amount received'), paidAt: today(), paidBy: by });

/** The payment on a new booking, or on an edited one. The price always comes from the room, never from the form. */
export function checkPayment(before: Payment, body: Body, by: string): Payment {
  if (body.paid === undefined || (before.price === 0 && !before.paid)) return before;
  if (body.paid !== true) return unpaid(before.price);
  const now = received(before.price, body.amountPaid, by);
  return before.paid && before.amountPaid === now.amountPaid ? before : now;
}

/** Money taken for a booking that wasn't paid. Two desks can't both take it. */
export function takePayment(b: Booking, body: Body, by: string): Partial<Booking> {
  if (b.paid) throw new HttpError(409, `${b.guestName} has already paid ${rupees(b.amountPaid)}`);
  if (!amountDue(b)) throw new HttpError(409, `${b.guestName} has nothing to pay`);
  return received(b.price, body.amountPaid, by);
}
const paidToo = (b: Booking, body: Body, by: string) => (body.paid === true && (b.paid || amountDue(b)) ? takePayment(b, body, by) : {});

type Paying = Pick<Booking, 'price' | 'paid' | 'amountPaid' | 'status'>;
/** What a guest still has to pay */
export const amountDue = (b: Paying) => (b.paid || b.status === 'Cancelled' ? 0 : b.price);
export const discountOf = (b: Pick<Booking, 'price' | 'paid' | 'amountPaid'>) => (b.paid ? Math.max(0, b.price - b.amountPaid) : 0);

// Moving a booking along: arrive, leave, cancel
export function arrive(b: Booking, body: Body, by: string): Partial<Booking> {
  if (b.status !== 'Reserved') throw new HttpError(409, `${b.guestName} is already ${b.status.toLowerCase()}`);
  const now = today();
  return { status: 'Checked In', checkIn: now, estCheckOut: b.estCheckOut && b.estCheckOut < now ? '' : b.estCheckOut, ...extras(body), ...paidToo(b, body, by) };
}

export function leave(b: Booking, body: Body, by: string): Partial<Booking> {
  if (b.status !== 'Checked In') throw new HttpError(409, `${b.guestName} is already ${b.status.toLowerCase()}`);
  const now = today();
  // A check-in dated tomorrow by mistake must not give a stay below zero
  const from = b.checkIn && b.checkIn < now ? b.checkIn : now;
  return { status: 'Checked Out', checkIn: from, checkOut: now, daysStay: daysBetween(from, now), ...paidToo(b, body, by) };
}

/** `refunded` says that the guest got their money back, so it no longer counts as received. */
export function cancelled(b: Booking, body: Body): Partial<Booking> {
  if (b.status !== 'Reserved') throw new HttpError(409, `Only a reservation can be cancelled, and ${b.guestName} is ${b.status.toLowerCase()}`);
  return { status: 'Cancelled', ...(body.refunded === true ? unpaid(b.price) : {}) };
}

export const takesBed = (status: BookingStatus) => status === 'Checked In' || status === 'Reserved';

export function checkRoomCanTake(room: Pick<Room, 'number' | 'capacity' | 'active'> | null, taken: number, force: boolean) {
  if (!room) throw bad('That room doesn’t exist');
  if (!room.active) throw new HttpError(409, `Room ${room.number} is closed`);
  if (taken >= room.capacity && !force) {
    throw new HttpError(409, `Room ${room.number} is full (${taken} of ${room.capacity} beds taken)`, 'ROOM_FULL');
  }
}

export function checkEdit(sent: unknown, stored: string) {
  if (typeof sent === 'string' && sent && sent !== stored) {
    throw new HttpError(409, 'Someone else changed this booking while you had it open. Close it and open it again.', 'CHANGED');
  }
}

/** When the guest is expected to leave. */
export const dueOut = (b: Pick<Booking, 'estCheckOut' | 'checkOut'>) => b.estCheckOut || b.checkOut;

export function dueState(b: Booking, now = today()): 'overdue' | 'today' | null {
  const due = b.status === 'Checked In' ? dueOut(b) : b.status === 'Reserved' ? b.estCheckIn : '';
  if (!due || due > now) return null;
  return due < now ? 'overdue' : 'today';
}

// ── Rooms ─────────────────────────────────────────────────────────────────────
export function checkRoom(body: Body, existing?: Room): Omit<Room, 'id'> {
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
    type: text(b.type, 30) || 'General',
    floor,
    capacity,
    active: b.active !== false,
    description: longText(b.description, 500),
    price: rupeesIn(b.price, 'The price'),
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

export function buildDashboard(rooms: RoomWithCounts[], active: Booking[], collected: number, now = today()): Dashboard {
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
  return { today: now, rooms: withGuests, collected };
}

// ── Services ──────────────────────────────────────────────────────────────────
export function checkTicket(body: Body, userEmail: string, existing?: Ticket, now = today()): Omit<Ticket, 'id'> {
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
    category: text(b.category, 50) || 'Other',
    description,
    priority: oneOf(b.priority, PRIORITIES, 'Priority', 'Medium'),
    reportedBy: text(b.reportedBy, 100) || userEmail,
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
    phone: cleanContact(b.phone),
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

export function checkSetting(body: Body): { key: keyof typeof DEFAULT_SETTINGS; value: string[] } {
  const { key, value } = body;
  if (key !== 'roomTypes' && key !== 'maintCategories') throw bad('Unknown setting');
  if (!Array.isArray(value)) throw bad('That setting must be a list');
  const list = [...new Set(value.map(v => text(v, 30)).filter(Boolean))].slice(0, 50);
  if (!list.length) throw bad('Keep at least one entry in the list');
  return { key, value: list };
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
  for (let d = from; d <= to; d = addDays(d, 1)) days.set(d, { date: d, checkIns: 0, checkOuts: 0, collected: 0 });

  const none = (): Money => ({ payments: 0, collected: 0, discount: 0, unpaid: 0, due: 0 });
  const all = none();
  const buildings = new Map<string, Money>();

  const totals = { checkIns: 0, checkOuts: 0, pending: 0 };
  for (const b of rows) {
    const payDay = b.paid ? days.get(b.paidAt) : undefined;
    const due = amountDue(b);
    if (payDay || due) {
      const building = roomDorms.get(b.roomNo) || 'Other rooms';
      if (!buildings.has(building)) buildings.set(building, none());
      for (const m of [all, buildings.get(building)!]) {
        if (payDay) {
          m.payments++;
          m.collected += b.amountPaid;
          m.discount += discountOf(b);
        } else {
          m.unpaid++;
          m.due += due;
        }
      }
      if (payDay) payDay.collected += b.amountPaid;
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
    money: { ...all, buildings: [...buildings].map(([name, m]) => ({ name, ...m })).sort((a, b) => a.name.localeCompare(b.name)) },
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
    room: q('room'), name: q('name'), city: q('city'), contact: q('contact'),
    status: q('status'), gender: q('gender'), bookingType: q('bookingType'),
    from: date(query.from, 'The start date'), to: date(query.to, 'The end date'),
    payment: oneOf(query.payment, ['paid', 'due', ''], 'Payment', ''),
  };
}
