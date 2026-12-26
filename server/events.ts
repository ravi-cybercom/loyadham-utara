// Events, and who belongs to them.
import { permissionSet } from '../shared/access.js';
import {
  checkEmail, checkEvent, checkPassword, checkPlaces, checkUser, DEFAULT_SETTINGS, HttpError, sortEvents, type Place,
} from '../shared/rules.js';
import type { Account, EventDetails, EventInfo, Me, MyEvent, User } from '../shared/types.js';
import { audit, getPool, tx, type Db, type Row } from './db.js';
import { hashPassword } from './auth.js';
import { OWES } from './bookings.js';

type Body = Record<string, unknown>;

export const toEvent = (r: Row): EventInfo => ({
  id: r.id, name: r.name, place: r.place, startDate: r.start_date, endDate: r.end_date, notes: r.notes,
});

const noEvent = () => new HttpError(403, 'You don’t have access to that event', 'NO_EVENT');

/** What the site needs to know about the person signed in. */
export async function me(user: User): Promise<Me> {
  const owner = user.role === 'Owner';
  const { rows } = owner
    ? await getPool().query('SELECT * FROM events')
    : await getPool().query('SELECT e.*, m.role, m.permissions FROM events e JOIN event_users m ON m.event_id = e.id WHERE m.user_id = $1', [user.id]);
  const events = rows.map((r): MyEvent => ({
    ...toEvent(r), role: owner ? 'Owner' : r.role, permissions: owner ? permissionSet('all') : r.permissions,
  }));
  return { user, events: sortEvents(events) };
}

/** The same person, with the rights they have in this event. Every event route goes through here. */
export async function inEvent(user: User, event: string | undefined): Promise<User> {
  if (!event) throw new HttpError(400, 'Please load the site again', 'NO_EVENT');
  if (!/^[0-9a-f-]{36}$/i.test(event)) throw noEvent();
  if (user.role === 'Owner') {
    if (!(await getPool().query('SELECT 1 FROM events WHERE id = $1', [event])).rows.length) throw noEvent();
    return user;
  }
  const { rows } = await getPool().query('SELECT role, permissions FROM event_users WHERE event_id = $1 AND user_id = $2', [event, user.id]);
  if (!rows.length) throw noEvent();
  return { ...user, role: rows[0].role, permissions: rows[0].permissions };
}

// ── The Events page ───────────────────────────────────────────────────────────
export async function list(user: User): Promise<EventDetails[]> {
  const mine = (await me(user)).events;
  if (user.role !== 'Owner' && !mine.some(e => e.permissions.events)) throw new HttpError(403, 'You don’t have permission to do that');
  const { rows } = await getPool().query(`
    SELECT e.*,
      (SELECT COUNT(*) FROM rooms r WHERE r.event_id = e.id)::int AS rooms,
      (SELECT COUNT(*) FROM bookings b WHERE b.event_id = e.id AND b.deleted_at IS NULL)::int AS bookings,
      (SELECT COUNT(*) FROM bookings b WHERE b.event_id = e.id AND b.deleted_at IS NULL AND b.status = 'Checked In')::int AS staying,
      (SELECT COUNT(*) FROM event_users m JOIN users u ON u.id = m.user_id WHERE m.event_id = e.id AND u.role <> 'Owner')::int AS people,
      (SELECT COALESCE(SUM(b.amount_paid), 0) FROM bookings b WHERE b.event_id = e.id AND b.deleted_at IS NULL)::int AS collected,
      (SELECT COALESCE(SUM(GREATEST(0, b.price - b.amount_paid)), 0) FROM bookings b WHERE b.event_id = e.id AND b.deleted_at IS NULL AND ${OWES})::int AS due
    FROM events e WHERE e.id = ANY($1)`, [mine.map(e => e.id)]);
  return sortEvents(rows.map(r => ({ ...toEvent(r), rooms: r.rooms, bookings: r.bookings, staying: r.staying, people: r.people,
    ...(user.role === 'Owner' ? { collected: r.collected, due: r.due } : { collected: 0, due: 0 }) })));
}

export const create = (user: User, body: Body): Promise<EventInfo> => tx(async db => {
  const e = checkEvent(body);
  const { rows } = await db.query(
    'INSERT INTO events (name, place, start_date, end_date, notes) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [e.name, e.place, e.startDate, e.endDate, e.notes]);
  const event = toEvent(rows[0]);
  await audit(db, event.id, user.email, 'create_event', 'events', event.id, null, event);
  if (body.copyFrom) await copyInto(db, user, event.id, body.copyFrom, body.copyStaff === true);
  // A new event starts with no bedding, unless it took some over
  await db.query(`INSERT INTO settings (event_id, key, value) VALUES ($1, 'beddingKinds', '[]') ON CONFLICT (event_id, key) DO NOTHING`, [event.id]);
  return event;
});

/** Rooms with their prices, the lists in Settings and, if asked, the staff. What is there already stays as it is. */
async function copyInto(db: Db, user: User, to: string, from: unknown, staff: boolean) {
  const source = typeof from === 'string' && /^[0-9a-f-]{36}$/i.test(from) ? from : '';
  if (!source || source === to) throw new HttpError(400, 'Please choose another event to copy from');
  const { name } = await find(db, source);
  const { rowCount: rooms } = await db.query(
    `INSERT INTO rooms (event_id, number, dorm_name, type, floor, capacity, status, description, price, for_gender)
     SELECT $2, number, dorm_name, type, floor, capacity, status, description, price, for_gender FROM rooms WHERE event_id = $1
     ON CONFLICT (event_id, number) DO NOTHING`, [source, to]);
  await db.query(
    `INSERT INTO settings (event_id, key, value) SELECT $2, key, value FROM settings WHERE event_id = $1
     ON CONFLICT (event_id, key) DO UPDATE SET value = EXCLUDED.value WHERE settings.key = 'beddingKinds' AND settings.value = '[]'`, [source, to]);
  // All of its bedding goes along as the first lot
  await db.query(
    `INSERT INTO bedding_lots (event_id, items, created_by)
     SELECT $2, jsonb_object_agg(kind, n), $3 FROM (
       SELECT kind, SUM(n::int) AS n FROM bedding_lots, jsonb_each_text(items) AS x(kind, n) WHERE event_id = $1 GROUP BY kind) stock
     WHERE NOT EXISTS (SELECT 1 FROM bedding_lots WHERE event_id = $2) HAVING COUNT(*) > 0`, [source, to, user.email]);
  const people = staff ? await db.query(
    `INSERT INTO staff (event_id, name, role, department, email, phone, shift, status, join_date)
     SELECT $2, name, role, department, email, phone, shift, status, join_date FROM staff s WHERE event_id = $1
       AND NOT EXISTS (SELECT 1 FROM staff t WHERE t.event_id = $2 AND LOWER(t.name) = LOWER(s.name))`, [source, to]) : null;
  await audit(db, to, user.email, 'copy_event', 'events', to, null, { name });
  return { rooms: rooms ?? 0, staff: people?.rowCount ?? 0 };
}

export const copy = (user: User, id: string, body: Body) => tx(async db => {
  await find(db, id);
  return copyInto(db, user, id, body.from, body.staff === true);
});

export const update = (user: User, id: string, body: Body) => tx(async db => {
  const before = await find(db, id);
  const e = checkEvent(body, before);
  const { rows } = await db.query(
    'UPDATE events SET name=$1, place=$2, start_date=$3, end_date=$4, notes=$5, updated_at=NOW() WHERE id=$6 RETURNING *',
    [e.name, e.place, e.startDate, e.endDate, e.notes, id]);
  const after = toEvent(rows[0]);
  await audit(db, id, user.email, 'update_event', 'events', id, before, after);
  return after;
});

/** Everything in the event goes with it: the tables cascade (see db.ts). */
export const remove = (user: User, id: string, body: Body) => tx(async db => {
  const event = await find(db, id);
  if (body.name !== event.name) throw new HttpError(400, 'Type the event’s name exactly to delete it');
  await db.query('DELETE FROM events WHERE id = $1', [id]);
  await audit(db, null, user.email, 'delete_event', 'events', id, event, null);
  return { success: true };
});

async function find(db: Db, id: string): Promise<EventInfo> {
  const { rows } = await db.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [id]);
  if (!rows.length) throw new HttpError(404, 'That event no longer exists');
  return toEvent(rows[0]);
}

// ── People ────────────────────────────────────────────────────────────────────
const ACCOUNTS = `
  SELECT u.*, COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'role', m.role, 'permissions', m.permissions) ORDER BY e.start_date DESC, e.name)
    FROM event_users m JOIN events e ON e.id = m.event_id WHERE m.user_id = u.id), '[]') AS events
  FROM users u`;

/** Everyone who can work in this event: their name by their email */
export async function names(event: string): Promise<Record<string, string>> {
  const { rows } = await getPool().query(`SELECT email, name FROM users WHERE name <> '' AND (role = 'Owner' OR id IN (SELECT user_id FROM event_users WHERE event_id = $1))`, [event]);
  return Object.fromEntries(rows.map(r => [r.email, r.name]));
}

const toAccount = (r: Row): Account => ({
  id: r.id, email: r.email, name: r.name, owner: r.role === 'Owner', forceChangePw: r.force_change_pw,
  events: r.role === 'Owner' ? [] : r.events,
});

export async function accounts(): Promise<Account[]> {
  const { rows } = await getPool().query(`${ACCOUNTS} ORDER BY u.role <> 'Owner', LOWER(u.name)`);
  return rows.map(toAccount);
}

async function account(db: Db, id: string): Promise<Account> {
  const { rows } = await db.query(`${ACCOUNTS} WHERE u.id = $1`, [id]);
  if (!rows.length) throw new HttpError(404, 'That user no longer exists');
  return toAccount(rows[0]);
}

async function setPlace(db: Db, user: string, p: Place) {
  await db.query(
    `INSERT INTO event_users (event_id, user_id, role, permissions) VALUES ($1,$2,$3,$4)
     ON CONFLICT (event_id, user_id) DO UPDATE SET role = $3, permissions = $4`,
    [p.id, user, p.role, JSON.stringify(p.permissions)]);
}

/** Puts someone in exactly these events. Owners need no place, because they have every event. */
async function setPlaces(db: Db, user: string, places: Place[]) {
  await db.query('DELETE FROM event_users WHERE user_id = $1 AND event_id <> ALL($2)', [user, places.map(p => p.id)]);
  for (const p of places) await setPlace(db, user, p);
}

const accountRole = (u: { role: string }) => (u.role === 'Owner' ? 'Owner' : 'Viewer');

export async function addUser(user: User, event: string, body: Body): Promise<Account> {
  const email = checkEmail(body.email);
  const u = checkUser(body);
  const places = checkPlaces(body.events) ?? [{ ...u, id: event, role: u.role as Place['role'] }];
  const hash = await hashPassword(checkPassword(body.password));
  return tx(async db => {
    const { rows } = await db.query(
      'INSERT INTO users (email, password_hash, name, role, force_change_pw) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [email, hash, u.name, accountRole(u), u.forceChangePw]);
    if (u.role !== 'Owner') await setPlaces(db, rows[0].id, places);
    const created = await account(db, rows[0].id);
    await audit(db, event, user.email, 'create_user', 'users', created.id, null, created);
    return created;
  });
}

/** Changes someone's events and roles: the whole list when it is sent, or else their place in this event. */
export async function setUser(user: User, event: string, id: string, body: Body): Promise<Account> {
  const places = checkPlaces(body.events);
  const hash = body.password ? await hashPassword(checkPassword(body.password)) : null;
  return tx(async db => {
    await db.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [id]);
    const before = await account(db, id);
    const place = before.events.find(e => e.id === event);
    const u = checkUser(body, {
      name: before.name, forceChangePw: before.forceChangePw,
      role: before.owner ? 'Owner' : place?.role ?? 'Viewer', permissions: place?.permissions ?? permissionSet([]),
    });
    // Owners can't demote themselves, so there is always one left
    if (id === user.id && u.role !== 'Owner') throw new HttpError(400, 'You can’t take the Owner role away from yourself');
    await db.query(
      `UPDATE users SET name=$1, role=$2, force_change_pw=$3, password_hash=COALESCE($4, password_hash),
         failed_attempts=0, locked_until=NULL, updated_at=NOW() WHERE id=$5`,
      [u.name, accountRole(u), u.forceChangePw, hash, id]);
    if (u.role !== 'Owner') {
      if (places) await setPlaces(db, id, places);
      else await setPlace(db, id, { ...u, id: event, role: u.role });
    }
    const after = await account(db, id);
    await audit(db, event, user.email, places || place || before.owner ? 'update_user' : 'add_user', 'users', id, before, after);
    return after;
  });
}

export const removeUser = (user: User, event: string, id: string) => tx(async db => {
  const who = await account(db, id);
  if (who.owner) throw new HttpError(400, 'Owners have every event. Change their role first.');
  const { rowCount } = await db.query('DELETE FROM event_users WHERE event_id = $1 AND user_id = $2', [event, id]);
  if (!rowCount) throw new HttpError(404, 'That user isn’t in this event');
  await audit(db, event, user.email, 'remove_user', 'users', id, who, null);
  return { success: true };
});

export const deleteAccount = (user: User, id: string) => tx(async db => {
  if (id === user.id) throw new HttpError(400, 'You can’t delete your own account');
  const who = await account(db, id);
  await db.query('DELETE FROM users WHERE id = $1', [id]);
  await audit(db, null, user.email, 'delete_user', 'users', id, who, null);
  return { success: true };
});

// ── Settings ──────────────────────────────────────────────────────────────────
export async function settings(event: string) {
  const { rows } = await getPool().query('SELECT key, value FROM settings WHERE event_id = $1', [event]);
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map(r => [r.key, r.value])) };
}

export async function saveSetting(user: User, event: string, key: string, value: unknown) {
  await getPool().query(
    `INSERT INTO settings (event_id, key, value) VALUES ($1, $2, $3)
     ON CONFLICT (event_id, key) DO UPDATE SET value = $3, updated_at = NOW()`,
    [event, key, JSON.stringify(value)]);
  await audit(getPool(), event, user.email, 'update_settings', 'settings', key, null, value);
  return { key, value };
}
