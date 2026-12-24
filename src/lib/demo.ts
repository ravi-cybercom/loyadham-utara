// The test version: the same routes and rules as the real server, but the data
// lives in this browser only. It runs when the site is built without VITE_API_URL.
import { can, permissionSet, ROUTES, type RouteKey, type Rule } from '../../shared/access';
import {
  arrive, bookingFilters, buildDashboard, buildReport, cancelled, checkEdit, checkEmail, checkPassword, checkRoom,
  checkRoomCanTake, checkSetting, checkStaff, checkTicket, checkUser, DEFAULT_SETTINGS, editBooking, HttpError, leave,
  needsRepair, newBooking, paging, reportRange, sortRooms, sortTickets, takesBed,
} from '../../shared/rules';
import { sampleData } from '../../shared/sample';
import type {
  AuditEntry, Booking, GuestSummary, Page, Room, RoomWithCounts, Settings, StaffMember, Ticket, User,
} from '../../shared/types';

const KEY = 'utara-test-data-v1';

interface Data {
  users: User[];
  rooms: Room[];
  bookings: Booking[];
  tickets: Ticket[];
  staff: StaffMember[];
  settings: Settings;
  audit: AuditEntry[];
  nextBookingId: number;
}

const newId = () => crypto.randomUUID();

function fresh(): Data {
  const now = new Date();
  const sample = sampleData();
  const user = (email: string, name: string, role: User['role'], permissions: User['permissions']): User =>
    ({ id: newId(), email, name, role, permissions, forceChangePw: false, createdAt: now.toISOString() });
  return {
    users: [
      user('owner@example.org', 'Test Owner', 'Owner', permissionSet('all')),
      user('editor@example.org', 'Test Editor', 'Editor', permissionSet('all')),
      user('desk@example.org', 'Test Front Desk', 'Viewer', permissionSet(['occupancy', 'bookings', 'services'])),
      user('viewer@example.org', 'Test Viewer', 'Viewer', permissionSet(['occupancy', 'reports'])),
    ],
    rooms: sample.rooms.map(r => ({ id: newId(), ...r })),
    bookings: sample.bookings.map((b, i) => ({
      id: newId(), bookingId: 10001 + i, ...b, createdBy: 'test data', updatedBy: '',
      createdAt: now.toISOString(), updatedAt: now.toISOString(),
    })),
    tickets: sample.tickets.map(t => ({ id: newId(), ...t })),
    staff: sample.staff.map(s => ({ id: newId(), ...s })),
    settings: structuredClone(DEFAULT_SETTINGS),
    audit: [],
    nextBookingId: 10001 + sample.bookings.length,
  };
}

let memory: Data | undefined;

function load(): Data {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) return JSON.parse(stored) as Data;
  } catch { /* storage is blocked: keep it in memory */ }
  if (!memory) save((memory = fresh()));
  return structuredClone(memory);
}

function save(data: Data) {
  memory = data;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* storage is full or blocked: keep it in memory */ }
}

export function resetDemo() {
  const users = load().users;
  save({ ...fresh(), users });
}

export const demoUsers = () => load().users;
export const demoToken = (userId: string) => `test:${userId}`;

interface Call { data: Data; user: User; id: string; body: Record<string, unknown>; query: Record<string, string> }
type Handler = (call: Call) => unknown;

const missing = (what: string) => new HttpError(404, `That ${what} no longer exists`);
const has = (value: string, part: string) => value.toLowerCase().includes(part.toLowerCase());

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const item = list.find(x => x.id === id);
  if (!item) throw missing(what);
  return item;
}

function log({ data, user }: Call, action: string, entity: string, entityId: string, label = '') {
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

function claimBed(data: Data, roomNo: string, force: boolean, except?: string) {
  const room = data.rooms.find(r => r.number === roomNo) ?? null;
  checkRoomCanTake(room, active(data).filter(b => b.roomNo === roomNo && b.id !== except).length, force);
}

const firstDay = (b: Booking) => b.checkIn || b.estCheckIn;

function paged<T>(rows: T[], query: Record<string, string>): Page<T> {
  const { page, pageSize, offset } = paging(query);
  return { data: rows.slice(offset, offset + pageSize), total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / pageSize)) };
}

function move(call: Call, action: string, change: (b: Booking) => Partial<Booking>) {
  const b = find(call.data.bookings, call.id, 'booking');
  Object.assign(b, change(b), { updatedBy: call.user.email, updatedAt: new Date().toISOString() });
  log(call, action, 'bookings', b.id, b.guestName);
  return b;
}

const handlers: Record<RouteKey, Handler> = {
  'GET /api/auth/me': ({ user }) => ({ user }),
  'POST /api/auth/change-password': ({ user, body }) => {
    checkPassword(body.newPassword); // checked but never stored: test users have no password
    user.forceChangePw = false;
    return { token: demoToken(user.id), user };
  },

  'GET /api/dashboard': ({ data }) => buildDashboard(counted(data), active(data)),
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
      if (seen) seen.stays++;
      else {
        people.set(key, {
          name: b.guestName, contact: b.contact, city: b.city, gender: b.gender, stays: 1,
          lastStatus: b.status, lastRoom: b.roomNo, lastDate: firstDay(b),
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
      && (!f.gender || b.gender === f.gender) && (!f.bookingType || b.bookingType === f.bookingType)
      && (!f.from || firstDay(b) >= f.from) && (!f.to || (firstDay(b) !== '' && firstDay(b) <= f.to)),
    ).sort((a, b) => firstDay(b).localeCompare(firstDay(a)) || b.bookingId - a.bookingId), query);
  },
  'POST /api/bookings': call => {
    const { data, user, body } = call;
    const fields = newBooking(body);
    claimBed(data, fields.roomNo, body.force === true);
    const now = new Date().toISOString();
    const b: Booking = { id: newId(), bookingId: data.nextBookingId++, ...fields, createdBy: user.email, updatedBy: user.email, createdAt: now, updatedAt: now };
    data.bookings.push(b);
    log(call, b.status === 'Reserved' ? 'reserve' : 'check_in', 'bookings', b.id, b.guestName);
    return b;
  },
  'POST /api/bookings/:id/check-in': call => move(call, 'check_in', b => arrive(b, call.body)),
  'POST /api/bookings/:id/check-out': call => move(call, 'check_out', leave),
  'POST /api/bookings/:id/cancel': call => move(call, 'cancel', cancelled),
  'PUT /api/bookings/:id': call => {
    const { data, body, id } = call;
    return move(call, 'update_booking', before => {
      checkEdit(body.updatedAt, before.updatedAt);
      const b = editBooking(before, body);
      if (takesBed(b.status) && (b.roomNo !== before.roomNo || !takesBed(before.status))) claimBed(data, b.roomNo, body.force === true, id);
      return b;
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

  'GET /api/users': ({ data }) => data.users,
  'POST /api/users': call => {
    const email = checkEmail(call.body.email);
    checkPassword(call.body.password);
    if (call.data.users.some(u => u.email === email)) throw new HttpError(409, 'That email address already has an account');
    const user: User = { id: newId(), email, ...checkUser(call.body), createdAt: new Date().toISOString() };
    call.data.users.push(user);
    log(call, 'create_user', 'users', user.id, user.name);
    return user;
  },
  'PUT /api/users/:id': call => {
    const target = find(call.data.users, call.id, 'user');
    if (call.body.password) checkPassword(call.body.password);
    const next = checkUser(call.body, target);
    if (target.id === call.user.id && next.role !== 'Owner') throw new HttpError(400, 'You can’t take the Owner role away from yourself');
    Object.assign(target, next);
    log(call, 'update_user', 'users', target.id, target.name);
    return target;
  },
  'DELETE /api/users/:id': call => {
    if (call.id === call.user.id) throw new HttpError(400, 'You can’t delete your own account');
    const gone = remove(call.data.users, call.id, 'user');
    log(call, 'delete_user', 'users', gone.id, gone.name);
    return { success: true };
  },

  'GET /api/settings': ({ data }) => data.settings,
  'PUT /api/settings': call => {
    const { key, value } = checkSetting(call.body);
    call.data.settings[key] = value;
    log(call, 'update_settings', 'settings', key);
    return { key, value };
  },
  'GET /api/audit-logs': ({ data }) => data.audit,
  'POST /api/errorlogs': () => ({ success: true }),
  'GET /api/errorlogs': () => [],
};

const table = (Object.keys(ROUTES) as RouteKey[]).map(key => {
  const [method, path] = key.split(' ');
  return { key, method, pattern: new RegExp(`^${path.replace(':id', '([^/]+)')}$`) };
});

export async function demoRequest(method: string, url: string, body: unknown, token: string | null): Promise<unknown> {
  await new Promise(resolve => setTimeout(resolve, 0));
  const { pathname, searchParams } = new URL(url, 'http://test');
  const data = load();
  for (const { key, method: m, pattern } of table) {
    const match = m === method ? pattern.exec(pathname) : null;
    if (!match) continue;
    const user = data.users.find(u => token === demoToken(u.id));
    if (!user) throw new HttpError(401, 'Please sign in again', 'SIGNED_OUT');
    if (user.forceChangePw && !pathname.startsWith('/api/auth/')) throw new HttpError(403, 'Please change your password first', 'CHANGE_PASSWORD');
    if (!can(user, ROUTES[key] as Rule)) throw new HttpError(403, 'You don’t have permission to do that');
    const result = handlers[key]({
      data, user, id: match[1] ?? '', body: (body ?? {}) as Record<string, unknown>, query: Object.fromEntries(searchParams),
    });
    // Copy first, so a page can't change stored data by accident
    const copy = structuredClone(result);
    if (method !== 'GET') save(data);
    return copy;
  }
  throw new HttpError(404, 'Not found');
}
