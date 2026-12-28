import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { can, ROUTES, type RouteKey, type Rule } from '../shared/access.js';
import {
  checkNotOver, checkRoom, checkStaff, checkTicket, HttpError, nothingSaved, planRooms, sortRooms, sortTickets,
} from '../shared/rules.js';
import { today } from '../shared/dates.js';
import type { ImportResult, Room, User } from '../shared/types.js';
import { audit, getPool, prepareDatabase, toRoom, toStaff, toTicket, tx, type Db } from './db.js';
import { changePassword, login, userFromHeader } from './auth.js';
import { backup } from './backup.js';
import * as bookings from './bookings.js';
import * as events from './events.js';
import * as requests from './requests.js';
import * as settings from './settings.js';

type Body = Record<string, unknown>;
interface Input { id: string; eventId?: string; body: Body; query: Record<string, string>; authorization?: string; address: string }
interface Call extends Input { user: User; event: string }
interface Route { method: string; pattern: RegExp; status: number; work: (input: Input) => Promise<unknown> }

const MAX_BODY = 100_000;
const MAX_FILE = 1_500_000; // the rows of an Excel file
const routes: Route[] = [];

function open(method: string, path: string, work: Route['work'], status = 200) {
  routes.push({ method, pattern: new RegExp(`^${path.replace(':id', '([^/]+)')}/?$`), status, work });
}

/** Every route here takes its access rule from shared/access.ts. */
function route(key: RouteKey, work: (call: Call) => Promise<unknown>, status = 200) {
  const rule: Rule = ROUTES[key];
  const [method, path] = key.split(' ');
  open(method, path, async input => {
    const user = await userFromHeader(input.authorization);
    if (user.forceChangePw && !path.startsWith('/api/auth/')) {
      throw new HttpError(403, 'Please change your password first', 'CHANGE_PASSWORD');
    }
    const place = rule.global ? null : await events.inEvent(user, input.eventId);
    const allowedAs = place?.user ?? user;
    if (!can(allowedAs, rule)) throw new HttpError(403, 'You don’t have permission to do that');
    if (place && method !== 'GET' && !rule.past) checkNotOver(place);
    return work({ ...input, user: allowedAs, event: input.eventId ?? '' });
  }, status);
}

const missing = (what: string) => new HttpError(404, `That ${what} no longer exists`);

// ── Open to everyone ──────────────────────────────────────────────────────────
open('GET', '/api/health', async () => {
  await getPool().query('SELECT 1');
  return { status: 'ok' };
});
open('POST', '/api/auth/login', ({ body }) => login(body));
open('GET', '/api/public/:id', ({ id }) => requests.page(id));
open('POST', '/api/public/:id', ({ id, body, address }) => requests.send(id, body, address), 201);

// ── Signed in ─────────────────────────────────────────────────────────────────
route('GET /api/auth/me', ({ user }) => events.me(user));
route('POST /api/auth/change-password', ({ user, body }) => changePassword(user, body));

route('GET /api/events', ({ user }) => events.list(user));
route('POST /api/events', ({ user, body }) => events.create(user, body), 201);
route('PUT /api/events/:id', ({ user, id, body }) => events.update(user, id, body));
route('POST /api/events/:id/copy', ({ user, id, body }) => events.copy(user, id, body));
route('GET /api/events/:id/backup', ({ user, id }) => backup(user, id));
route('DELETE /api/events/:id', ({ user, id, body }) => events.remove(user, id, body));

route('GET /api/dashboard', ({ event }) => bookings.dashboard(event));
route('GET /api/reports', ({ event, query }) => bookings.report(event, query));

route('GET /api/bookings/active', ({ event }) => bookings.active(event));
route('GET /api/bookings/:id/pass', ({ event, id }) => bookings.pass(event, id));
route('GET /api/bookings/choices', ({ event }) => bookings.choices(event));
route('GET /api/bookings', ({ event, query }) => bookings.search(event, query));
route('POST /api/bookings', ({ user, event, body }) => bookings.create(user, event, body), 201);
route('POST /api/bookings/import', ({ user, event, body }) => bookings.importGuests(user, event, body));
route('POST /api/bookings/mass', ({ user, event, body }) => bookings.mass(user, event, body));
route('POST /api/bookings/:id/check-in', ({ user, event, id, body }) => bookings.checkIn(user, event, id, body));
route('POST /api/bookings/:id/check-out', ({ user, event, id, body }) => bookings.checkOut(user, event, id, body));
route('POST /api/bookings/:id/cancel', ({ user, event, id, body }) => bookings.cancel(user, event, id, body));
route('POST /api/bookings/:id/payment', ({ user, event, id, body }) => bookings.pay(user, event, id, body));
route('POST /api/bookings/:id/bedding-back', ({ user, event, id }) => bookings.beddingBack(user, event, id, {}));
route('GET /api/bedding', ({ event }) => bookings.bedding(event));
route('POST /api/bedding', ({ user, event, body }) => bookings.addLot(user, event, body));
route('PUT /api/bedding/:id', ({ user, event, id, body }) => bookings.changeLot(user, event, id, body));
route('DELETE /api/bedding/:id', ({ user, event, id }) => bookings.removeLot(user, event, id));
route('PUT /api/bookings/:id', ({ user, event, id, body }) => bookings.update(user, event, id, body));
route('DELETE /api/bookings/:id', ({ user, event, id }) => bookings.remove(user, event, id));

// ── Requests from the public page ─────────────────────────────────────────────
route('GET /api/requests', ({ event }) => requests.list(event));
route('PUT /api/requests/link', ({ user, event, body }) => requests.setLink(user, event, body));
route('POST /api/requests/:id/approve', ({ user, event, id, body }) => requests.approve(user, event, id, body));
route('POST /api/requests/:id/refuse', ({ user, event, id }) => requests.refuse(user, event, id));

// ── Rooms ─────────────────────────────────────────────────────────────────────
route('GET /api/rooms', async ({ event }) => sortRooms(await bookings.roomList(event)));

type RoomFields = ReturnType<typeof checkRoom>;
async function addRoom(db: Db, user: User, event: string, r: RoomFields) {
  const { rows } = await db.query(
    `INSERT INTO rooms (number, dorm_name, type, floor, capacity, status, description, event_id, price, for_gender) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [r.number, r.dormName, r.type, r.floor, r.capacity, r.active ? 'Available' : 'Maintenance', r.description, event, r.price, r.forGender]);
  const room = toRoom(rows[0]);
  await audit(db, event, user.email, 'create_room', 'rooms', room.id, null, room);
  return room;
}
async function changeRoom(db: Db, user: User, event: string, before: Room, r: RoomFields) {
  if (r.forGender !== before.forGender) await bookings.checkRule(db, event, { ...before, ...r });
  const { rows } = await db.query(
    `UPDATE rooms SET dorm_name=$1, type=$2, floor=$3, capacity=$4, status=$5, description=$6, price=$8, for_gender=$9, updated_at=NOW() WHERE id=$7 RETURNING *`,
    [r.dormName, r.type, r.floor, r.capacity, r.active ? 'Available' : 'Maintenance', r.description, before.id, r.price, r.forGender]);
  const after = toRoom(rows[0]);
  if (after.price !== before.price) await bookings.repriceRoom(db, event, after);
  await audit(db, event, user.email, 'update_room', 'rooms', before.id, before, after);
  return after;
}

route('POST /api/rooms', ({ user, event, body }) => tx(async db => addRoom(db, user, event, checkRoom(body, (await settings.heldSettings(db, event)).roomTypes))), 201);

route('POST /api/rooms/import', ({ user, event, body }): Promise<ImportResult> => tx(async db => {
  const { roomTypes } = await settings.heldSettings(db, event);
  const { rows } = await db.query('SELECT * FROM rooms WHERE event_id = $1 ORDER BY id FOR UPDATE', [event]);
  const before = new Map(rows.map(r => [r.id as string, toRoom(r)]));
  const plan = planRooms(body.rows, [...before.values()], body.update === true, await bookings.sleepers(db, event), roomTypes);
  if (plan.errors.length) return nothingSaved(plan.errors);
  for (const r of plan.add) await addRoom(db, user, event, r);
  for (const r of plan.change) await changeRoom(db, user, event, before.get(r.id)!, r);
  return { saved: plan.add.length, updated: plan.change.length, skipped: plan.skipped, errors: [] };
}));

route('PUT /api/rooms/:id', ({ user, event, id, body }) => tx(async db => {
  const { roomTypes } = await settings.heldSettings(db, event);
  const { rows: found } = await db.query('SELECT * FROM rooms WHERE id = $1 AND event_id = $2 FOR UPDATE', [id, event]);
  if (!found.length) throw missing('room');
  const before = toRoom(found[0]);
  return changeRoom(db, user, event, before, checkRoom(body, roomTypes, before));
}));

route('DELETE /api/rooms/:id', ({ user, event, id }) => tx(async db => {
  const { rows: found } = await db.query('SELECT * FROM rooms WHERE id = $1 AND event_id = $2 FOR UPDATE', [id, event]);
  if (!found.length) throw missing('room');
  const { rows } = await db.query(
    `SELECT 1 FROM bookings WHERE event_id = $2 AND room_no = $1 AND deleted_at IS NULL AND status IN ('Checked In','Reserved') LIMIT 1`, [found[0].number, event]);
  if (rows.length) throw new HttpError(409, 'This room still has guests or reservations');
  await db.query('DELETE FROM rooms WHERE id = $1', [id]);
  await audit(db, event, user.email, 'delete_room', 'rooms', id, toRoom(found[0]), null);
  return { success: true };
}));

// ── Services ──────────────────────────────────────────────────────────────────
route('GET /api/maintenance', async ({ event }) => {
  const { rows } = await getPool().query('SELECT * FROM maintenance_tickets WHERE event_id = $1', [event]);
  return sortTickets(rows.map(toTicket));
});

route('POST /api/maintenance', ({ user, event, body }) => tx(async db => {
  const t = checkTicket(body, user.name || user.email, (await settings.heldSettings(db, event)).maintCategories);
  const { rows } = await db.query(
    `INSERT INTO maintenance_tickets (date_reported, room_no, category, description, priority, reported_by, assigned_to, status, start_date, end_date, comments, event_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [t.dateReported, t.roomNo, t.category, t.description, t.priority, t.reportedBy, t.assignedTo, t.status, t.startDate || null, t.endDate || null, t.comments, event]);
  const ticket = toTicket(rows[0]);
  await audit(db, event, user.email, 'create_ticket', 'maintenance', ticket.id, null, ticket);
  return ticket;
}), 201);

route('PUT /api/maintenance/:id', ({ user, event, id, body }) => tx(async db => {
  const { maintCategories } = await settings.heldSettings(db, event);
  const { rows: found } = await db.query('SELECT * FROM maintenance_tickets WHERE id = $1 AND event_id = $2 FOR UPDATE', [id, event]);
  if (!found.length) throw missing('ticket');
  const before = toTicket(found[0]);
  const t = checkTicket(body, user.name || user.email, maintCategories, before);
  const { rows } = await db.query(
    `UPDATE maintenance_tickets SET date_reported=$1, room_no=$2, category=$3, description=$4, priority=$5, reported_by=$6,
       assigned_to=$7, status=$8, start_date=$9, end_date=$10, comments=$11, updated_at=NOW() WHERE id=$12 RETURNING *`,
    [t.dateReported, t.roomNo, t.category, t.description, t.priority, t.reportedBy, t.assignedTo, t.status, t.startDate || null, t.endDate || null, t.comments, id]);
  const after = toTicket(rows[0]);
  await audit(db, event, user.email, 'update_ticket', 'maintenance', id, before, after);
  return after;
}));

route('DELETE /api/maintenance/:id', async ({ user, event, id }) => {
  const { rows } = await getPool().query('DELETE FROM maintenance_tickets WHERE id = $1 AND event_id = $2 RETURNING *', [id, event]);
  if (!rows.length) throw missing('ticket');
  await audit(getPool(), event, user.email, 'delete_ticket', 'maintenance', id, toTicket(rows[0]), null);
  return { success: true };
});

// ── Staff ─────────────────────────────────────────────────────────────────────
route('GET /api/staff', async ({ event }) => {
  const { rows } = await getPool().query('SELECT * FROM staff WHERE event_id = $1 ORDER BY LOWER(name)', [event]);
  return rows.map(toStaff);
});

route('POST /api/staff', async ({ user, event, body }) => {
  const s = checkStaff(body);
  const { rows } = await getPool().query(
    'INSERT INTO staff (name, role, department, email, phone, shift, status, join_date, event_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
    [s.name, s.role, s.department, s.email, s.phone, s.shift, s.status, s.joinDate, event]);
  const member = toStaff(rows[0]);
  await audit(getPool(), event, user.email, 'create_staff', 'staff', member.id, null, member);
  return member;
}, 201);

route('PUT /api/staff/:id', ({ user, event, id, body }) => tx(async db => {
  const { rows: found } = await db.query('SELECT * FROM staff WHERE id = $1 AND event_id = $2 FOR UPDATE', [id, event]);
  if (!found.length) throw missing('staff member');
  const before = toStaff(found[0]);
  const s = checkStaff(body, before);
  const { rows } = await db.query(
    'UPDATE staff SET name=$1, role=$2, department=$3, email=$4, phone=$5, shift=$6, status=$7, join_date=$8, updated_at=NOW() WHERE id=$9 RETURNING *',
    [s.name, s.role, s.department, s.email, s.phone, s.shift, s.status, s.joinDate, id]);
  const after = toStaff(rows[0]);
  await audit(db, event, user.email, 'update_staff', 'staff', id, before, after);
  return after;
}));

route('DELETE /api/staff/:id', async ({ user, event, id }) => {
  const { rows } = await getPool().query('DELETE FROM staff WHERE id = $1 AND event_id = $2 RETURNING *', [id, event]);
  if (!rows.length) throw missing('staff member');
  await audit(getPool(), event, user.email, 'delete_staff', 'staff', id, toStaff(rows[0]), null);
  return { success: true };
});

// ── Users ─────────────────────────────────────────────────────────────────────
route('GET /api/users', () => events.accounts());
route('POST /api/users', ({ user, event, body }) => events.addUser(user, event, body), 201);
route('PUT /api/users/:id', ({ user, event, id, body }) => events.setUser(user, event, id, body));
route('DELETE /api/users/:id', ({ user, event, id }) => events.removeUser(user, event, id));
route('DELETE /api/accounts/:id', ({ user, id }) => events.deleteAccount(user, id));

// ── Settings and logs ─────────────────────────────────────────────────────────
route('GET /api/settings', ({ event }) => settings.settings(event));
route('GET /api/settings/uses', ({ event }) => settings.uses(event));
route('PUT /api/settings', ({ user, event, body }) => settings.save(user, event, body));

// Every change writes a line in the log; only guests' requests from the public page don't
route('GET /api/changes', async ({ event }) => {
  const { rows: [n] } = await getPool().query(
    'SELECT (SELECT COUNT(*) FROM audit_logs WHERE event_id = $1) AS log, (SELECT COUNT(*) FROM requests WHERE event_id = $1) AS requests', [event]);
  return { version: `${n.log} ${n.requests} ${today()}` };
});

route('GET /api/names', ({ event }) => events.names(event));

route('GET /api/audit-logs', async ({ event }) => {
  const { rows } = await getPool().query(`
    SELECT id, timestamp, user_email, action, entity, entity_id,
      COALESCE(
        COALESCE(after_json, before_json)->>'guestName', COALESCE(after_json, before_json)->>'number',
        COALESCE(after_json, before_json)->>'name', COALESCE(after_json, before_json)->>'roomNo', '') AS label
    FROM audit_logs WHERE event_id = $1 OR event_id IS NULL ORDER BY timestamp DESC LIMIT 200`, [event]);
  return rows.map(r => ({
    id: r.id, timestamp: r.timestamp.toISOString(), userEmail: r.user_email,
    action: r.action, entity: r.entity, entityId: r.entity_id, label: r.label,
  }));
});

route('POST /api/errorlogs', async ({ user, body }) => {
  const cut = (v: unknown, max: number) => (typeof v === 'string' ? v : '').slice(0, max);
  await getPool().query('INSERT INTO error_logs (user_email, message, stack, browser) VALUES ($1,$2,$3,$4)',
    [user.email, cut(body.message, 500), cut(body.stack, 4000), cut(body.browser, 300)]);
  return { success: true };
});

route('GET /api/errorlogs', async () => {
  const { rows } = await getPool().query('SELECT * FROM error_logs ORDER BY timestamp DESC LIMIT 200');
  return rows;
});

// ── Requests ──────────────────────────────────────────────────────────────────
async function readBody(request: Request, max: number): Promise<Body> {
  if (Number(request.headers.get('content-length')) > max) throw new HttpError(413, 'That is too much to send at once');
  const text = await request.text();
  if (!text) return {};
  if (text.length > max) throw new HttpError(413, 'That is too much to send at once');
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Body;
  } catch { /* answered below */ }
  throw new HttpError(400, 'The server couldn’t read that request');
}

async function answer(request: Request): Promise<{ status: number; data: unknown }> {
  try {
    const url = new URL(request.url);
    for (const r of routes) {
      const match = r.method === request.method && r.pattern.exec(url.pathname);
      if (!match) continue;
      const body = request.method === 'GET' ? {} : await readBody(request, url.pathname.endsWith('/import') ? MAX_FILE : MAX_BODY);
      await prepareDatabase();
      return {
        status: r.status,
        data: await r.work({
          id: match[1] ?? '', eventId: request.headers.get('x-event') ?? undefined, body, query: Object.fromEntries(url.searchParams),
          authorization: request.headers.get('authorization') ?? undefined,
          address: request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '',
        }),
      };
    }
    throw new HttpError(404, 'Not found');
  } catch (e) {
    return failure(e as Error & { code?: string; table?: string });
  }
}

function failure(e: Error & { code?: string; table?: string }) {
  const say = (status: number, error: string, code?: string) => ({ status, data: { error, code } });
  if (e instanceof HttpError) return say(e.status, e.message, e.code);
  if (e.code === '23505') {
    return say(409, e.table === 'rooms' ? 'A room with that number already exists' : 'That email address already has an account');
  }
  // The event, room or person was deleted a moment ago
  if (e.code === '23503') return say(409, 'That was just deleted. Please load the page again.', 'NO_EVENT');
  if (e.code === '22P02') return say(404, 'Not found');
  // Details go to the server's log, never to the browser
  console.error('[server]', e);
  return say(500, 'Something went wrong on the server. Please try again.');
}

/** Sites that may call this server from a browser, separated by commas. */
const allowed = (origin: string) =>
  (process.env.ALLOWED_ORIGINS || '').split(',').some(o => o.trim().replace(/\/$/, '').toLowerCase() === origin.toLowerCase());

const small = promisify(gzip);

/** Sends as little as it can: nothing when the browser has this answer already, or else a compressed one. */
async function pack(request: Request, status: number, data: unknown, headers: Headers): Promise<Response> {
  const text = JSON.stringify(data);
  headers.set('Content-Type', 'application/json');
  if (request.method === 'GET' && status === 200) {
    const tag = `"${createHash('sha1').update(text).digest('base64url')}"`;
    headers.set('ETag', tag);
    // Something on the way may add W/ in front of it
    if (request.headers.get('if-none-match')?.replace(/^W\//, '') === tag) return new Response(null, { status: 304, headers });
  }
  if (text.length < 45 || !/\bgzip\b/.test(request.headers.get('accept-encoding') ?? '')) return new Response(text, { status, headers });
  headers.set('Content-Encoding', 'gzip');
  return new Response(new Uint8Array(await small(text)), { status, headers });
}

/** The whole server: a web request in, a web response out. Neon runs exactly this. */
export async function handle(request: Request): Promise<Response> {
  const headers = new Headers({
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', Vary: 'Origin, Accept-Encoding',
  });
  const origin = request.headers.get('origin');
  if (origin && allowed(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Expose-Headers', 'ETag');
  }
  if (request.method === 'OPTIONS') {
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, If-None-Match, X-Event');
    headers.set('Access-Control-Max-Age', '86400');
    return new Response(null, { status: 204, headers });
  }
  const { status, data } = await answer(request);
  return pack(request, status, data, headers);
}
