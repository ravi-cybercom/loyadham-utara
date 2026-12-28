// Asking for a room on the public page, and what the desk does with it.
import { createHash, randomBytes } from 'node:crypto';
import { checkRequest, HttpError, requestBooking, requestPage } from '../shared/rules.js';
import { today } from '../shared/dates.js';
import type { Booking, GuestRequest, RequestPage, Requests, User } from '../shared/types.js';
import { createIn } from './bookings.js';
import { audit, getPool, toRequest, tx, type Db } from './db.js';
import { toEvent } from './events.js';
import { settings } from './settings.js';

type Body = Record<string, unknown>;

async function openEvent(token: string) {
  const { rows } = await getPool().query('SELECT * FROM events WHERE request_token = $1 AND request_open', [token]);
  if (!rows.length || rows[0].end_date < today()) throw new HttpError(404, 'This event isn’t taking requests now');
  return toEvent(rows[0]);
}

export async function page(token: string): Promise<RequestPage> {
  const event = await openEvent(token);
  return requestPage(event, (await settings(event.id)).form);
}

// Anyone can send one, so nobody may send many
const PER_SENDER = 30; // many phones can share one address
const PER_HOUR = 200;
const PER_PHONE = 3;

export async function send(token: string, body: Body, address: string) {
  const event = await openEvent(token);
  const r = checkRequest(body, event, (await settings(event.id)).form);
  // People don't see this field; programs that fill in every form do
  if (body.website) return { success: true };
  const sender = address ? createHash('sha256').update(`${event.id}:${address}`).digest('hex').slice(0, 24) : '';
  await tx(async db => {
    await db.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [event.id]);
    const { rows: [n] } = await db.query(
      `SELECT COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour')::int AS hour,
         COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour' AND sender = $2 AND sender <> '')::int AS sender,
         COUNT(*) FILTER (WHERE status = 'New' AND REGEXP_REPLACE(contact, '\\D', '', 'g') = $3)::int AS phone
       FROM requests WHERE event_id = $1`, [event.id, sender, r.contact.replace(/\D/g, '')]);
    if (n.phone >= PER_PHONE) throw new HttpError(429, 'We already have your request. Please wait for an answer.');
    if (n.sender >= PER_SENDER || n.hour >= PER_HOUR) throw new HttpError(429, 'Too many requests came in. Please try again in an hour.');
    await db.query(
      'INSERT INTO requests (event_id, people, contact, city, arrive, leave, room_type, notes, sender, answers) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [event.id, JSON.stringify(r.people), r.contact, r.city, r.arrive, r.leave || null, r.roomType, r.notes, sender, JSON.stringify(r.answers)]);
  });
  return { success: true };
}

export async function list(event: string): Promise<Requests> {
  const [{ rows: [e] }, { rows }] = await Promise.all([
    getPool().query('SELECT request_token, request_open FROM events WHERE id = $1', [event]),
    getPool().query(`SELECT * FROM requests WHERE event_id = $1 ORDER BY status <> 'New', created_at DESC LIMIT 3000`, [event]),
  ]);
  return { open: e.request_open, token: e.request_token ?? '', requests: rows.map(toRequest) };
}

export async function setLink(user: User, event: string, body: Body) {
  const { rows } = await getPool().query(
    'UPDATE events SET request_open = $2, request_token = COALESCE(request_token, $3) WHERE id = $1 RETURNING request_open, request_token',
    [event, body.open === true, randomBytes(9).toString('base64url')]);
  await audit(getPool(), event, user.email, body.open === true ? 'open_requests' : 'close_requests', 'events', event, null, null);
  return { open: rows[0].request_open, token: rows[0].request_token };
}

async function lock(db: Db, event: string, id: string): Promise<GuestRequest> {
  const { rows } = await db.query('SELECT * FROM requests WHERE id = $1 AND event_id = $2 FOR UPDATE', [id, event]);
  if (!rows.length) throw new HttpError(404, 'That request no longer exists');
  const r = toRequest(rows[0]);
  if (r.status !== 'New') throw new HttpError(409, `This request is already ${r.status.toLowerCase()}`);
  return r;
}

const settle = (db: Db, id: string, status: GuestRequest['status'], by: string, roomNo = '') =>
  db.query('UPDATE requests SET status = $2, handled_by = $3, room_no = $4 WHERE id = $1', [id, status, by, roomNo]);

/** Gives everyone on the request a bed, all or none. */
export const approve = (user: User, event: string, id: string, body: Body): Promise<Booking> => tx(async db => {
  const r = await lock(db, event, id);
  const all = await createIn(db, user, event, requestBooking(r, body));
  await settle(db, id, 'Approved', user.email, [...new Set(all.map(b => b.roomNo))].join(', '));
  await audit(db, event, user.email, 'approve_request', 'requests', id, null, { guestName: r.people[0].guestName });
  return all[0];
});

export const refuse = (user: User, event: string, id: string) => tx(async db => {
  const r = await lock(db, event, id);
  await settle(db, id, 'Refused', user.email);
  await audit(db, event, user.email, 'refuse_request', 'requests', id, null, { guestName: r.people[0].guestName });
  return { success: true };
});
