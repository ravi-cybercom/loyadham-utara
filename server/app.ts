import { can, ROUTES, type RouteKey, type Rule } from '../shared/access.js';
import {
  checkEmail, checkPassword, checkRoom, checkSetting, checkStaff, checkTicket, checkUser,
  DEFAULT_SETTINGS, HttpError, sortRooms, sortTickets,
} from '../shared/rules.js';
import type { User } from '../shared/types.js';
import { audit, getPool, prepareDatabase, toRoom, toStaff, toTicket, toUser, tx } from './db.js';
import { changePassword, hashPassword, login, userFromHeader } from './auth.js';
import * as bookings from './bookings.js';

type Body = Record<string, unknown>;
interface Input { id: string; body: Body; query: Record<string, string>; authorization?: string }
interface Call extends Input { user: User }
interface Route { method: string; pattern: RegExp; status: number; work: (input: Input) => Promise<unknown> }

const MAX_BODY = 100_000;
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
    if (!can(user, rule)) throw new HttpError(403, 'You don’t have permission to do that');
    return work({ ...input, user });
  }, status);
}

const missing = (what: string) => new HttpError(404, `That ${what} no longer exists`);

// ── Open to everyone ──────────────────────────────────────────────────────────
open('GET', '/api/health', async () => {
  await getPool().query('SELECT 1');
  return { status: 'ok' };
});
open('POST', '/api/auth/login', ({ body }) => login(body));

// ── Signed in ─────────────────────────────────────────────────────────────────
route('GET /api/auth/me', async ({ user }) => ({ user }));
route('POST /api/auth/change-password', ({ user, body }) => changePassword(user, body));

route('GET /api/dashboard', () => bookings.dashboard());
route('GET /api/reports', ({ query }) => bookings.report(query));
route('GET /api/guests', ({ query }) => bookings.guests(query));

route('GET /api/bookings/active', () => bookings.active());
route('GET /api/bookings', ({ query }) => bookings.search(query));
route('POST /api/bookings', ({ user, body }) => bookings.create(user, body), 201);
route('POST /api/bookings/:id/check-in', ({ user, id, body }) => bookings.checkIn(user, id, body));
route('POST /api/bookings/:id/check-out', ({ user, id }) => bookings.checkOut(user, id));
route('POST /api/bookings/:id/cancel', ({ user, id }) => bookings.cancel(user, id));
route('PUT /api/bookings/:id', ({ user, id, body }) => bookings.update(user, id, body));
route('DELETE /api/bookings/:id', ({ user, id }) => bookings.remove(user, id));

// ── Rooms ─────────────────────────────────────────────────────────────────────
route('GET /api/rooms', async () => sortRooms(await bookings.roomsWithCounts()));

route('POST /api/rooms', async ({ user, body }) => {
  const r = checkRoom(body);
  const { rows } = await getPool().query(
    `INSERT INTO rooms (number, dorm_name, type, floor, capacity, status, description) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [r.number, r.dormName, r.type, r.floor, r.capacity, r.active ? 'Available' : 'Maintenance', r.description]);
  const room = toRoom(rows[0]);
  await audit(getPool(), user.email, 'create_room', 'rooms', room.id, null, room);
  return room;
}, 201);

route('PUT /api/rooms/:id', ({ user, id, body }) => tx(async db => {
  const { rows: found } = await db.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [id]);
  if (!found.length) throw missing('room');
  const before = toRoom(found[0]);
  const r = checkRoom(body, before);
  const { rows } = await db.query(
    `UPDATE rooms SET dorm_name=$1, type=$2, floor=$3, capacity=$4, status=$5, description=$6, updated_at=NOW() WHERE id=$7 RETURNING *`,
    [r.dormName, r.type, r.floor, r.capacity, r.active ? 'Available' : 'Maintenance', r.description, id]);
  const after = toRoom(rows[0]);
  await audit(db, user.email, 'update_room', 'rooms', id, before, after);
  return after;
}));

route('DELETE /api/rooms/:id', ({ user, id }) => tx(async db => {
  const { rows: found } = await db.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [id]);
  if (!found.length) throw missing('room');
  const { rows } = await db.query(
    `SELECT 1 FROM bookings WHERE room_no = $1 AND deleted_at IS NULL AND status IN ('Checked In','Reserved') LIMIT 1`, [found[0].number]);
  if (rows.length) throw new HttpError(409, 'This room still has guests or reservations');
  await db.query('DELETE FROM rooms WHERE id = $1', [id]);
  await audit(db, user.email, 'delete_room', 'rooms', id, toRoom(found[0]), null);
  return { success: true };
}));

// ── Services ──────────────────────────────────────────────────────────────────
route('GET /api/maintenance', async () => {
  const { rows } = await getPool().query('SELECT * FROM maintenance_tickets');
  return sortTickets(rows.map(toTicket));
});

route('POST /api/maintenance', async ({ user, body }) => {
  const t = checkTicket(body, user.email);
  const { rows } = await getPool().query(
    `INSERT INTO maintenance_tickets (date_reported, room_no, category, description, priority, reported_by, assigned_to, status, start_date, end_date, comments)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [t.dateReported, t.roomNo, t.category, t.description, t.priority, t.reportedBy, t.assignedTo, t.status, t.startDate || null, t.endDate || null, t.comments]);
  const ticket = toTicket(rows[0]);
  await audit(getPool(), user.email, 'create_ticket', 'maintenance', ticket.id, null, ticket);
  return ticket;
}, 201);

route('PUT /api/maintenance/:id', ({ user, id, body }) => tx(async db => {
  const { rows: found } = await db.query('SELECT * FROM maintenance_tickets WHERE id = $1 FOR UPDATE', [id]);
  if (!found.length) throw missing('ticket');
  const before = toTicket(found[0]);
  const t = checkTicket(body, user.email, before);
  const { rows } = await db.query(
    `UPDATE maintenance_tickets SET date_reported=$1, room_no=$2, category=$3, description=$4, priority=$5, reported_by=$6,
       assigned_to=$7, status=$8, start_date=$9, end_date=$10, comments=$11, updated_at=NOW() WHERE id=$12 RETURNING *`,
    [t.dateReported, t.roomNo, t.category, t.description, t.priority, t.reportedBy, t.assignedTo, t.status, t.startDate || null, t.endDate || null, t.comments, id]);
  const after = toTicket(rows[0]);
  await audit(db, user.email, 'update_ticket', 'maintenance', id, before, after);
  return after;
}));

route('DELETE /api/maintenance/:id', async ({ user, id }) => {
  const { rows } = await getPool().query('DELETE FROM maintenance_tickets WHERE id = $1 RETURNING *', [id]);
  if (!rows.length) throw missing('ticket');
  await audit(getPool(), user.email, 'delete_ticket', 'maintenance', id, toTicket(rows[0]), null);
  return { success: true };
});

// ── Staff ─────────────────────────────────────────────────────────────────────
route('GET /api/staff', async () => {
  const { rows } = await getPool().query('SELECT * FROM staff ORDER BY LOWER(name)');
  return rows.map(toStaff);
});

route('POST /api/staff', async ({ user, body }) => {
  const s = checkStaff(body);
  const { rows } = await getPool().query(
    'INSERT INTO staff (name, role, department, email, phone, shift, status, join_date) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
    [s.name, s.role, s.department, s.email, s.phone, s.shift, s.status, s.joinDate]);
  const member = toStaff(rows[0]);
  await audit(getPool(), user.email, 'create_staff', 'staff', member.id, null, member);
  return member;
}, 201);

route('PUT /api/staff/:id', ({ user, id, body }) => tx(async db => {
  const { rows: found } = await db.query('SELECT * FROM staff WHERE id = $1 FOR UPDATE', [id]);
  if (!found.length) throw missing('staff member');
  const before = toStaff(found[0]);
  const s = checkStaff(body, before);
  const { rows } = await db.query(
    'UPDATE staff SET name=$1, role=$2, department=$3, email=$4, phone=$5, shift=$6, status=$7, join_date=$8, updated_at=NOW() WHERE id=$9 RETURNING *',
    [s.name, s.role, s.department, s.email, s.phone, s.shift, s.status, s.joinDate, id]);
  const after = toStaff(rows[0]);
  await audit(db, user.email, 'update_staff', 'staff', id, before, after);
  return after;
}));

route('DELETE /api/staff/:id', async ({ user, id }) => {
  const { rows } = await getPool().query('DELETE FROM staff WHERE id = $1 RETURNING *', [id]);
  if (!rows.length) throw missing('staff member');
  await audit(getPool(), user.email, 'delete_staff', 'staff', id, toStaff(rows[0]), null);
  return { success: true };
});

// ── Users ─────────────────────────────────────────────────────────────────────
route('GET /api/users', async () => {
  const { rows } = await getPool().query('SELECT * FROM users ORDER BY created_at');
  return rows.map(toUser);
});

route('POST /api/users', async ({ user, body }) => {
  const email = checkEmail(body.email);
  const u = checkUser(body);
  const hash = await hashPassword(checkPassword(body.password));
  const { rows } = await getPool().query(
    'INSERT INTO users (email, password_hash, name, role, permissions, force_change_pw) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [email, hash, u.name, u.role, JSON.stringify(u.permissions), u.forceChangePw]);
  const created = toUser(rows[0]);
  await audit(getPool(), user.email, 'create_user', 'users', created.id, null, created);
  return created;
}, 201);

route('PUT /api/users/:id', async ({ user, id, body }) => {
  const hash = body.password ? await hashPassword(checkPassword(body.password)) : null;
  return tx(async db => {
    const { rows: found } = await db.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [id]);
    if (!found.length) throw missing('user');
    const before = toUser(found[0]);
    const u = checkUser(body, before);
    // Owners can't demote themselves, so there is always one left
    if (id === user.id && u.role !== 'Owner') throw new HttpError(400, 'You can’t take the Owner role away from yourself');
    const { rows } = await db.query(
      `UPDATE users SET name=$1, role=$2, permissions=$3, force_change_pw=$4, password_hash=COALESCE($5, password_hash),
         failed_attempts=0, locked_until=NULL, updated_at=NOW() WHERE id=$6 RETURNING *`,
      [u.name, u.role, JSON.stringify(u.permissions), u.forceChangePw, hash, id]);
    const after = toUser(rows[0]);
    await audit(db, user.email, 'update_user', 'users', id, before, after);
    return after;
  });
});

route('DELETE /api/users/:id', async ({ user, id }) => {
  if (id === user.id) throw new HttpError(400, 'You can’t delete your own account');
  const { rows } = await getPool().query('DELETE FROM users WHERE id = $1 RETURNING *', [id]);
  if (!rows.length) throw missing('user');
  await audit(getPool(), user.email, 'delete_user', 'users', id, toUser(rows[0]), null);
  return { success: true };
});

// ── Settings and logs ─────────────────────────────────────────────────────────
route('GET /api/settings', async () => {
  const { rows } = await getPool().query(`SELECT key, value FROM settings WHERE key IN ('roomTypes','maintCategories')`);
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map(r => [r.key, r.value])) };
});

route('PUT /api/settings', async ({ user, body }) => {
  const { key, value } = checkSetting(body);
  await getPool().query(
    `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
    [key, JSON.stringify(value)]);
  await audit(getPool(), user.email, 'update_settings', 'settings', key, null, value);
  return { key, value };
});

route('GET /api/audit-logs', async () => {
  const { rows } = await getPool().query(`
    SELECT id, timestamp, user_email, action, entity, entity_id,
      COALESCE(
        COALESCE(after_json, before_json)->>'guestName', COALESCE(after_json, before_json)->>'number',
        COALESCE(after_json, before_json)->>'name', COALESCE(after_json, before_json)->>'roomNo', '') AS label
    FROM audit_logs ORDER BY timestamp DESC LIMIT 200`);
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
async function readBody(request: Request): Promise<Body> {
  if (Number(request.headers.get('content-length')) > MAX_BODY) throw new HttpError(413, 'That is too much to send at once');
  const text = await request.text();
  if (!text) return {};
  if (text.length > MAX_BODY) throw new HttpError(413, 'That is too much to send at once');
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
      const body = request.method === 'GET' ? {} : await readBody(request);
      await prepareDatabase();
      return {
        status: r.status,
        data: await r.work({
          id: match[1] ?? '', body, query: Object.fromEntries(url.searchParams),
          authorization: request.headers.get('authorization') ?? undefined,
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
  if (e.code === '22P02') return say(404, 'Not found');
  // Details go to the server's log, never to the browser
  console.error('[server]', e);
  return say(500, 'Something went wrong on the server. Please try again.');
}

/** Sites that may call this server from a browser, separated by commas. */
const allowed = (origin: string) =>
  (process.env.ALLOWED_ORIGINS || '').split(',').some(o => o.trim().replace(/\/$/, '').toLowerCase() === origin.toLowerCase());

/** The whole server: a web request in, a web response out. Neon runs exactly this. */
export async function handle(request: Request): Promise<Response> {
  const headers = new Headers({
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', Vary: 'Origin',
  });
  const origin = request.headers.get('origin');
  if (origin && allowed(origin)) headers.set('Access-Control-Allow-Origin', origin);
  if (request.method === 'OPTIONS') {
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    headers.set('Access-Control-Max-Age', '86400');
    return new Response(null, { status: 204, headers });
  }
  const { status, data } = await answer(request);
  return Response.json(data, { status, headers });
}
