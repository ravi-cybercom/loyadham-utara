// The test version: the same routes and rules as the real server, but the data
// lives in this browser only. It runs when the site is built without VITE_API_URL.
import { can, permissionSet, ROUTES, type RouteKey, type Rule } from '../../shared/access';
import { addDays, today } from '../../shared/dates';
import {
  amountDue, arrive, bookingFilters, buildDashboard, buildReport, cancelled, checkEdit, checkEmail, checkEvent, checkPassword, checkPayment, checkPlaces, checkRoom,
  checkRoomCanTake, checkSetting, checkStaff, checkTicket, checkUser, DEFAULT_SETTINGS, editBooking, HttpError, leave,
  needsRepair, newBooking, paging, reportRange, sortEvents, sortRooms, sortTickets, takePayment, takesBed, unpaid, type Place,
} from '../../shared/rules';
import { SAMPLE_EVENT, sampleData } from '../../shared/sample';
import type {
  Account, AuditEntry, Booking, EventDetails, EventInfo, GuestSummary, Me, Page, Payment, Permissions, Role, Room, RoomWithCounts,
  Settings, StaffMember, Ticket, User,
} from '../../shared/types';

const KEY = 'utara-test-data-v4';

interface Member { role: Role; permissions: Permissions }
/** One event with everything that belongs to it. */
interface Data extends EventInfo {
  members: Record<string, Member>;
  rooms: Room[];
  bookings: Booking[];
  tickets: Ticket[];
  staff: StaffMember[];
  settings: Settings;
  audit: AuditEntry[];
}
interface Person { id: string; email: string; name: string; owner: boolean; forceChangePw: boolean; createdAt: string }
interface Store {
  people: Person[];
  events: Data[];
  /** what concerns no single event, such as a deleted one */
  audit: AuditEntry[];
  nextBookingId: number;
}

const newId = () => crypto.randomUUID();
// Fixed, so that fresh data doesn't sign the test user out
const fixedId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const emptyEvent = (id: string, info: Omit<EventInfo, 'id'>): Data =>
  ({ id, ...info, members: {}, rooms: [], bookings: [], tickets: [], staff: [], settings: structuredClone(DEFAULT_SETTINGS), audit: [] });

function fresh(): Store {
  const now = new Date().toISOString();
  const sample = sampleData();
  const people = [['owner', 'Test Owner'], ['editor', 'Test Editor'], ['desk', 'Test Front Desk'], ['viewer', 'Test Viewer']].map(([key, name], i): Person =>
    ({ id: fixedId(i + 1), email: `${key}@example.org`, name, owner: key === 'owner', forceChangePw: false, createdAt: now }));
  const [, editor, desk, viewer] = people;

  const main: Data = {
    ...emptyEvent(fixedId(101), SAMPLE_EVENT()),
    members: {
      [editor.id]: { role: 'Editor', permissions: permissionSet('all') },
      [desk.id]: { role: 'Viewer', permissions: permissionSet(['occupancy', 'bookings', 'services']) },
      [viewer.id]: { role: 'Viewer', permissions: permissionSet(['occupancy', 'reports']) },
    },
    rooms: sample.rooms.map(r => ({ id: newId(), ...r })),
    bookings: sample.bookings.map((b, i) => ({
      id: newId(), bookingId: 10001 + i, ...b, createdBy: 'test data', updatedBy: '', createdAt: now, updatedAt: now,
    })),
    tickets: sample.tickets.map(t => ({ id: newId(), ...t })),
    staff: sample.staff.map(s => ({ id: newId(), ...s })),
  };
  const next: Data = {
    ...emptyEvent(fixedId(102), { name: 'Youth shibir', place: 'Surat', startDate: addDays(today(), 40), endDate: addDays(today(), 45), notes: '' }),
    members: { [editor.id]: { role: 'Viewer', permissions: permissionSet(['occupancy', 'rooms', 'events']) } },
    rooms: ['1', '2', '3'].map(n => ({ id: newId(), number: `Hall ${n}`, dormName: 'School building', type: 'General', floor: 0, capacity: 20, active: true, description: '', price: 0 })),
  };
  return { people, events: [main, next], audit: [], nextBookingId: 10001 + sample.bookings.length };
}

let memory: Store | undefined;

function load(): Store {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) return JSON.parse(stored) as Store;
  } catch { /* storage is blocked: keep it in memory */ }
  if (!memory) save((memory = fresh()));
  return structuredClone(memory);
}

function save(data: Store) {
  memory = data;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* storage is full or blocked: keep it in memory */ }
}

export const resetDemo = () => save(fresh());

/** The people to choose from at sign-in. */
export const demoUsers = () => {
  const store = load();
  return store.people.map(p => ({ id: p.id, email: p.email, name: p.name, me: me(store, p) }));
};
export const demoToken = (userId: string) => `test:${userId}`;

const info = ({ id, name, place, startDate, endDate, notes }: Data): EventInfo => ({ id, name, place, startDate, endDate, notes });
const OWNER: Member = { role: 'Owner', permissions: permissionSet('all') };
const NOBODY: Member = { role: 'Viewer', permissions: permissionSet([]) };
const memberIn = (p: Person, event: Data): Member | undefined => (p.owner ? OWNER : event.members[p.id]);
const asUser = (p: Person, member: Member): User =>
  ({ id: p.id, email: p.email, name: p.name, forceChangePw: p.forceChangePw, createdAt: p.createdAt, ...member });

const me = (store: Store, p: Person): Me => ({
  user: asUser(p, p.owner ? OWNER : NOBODY),
  events: sortEvents(store.events.filter(e => memberIn(p, e)).map(e => ({ ...info(e), ...memberIn(p, e)! }))),
});

/** Puts someone in exactly these events. */
function setPlaces(store: Store, id: string, places: Place[]) {
  if (places.some(p => !store.events.some(e => e.id === p.id))) throw new HttpError(409, 'That event no longer exists', 'NO_EVENT');
  for (const e of store.events) {
    const place = places.find(p => p.id === e.id);
    if (place) e.members[id] = { role: place.role, permissions: place.permissions };
    else delete e.members[id];
  }
}

const account = (store: Store, p: Person): Account => ({
  id: p.id, email: p.email, name: p.name, owner: p.owner, forceChangePw: p.forceChangePw,
  events: p.owner ? [] : store.events.filter(e => e.members[p.id]).map(e => ({ id: e.id, name: e.name, ...e.members[p.id] })),
});

/** `data` is the open event. Global routes get the first one and must use `store`. */
interface Call { store: Store; data: Data; person: Person; user: User; id: string; body: Record<string, unknown>; query: Record<string, string> }
type Handler = (call: Call) => unknown;

const missing = (what: string) => new HttpError(404, `That ${what} no longer exists`);
const has = (value: string, part: string) => value.toLowerCase().includes(part.toLowerCase());

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const item = list.find(x => x.id === id);
  if (!item) throw missing(what);
  return item;
}

function log({ data, user }: Pick<Call, 'user'> & { data: { audit: AuditEntry[] } }, action: string, entity: string, entityId: string, label = '') {
  data.audit.unshift({ id: newId(), timestamp: new Date().toISOString(), userEmail: user.email, action, entity, entityId, label });
  data.audit.length = Math.min(data.audit.length, 200);
}

function remove<T extends { id: string }>(list: T[], id: string, what: string): T {
  const item = find(list, id, what);
  list.splice(list.indexOf(item), 1);
  return item;
}

const counted = (data: Data): RoomWithCounts[] => data.rooms.map(r => {
  const here = data.bookings.filter(b => b.roomNo === r.number);
  return {
    ...r,
    checkedIn: here.filter(b => b.status === 'Checked In').length,
    reserved: here.filter(b => b.status === 'Reserved').length,
    needsRepair: data.tickets.some(t => t.roomNo === r.number && needsRepair(t)),
  };
});

const active = (data: Data) => data.bookings.filter(b => takesBed(b.status));

function claimBed(data: Data, roomNo: string, force: boolean, except?: string): Room {
  const room = data.rooms.find(r => r.number === roomNo) ?? null;
  checkRoomCanTake(room, active(data).filter(b => b.roomNo === roomNo && b.id !== except).length, force);
  return room!;
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const firstDay = (b: Booking) => b.checkIn || b.estCheckIn;

function paged<T>(rows: T[], query: Record<string, string>): Page<T> {
  const { page, pageSize, offset } = paging(query);
  return { data: rows.slice(offset, offset + pageSize), total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / pageSize)) };
}

const pick = ({ price, paid, amountPaid, paidAt, paidBy }: Booking): Payment => ({ price, paid, amountPaid, paidAt, paidBy });

function move(call: Call, action: string, change: (b: Booking) => Partial<Booking>) {
  const b = find(call.data.bookings, call.id, 'booking');
  Object.assign(b, change(b), { updatedBy: call.user.email, updatedAt: new Date().toISOString() });
  log(call, action, 'bookings', b.id, b.guestName);
  return b;
}

const handlers: Record<RouteKey, Handler> = {
  'GET /api/auth/me': ({ store, person }) => me(store, person),
  'POST /api/auth/change-password': ({ store, person, body }) => {
    checkPassword(body.newPassword); // checked but never stored: test users have no password
    person.forceChangePw = false;
    return { token: demoToken(person.id), ...me(store, person) };
  },

  'GET /api/events': ({ store, person }): EventDetails[] => {
    const mine = store.events.filter(e => memberIn(person, e));
    if (!mine.some(e => memberIn(person, e)!.permissions.events) && !person.owner) throw new HttpError(403, 'You don’t have permission to do that');
    return sortEvents(mine.map(e => ({
      ...info(e), rooms: e.rooms.length, bookings: e.bookings.length,
      staying: e.bookings.filter(b => b.status === 'Checked In').length,
      people: store.people.filter(p => !p.owner && e.members[p.id]).length,
      collected: person.owner ? sum(e.bookings.map(b => b.amountPaid)) : 0,
      due: person.owner ? sum(e.bookings.map(amountDue)) : 0,
    })));
  },
  'POST /api/events': ({ store, user, body }) => {
    const event = emptyEvent(newId(), checkEvent(body));
    store.events.push(event);
    log({ data: event, user }, 'create_event', 'events', event.id, event.name);
    return info(event);
  },
  'PUT /api/events/:id': ({ store, user, id, body }) => {
    const event = find(store.events, id, 'event');
    Object.assign(event, checkEvent(body, info(event)));
    log({ data: event, user }, 'update_event', 'events', id, event.name);
    return info(event);
  },
  'DELETE /api/events/:id': ({ store, user, id, body }) => {
    const event = find(store.events, id, 'event');
    if (body.name !== event.name) throw new HttpError(400, 'Type the event’s name exactly to delete it');
    remove(store.events, id, 'event');
    log({ data: store, user }, 'delete_event', 'events', id, event.name);
    return { success: true };
  },

  'GET /api/dashboard': ({ data }) => buildDashboard(counted(data), active(data),
    sum(data.bookings.filter(b => b.paid && b.paidAt === today()).map(b => b.amountPaid))),
  'GET /api/reports': ({ data, query }) =>
    buildReport(data.bookings, new Map(data.rooms.map(r => [r.number, r.dormName])), reportRange(query)),

  'GET /api/guests': ({ data, query }) => {
    const q = bookingFilters({ name: query.q }).name;
    const people = new Map<string, GuestSummary>();
    const rows = data.bookings
      .filter(b => b.status !== 'Cancelled' && (!q || has(b.guestName, q) || has(b.contact, q) || has(b.city, q)))
      .sort((a, b) => firstDay(b).localeCompare(firstDay(a)) || b.bookingId - a.bookingId);
    for (const b of rows) {
      const key = `${b.guestName.toLowerCase()}|${b.contact}`;
      const seen = people.get(key);
      if (seen) {
        seen.stays++;
        seen.paid += b.amountPaid;
        seen.due += amountDue(b);
      } else {
        people.set(key, {
          name: b.guestName, contact: b.contact, city: b.city, gender: b.gender, stays: 1,
          lastStatus: b.status, lastRoom: b.roomNo, lastDate: firstDay(b), paid: b.amountPaid, due: amountDue(b),
        });
      }
    }
    return paged([...people.values()], query);
  },

  'GET /api/bookings/active': ({ data }) => [...active(data)].reverse(),
  'GET /api/bookings': ({ data, query }) => {
    const f = bookingFilters(query);
    return paged(data.bookings.filter(b =>
      (!f.room || has(b.roomNo, f.room)) && (!f.name || has(b.guestName, f.name)) && (!f.city || has(b.city, f.city))
      && (!f.contact || has(b.contact, f.contact)) && (!f.status || b.status === f.status)
      && (!f.payment || (f.payment === 'paid' ? b.paid : amountDue(b) > 0))
      && (!f.gender || b.gender === f.gender) && (!f.bookingType || b.bookingType === f.bookingType)
      && (!f.from || firstDay(b) >= f.from) && (!f.to || (firstDay(b) !== '' && firstDay(b) <= f.to)),
    ).sort((a, b) => firstDay(b).localeCompare(firstDay(a)) || b.bookingId - a.bookingId), query);
  },
  'POST /api/bookings': call => {
    const { data, user, body } = call;
    const fields = newBooking(body);
    const room = claimBed(data, fields.roomNo, body.force === true);
    const now = new Date().toISOString();
    const b: Booking = { id: newId(), bookingId: call.store.nextBookingId++, ...fields, ...checkPayment(unpaid(room.price), body, user.email), createdBy: user.email, updatedBy: user.email, createdAt: now, updatedAt: now };
    data.bookings.push(b);
    log(call, b.status === 'Reserved' ? 'reserve' : 'check_in', 'bookings', b.id, b.guestName);
    return b;
  },
  'POST /api/bookings/:id/check-in': call => move(call, 'check_in', b => arrive(b, call.body, call.user.email)),
  'POST /api/bookings/:id/check-out': call => move(call, 'check_out', b => leave(b, call.body, call.user.email)),
  'POST /api/bookings/:id/cancel': call => move(call, 'cancel', b => cancelled(b, call.body)),
  'POST /api/bookings/:id/payment': call => move(call, 'take_payment', b => takePayment(b, call.body, call.user.email)),
  'PUT /api/bookings/:id': call => {
    const { data, body, id } = call;
    return move(call, 'update_booking', before => {
      checkEdit(body.updatedAt, before.updatedAt);
      const b = editBooking(before, body);
      const movesIn = takesBed(b.status) && (b.roomNo !== before.roomNo || !takesBed(before.status));
      const room = movesIn ? claimBed(data, b.roomNo, body.force === true, id) : null;
      return { ...b, ...checkPayment(room && !before.paid ? unpaid(room.price) : pick(before), body, call.user.email) };
    });
  },
  'DELETE /api/bookings/:id': call => {
    const b = remove(call.data.bookings, call.id, 'booking');
    log(call, 'delete_booking', 'bookings', b.id, b.guestName);
    return { success: true };
  },

  'GET /api/rooms': ({ data }) => sortRooms(counted(data)),
  'POST /api/rooms': call => {
    const room = { id: newId(), ...checkRoom(call.body) };
    if (call.data.rooms.some(r => r.number === room.number)) throw new HttpError(409, 'A room with that number already exists');
    call.data.rooms.push(room);
    log(call, 'create_room', 'rooms', room.id, room.number);
    return room;
  },
  'PUT /api/rooms/:id': call => {
    const room = find(call.data.rooms, call.id, 'room');
    Object.assign(room, checkRoom(call.body, room));
    for (const b of active(call.data)) if (b.roomNo === room.number && !b.paid) b.price = room.price;
    log(call, 'update_room', 'rooms', room.id, room.number);
    return room;
  },
  'DELETE /api/rooms/:id': call => {
    const room = find(call.data.rooms, call.id, 'room');
    if (active(call.data).some(b => b.roomNo === room.number)) throw new HttpError(409, 'This room still has guests or reservations');
    remove(call.data.rooms, call.id, 'room');
    log(call, 'delete_room', 'rooms', room.id, room.number);
    return { success: true };
  },

  'GET /api/maintenance': ({ data }) => sortTickets(data.tickets),
  'POST /api/maintenance': call => {
    const ticket = { id: newId(), ...checkTicket(call.body, call.user.email) };
    call.data.tickets.push(ticket);
    log(call, 'create_ticket', 'maintenance', ticket.id, ticket.roomNo);
    return ticket;
  },
  'PUT /api/maintenance/:id': call => {
    const ticket = find(call.data.tickets, call.id, 'ticket');
    Object.assign(ticket, checkTicket(call.body, call.user.email, ticket));
    log(call, 'update_ticket', 'maintenance', ticket.id, ticket.roomNo);
    return ticket;
  },
  'DELETE /api/maintenance/:id': call => {
    const ticket = remove(call.data.tickets, call.id, 'ticket');
    log(call, 'delete_ticket', 'maintenance', ticket.id, ticket.roomNo);
    return { success: true };
  },

  'GET /api/staff': ({ data }) => [...data.staff].sort((a, b) => a.name.localeCompare(b.name)),
  'POST /api/staff': call => {
    const member = { id: newId(), ...checkStaff(call.body) };
    call.data.staff.push(member);
    log(call, 'create_staff', 'staff', member.id, member.name);
    return member;
  },
  'PUT /api/staff/:id': call => {
    const member = find(call.data.staff, call.id, 'staff member');
    Object.assign(member, checkStaff(call.body, member));
    log(call, 'update_staff', 'staff', member.id, member.name);
    return member;
  },
  'DELETE /api/staff/:id': call => {
    const member = remove(call.data.staff, call.id, 'staff member');
    log(call, 'delete_staff', 'staff', member.id, member.name);
    return { success: true };
  },

  'GET /api/users': ({ store }) => [...store.people]
    .sort((a, b) => Number(b.owner) - Number(a.owner) || a.name.localeCompare(b.name)).map(p => account(store, p)),
  'POST /api/users': call => {
    const { store, data, body } = call;
    const email = checkEmail(body.email);
    const u = checkUser(body);
    const places = checkPlaces(body.events) ?? [{ id: data.id, role: u.role as Place['role'], permissions: u.permissions }];
    checkPassword(body.password);
    if (store.people.some(p => p.email === email)) throw new HttpError(409, 'That email address already has an account');
    const person: Person = { id: newId(), email, name: u.name, owner: u.role === 'Owner', forceChangePw: u.forceChangePw, createdAt: new Date().toISOString() };
    store.people.push(person);
    if (!person.owner) setPlaces(store, person.id, places);
    log(call, 'create_user', 'users', person.id, person.name);
    return account(store, person);
  },
  'PUT /api/users/:id': call => {
    const { store, data, body, id } = call;
    const target = find(store.people, id, 'user');
    if (body.password) checkPassword(body.password);
    const places = checkPlaces(body.events);
    const place = memberIn(target, data);
    const u = checkUser(body, { name: target.name, forceChangePw: target.forceChangePw, ...(place ?? NOBODY) });
    if (id === call.person.id && u.role !== 'Owner') throw new HttpError(400, 'You can’t take the Owner role away from yourself');
    Object.assign(target, { name: u.name, owner: u.role === 'Owner', forceChangePw: u.forceChangePw });
    if (!target.owner && places) setPlaces(store, id, places);
    else if (!target.owner) data.members[id] = { role: u.role, permissions: u.permissions };
    log(call, places || place ? 'update_user' : 'add_user', 'users', id, target.name);
    return account(store, target);
  },
  'DELETE /api/users/:id': call => {
    const target = find(call.store.people, call.id, 'user');
    if (target.owner) throw new HttpError(400, 'Owners have every event. Change their role first.');
    if (!call.data.members[call.id]) throw new HttpError(404, 'That user isn’t in this event');
    delete call.data.members[call.id];
    log(call, 'remove_user', 'users', call.id, target.name);
    return { success: true };
  },
  'DELETE /api/accounts/:id': ({ store, user, id }) => {
    if (id === user.id) throw new HttpError(400, 'You can’t delete your own account');
    const gone = remove(store.people, id, 'user');
    for (const e of store.events) delete e.members[id];
    log({ data: store, user }, 'delete_user', 'users', id, gone.name);
    return { success: true };
  },

  'GET /api/settings': ({ data }) => data.settings,
  'PUT /api/settings': call => {
    const { key, value } = checkSetting(call.body);
    call.data.settings[key] = value;
    log(call, 'update_settings', 'settings', key);
    return { key, value };
  },
  'GET /api/audit-logs': ({ store, data }) => [...data.audit, ...store.audit].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 200),
  'POST /api/errorlogs': () => ({ success: true }),
  'GET /api/errorlogs': () => [],
};

const table = (Object.keys(ROUTES) as RouteKey[]).map(key => {
  const [method, path] = key.split(' ');
  return { key, method, pattern: new RegExp(`^${path.replace(':id', '([^/]+)')}$`) };
});

export async function demoRequest(method: string, url: string, body: unknown, token: string | null, eventId: string | null): Promise<unknown> {
  await new Promise(resolve => setTimeout(resolve, 0));
  const { pathname, searchParams } = new URL(url, 'http://test');
  const store = load();
  for (const { key, method: m, pattern } of table) {
    const match = m === method ? pattern.exec(pathname) : null;
    if (!match) continue;
    const person = store.people.find(p => token === demoToken(p.id));
    if (!person) throw new HttpError(401, 'Please sign in again', 'SIGNED_OUT');
    if (person.forceChangePw && !pathname.startsWith('/api/auth/')) throw new HttpError(403, 'Please change your password first', 'CHANGE_PASSWORD');

    const rule: Rule = ROUTES[key];
    const event = store.events.find(e => e.id === eventId);
    const member = rule.global ? (person.owner ? OWNER : NOBODY) : event && memberIn(person, event);
    if (!member) throw new HttpError(403, 'You don’t have access to that event', 'NO_EVENT');
    const user = asUser(person, member);
    if (!can(user, rule)) throw new HttpError(403, 'You don’t have permission to do that');
    const result = handlers[key]({
      store, data: event ?? store.events[0], person, user, id: match[1] ?? '',
      body: (body ?? {}) as Record<string, unknown>, query: Object.fromEntries(searchParams),
    });
    // Copy first, so a page can't change stored data by accident
    const copy = structuredClone(result);
    if (method !== 'GET') save(store);
    return copy;
  }
  throw new HttpError(404, 'Not found');
}
