import { randomUUID } from 'node:crypto';
import {
  addUp, askOnce, backupState, beddingCount, beddingText, badgeQuestion, bookingFilters, byRoom, buildDashboard, buildReport, checkEdit, checkFits, checkLot, checkMass, checkPayment, checkRoomChange, earlyQuestions, editBooking, familyBookings, groupStays,
  HttpError, guestChoices, inRoomFor, massChanges, massQuestions, moveAll, needsBed, noPass, nothingSaved, paging, planGuests, reportRange, roomQuestions, splitPayment, stockOf, takesBed, tidyCities, unpaid, type BookingFields, type InRoom, type Step,
} from '../shared/rules.js';
import { today } from '../shared/dates.js';
import type { BeddingLot, BeddingState, Booking, ImportResult, Page, Payment, Room, User } from '../shared/types.js';
import { audit, getPool, toBooking, toLot, toRoom, toRoomWithCounts, tx, type Db } from './db.js';
import { heldSettings, settings } from './settings.js';

type Body = Record<string, unknown>;
type Query = Record<string, unknown>;

const LIVE = `deleted_at IS NULL`;
const ACTIVE = `deleted_at IS NULL AND status IN ('Checked In','Reserved')`;
export const OWES = `NOT paid AND price > 0 AND status <> 'Cancelled'`;

/** With `byDate`, each room also has the days its beds are taken. */
export async function roomsWithCounts(event: string, db: Db = getPool(), byDate = false) {
  const { rows } = await db.query(`
    SELECT r.*,
      COALESCE(b.checked_in, 0) AS checked_in,
      COALESCE(b.reserved, 0) AS reserved,
      COALESCE(b.badges, '{}') AS badges,
      EXISTS (SELECT 1 FROM maintenance_tickets m
        WHERE m.event_id = $1 AND m.room_no = r.number AND m.status <> 'Completed' AND m.priority IN ('High','Critical')) AS needs_repair
    FROM rooms r
    LEFT JOIN (
      SELECT room_no,
        COUNT(*) FILTER (WHERE status = 'Checked In') AS checked_in,
        COUNT(*) FILTER (WHERE status = 'Reserved') AS reserved,
        ARRAY_AGG(DISTINCT badge ORDER BY badge) FILTER (WHERE badge <> '') AS badges
      FROM bookings WHERE event_id = $1 AND ${ACTIVE} GROUP BY room_no
    ) b ON b.room_no = r.number
    WHERE r.event_id = $1`, [event]);
  const rooms = rows.map(toRoomWithCounts);
  if (!byDate) return rooms;
  const guests = new Map(byRoom(await sleepers(db, event)));
  return rooms.map(r => ({ ...r, stays: groupStays(guests.get(r.number) ?? []) }));
}
export const roomList = async (event: string) => roomsWithCounts(event, getPool(), (await settings(event)).bedsByDate);

export async function active(event: string): Promise<Booking[]> {
  const { rows } = await getPool().query(`SELECT * FROM bookings WHERE event_id = $1 AND ${ACTIVE} ORDER BY created_at DESC`, [event]);
  return rows.map(toBooking);
}

/** Everyone in the booking of a pass, the guest it was made for first. */
export async function pass(event: string, id: string): Promise<Booking[]> {
  const { rows } = await getPool().query(
    `SELECT b.* FROM bookings b JOIN bookings p ON p.id::text = $2 AND p.event_id = $1 AND p.deleted_at IS NULL
     WHERE b.event_id = $1 AND b.deleted_at IS NULL AND (b.id = p.id OR b.family_id = p.family_id) ORDER BY b.id <> p.id, b.booking_id`, [event, id]);
  if (!rows.length) throw noPass();
  return rows.map(toBooking);
}

const iso = (time: Date | null) => time?.toISOString() ?? '';
export async function dashboard(event: string) {
  const [rooms, guests, { bedsByDate: byDate }, saved, money] = await Promise.all([roomsWithCounts(event), active(event), settings(event),
    getPool().query(
      `SELECT backup_at, EXISTS (SELECT 1 FROM bookings WHERE event_id = $1 AND ${LIVE}) AS bookings,
         (SELECT MAX(timestamp) FROM audit_logs WHERE event_id = $1 AND action <> 'backup_event') AS changed FROM events WHERE id = $1`, [event]),
    getPool().query(
      `SELECT COALESCE(SUM((x->>'amount')::int), 0)::int AS n, COALESCE(SUM((x->>'amount')::int) FILTER (WHERE x->>'via' = 'UPI'), 0)::int AS upi
       FROM bookings, jsonb_array_elements(receipts) x WHERE event_id = $1 AND ${LIVE} AND x->>'date' = $2`, [event, today()])]);
  return buildDashboard(rooms, guests, { collected: money.rows[0].n, collectedUpi: money.rows[0].upi, byDate, backup: backupState(iso(saved.rows[0].backup_at), iso(saved.rows[0].changed), saved.rows[0].bookings) });
}

type Sleeper = InRoom & Pick<Booking, 'gender' | 'ageCategory'>;

/** Locks the room row, so two desks can't both take the last bed. Answers with what to ask the desk first, if anything. */
async function claimBed(db: Db, event: string, roomNo: string, who: Sleeper[], byDate: boolean, except?: string) {
  const { rows } = await db.query('SELECT * FROM rooms WHERE event_id = $1 AND number = $2 FOR UPDATE', [event, roomNo]);
  const room = rows[0] ? toRoom(rows[0]) : null;
  if (room) checkFits(room, who);
  const here = (await sleepers(db, event, roomNo)).filter(b => b.id !== except);
  const questions = roomQuestions(room, here, who, byDate);
  return { room: room!, questions };
}

/** The guests who have a bed now, to compare with a room's new rule. */
export async function sleepers(db: Db, event: string, roomNo?: string) {
  const { rows } = await db.query(
    `SELECT * FROM bookings WHERE event_id = $1 AND ${ACTIVE} AND ($2::text IS NULL OR room_no = $2) ORDER BY booking_id`, [event, roomNo ?? null]);
  return rows.map(toBooking);
}
export async function checkRule(db: Db, event: string, room: Room) {
  if (room.forGender) checkRoomChange(room, await sleepers(db, event, room.number));
}

const values = (b: BookingFields) => [
  b.roomNo, b.guestName, b.gender, b.ageCategory, b.contact, b.city,
  b.checkIn || null, b.checkOut || null, b.estCheckIn || null, b.estCheckOut || null,
  b.daysStay, b.status, b.bookingType, JSON.stringify(b.bedding), b.notes, b.badge,
];
const payment = (p: Payment) => [p.price, p.paid, p.amountPaid, p.paidAt || null, p.paidBy, p.paidVia, JSON.stringify(p.receipts)];

async function insert(db: Db, event: string, user: User, b: BookingFields, pay: Payment, roomId: string, family: string | null): Promise<Booking> {
  const { rows } = await db.query(
    `INSERT INTO bookings (room_no, guest_name, gender, age_category, contact, city, check_in, check_out,
       est_check_in, est_check_out, days_stay, status, booking_type, bedding, notes, badge, room_id, created_by, updated_by, event_id,
       price, paid, amount_paid, paid_at, paid_by, paid_via, receipts, family_id, owes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,'{}') RETURNING *`,
    [...values(b), roomId, user.email, event, ...payment(pay), family]);
  const saved = toBooking(rows[0]);
  await audit(db, event, user.email, saved.status === 'Reserved' ? 'reserve' : 'check_in', 'bookings', saved.id, null, saved);
  return saved;
}

/** The cities guests of this event came from, the most used spelling first */
async function cities(db: Db, event: string): Promise<string[]> {
  const { rows } = await db.query(`SELECT city FROM bookings WHERE event_id = $1 AND ${LIVE} AND city <> '' GROUP BY city ORDER BY COUNT(*) DESC, city`, [event]);
  return rows.map(r => r.city);
}

/** Books everyone on the form, in the rooms they were given: all of them or no one. */
export async function createIn(db: Db, user: User, event: string, body: Body): Promise<Booking[]> {
  const lists = await heldSettings(db, event);
  const all = tidyCities(familyBookings(body, lists), await cities(db, event));
  const rooms = new Map<string, Room>();
  const questions = [];
  for (const [roomNo, who] of byRoom(all)) {
    const claim = await claimBed(db, event, roomNo, who, lists.bedsByDate);
    rooms.set(roomNo, claim.room);
    questions.push(...claim.questions);
  }
  if (body.force !== true) askOnce(questions);
  const payments = splitPayment(all.map(b => unpaid(rooms.get(b.roomNo)!.price)), body, user.email);
  const family = all.length > 1 ? randomUUID() : null;
  const saved: Booking[] = [];
  for (const [i, b] of all.entries()) saved.push(await insert(db, event, user, b, payments[i], rooms.get(b.roomNo)!.id, family));
  return saved;
}
export const create = (user: User, event: string, body: Body) => tx(async db => (await createIn(db, user, event, body))[0]);

/** Saves every guest in an Excel file, or none of them when a row has a fault. */
export const importGuests = (user: User, event: string, body: Body): Promise<ImportResult> => tx(async db => {
  const lists = await heldSettings(db, event);
  // Nobody else can take a bed while these are counted
  await db.query('SELECT 1 FROM rooms WHERE event_id = $1 ORDER BY id FOR UPDATE', [event]);
  const rooms = await roomsWithCounts(event, db);
  const { bookings, errors } = planGuests(body.rows, body.kind, rooms, await sleepers(db, event), user.email, lists);
  if (errors.length) return nothingSaved(errors);
  const ids = new Map(rooms.map(r => [r.number, r.id]));
  const families = new Map<string, string>();
  for (const b of tidyCities(bookings, await cities(db, event))) {
    if (b.family && !families.has(b.family)) families.set(b.family, randomUUID());
    await insert(db, event, user, b, b, ids.get(b.roomNo)!, families.get(b.family) ?? null);
  }
  return { ...nothingSaved([]), saved: bookings.length };
});

async function lockBooking(db: Db, event: string, id: string): Promise<Booking> {
  const { rows } = await db.query(`SELECT * FROM bookings WHERE id = $1 AND event_id = $2 AND ${LIVE} FOR UPDATE`, [id, event]);
  if (!rows.length) throw new HttpError(404, 'That booking no longer exists');
  return toBooking(rows[0]);
}

export async function update(user: User, event: string, id: string, body: Body): Promise<Booking> {
  return tx(async db => {
    const lists = await heldSettings(db, event);
    const before = await lockBooking(db, event, id);
    checkEdit(body.updatedAt, before.updatedAt);
    const edited = editBooking(before, body, lists);
    // Someone who only puts the capital letters right must be able to
    const b = edited.city.toLowerCase() === before.city.toLowerCase() ? edited : tidyCities([edited], await cities(db, event))[0];
    const byDate = lists.bedsByDate;
    const movesIn = takesBed(b.status) && (b.roomNo !== before.roomNo || !takesBed(before.status));
    // A badge that comes or goes can put them with people they shouldn't be with, just like a move
    const who = [{ ...b, familyId: before.familyId }];
    const claim = movesIn ? await claimBed(db, event, b.roomNo, who, byDate, id) : null;
    if (body.force !== true) {
      // More days need the bed on those days too. It isn't a move, so the price and the room's own rules stay as they were.
      const longer = !claim && needsBed(before, b, byDate);
      const others = !claim && (longer || (takesBed(b.status) && !b.badge !== !before.badge)) ? (await sleepers(db, event, b.roomNo)).filter(x => x.id !== id) : [];
      const { rows } = longer ? await db.query('SELECT * FROM rooms WHERE event_id = $1 AND number = $2 FOR UPDATE', [event, b.roomNo]) : { rows: [] };
      askOnce(claim ? claim.questions : rows[0] ? roomQuestions({ ...toRoom(rows[0]), active: true }, others, who, true) : badgeQuestion(b.roomNo, others, who, byDate));
    }
    const room = claim?.room;
    if (!movesIn && takesBed(b.status) && (b.gender !== before.gender || b.ageCategory !== before.ageCategory)) {
      const { rows } = await db.query('SELECT * FROM rooms WHERE event_id = $1 AND number = $2', [event, b.roomNo]);
      if (rows[0]) checkFits(toRoom(rows[0]), [b]);
    }
    // Another room has another price, unless this one is paid already
    const pay = checkPayment(room ? inRoomFor(before, room.price) : before, body, user.email);
    const { rows } = await db.query(
      `UPDATE bookings SET room_no=$1, guest_name=$2, gender=$3, age_category=$4, contact=$5, city=$6,
         check_in=$7, check_out=$8, est_check_in=$9, est_check_out=$10, days_stay=$11, status=$12, booking_type=$13,
         bedding=$14, notes=$15, badge=$16,
         room_id=(SELECT id FROM rooms WHERE event_id=$19 AND number=$1), updated_by=$17, updated_at=NOW(),
         price=$20, paid=$21, amount_paid=$22, paid_at=$23, paid_by=$24, paid_via=$25, receipts=$26
       WHERE id=$18 RETURNING *`,
      [...values(b), user.email, id, event, ...payment(pay)]);
    const after = toBooking(rows[0]);
    await audit(db, event, user.email, 'update_booking', 'bookings', id, before, after);
    return after;
  });
}

const tooEarly = async (db: Db, event: string, before: Booking[], after: Booking[]) => {
  const { rows } = await db.query('SELECT * FROM rooms WHERE event_id = $1 AND number = ANY($2) ORDER BY id FOR UPDATE', [event, [...new Set(after.map(b => b.roomNo))]]);
  return earlyQuestions(before, after, await sleepers(db, event), rows.map(toRoom));
};

/** One change for many guests, all in one go. Those it isn't for are skipped and counted. */
export const mass = (user: User, event: string, body: Body) => tx(async db => {
  const { badges, bedsByDate } = await heldSettings(db, event);
  const m = checkMass(body, badges);
  const { rows } = await db.query(`SELECT * FROM bookings WHERE event_id = $1 AND id = ANY($2::uuid[]) AND ${LIVE} ORDER BY booking_id FOR UPDATE`, [event, m.ids]);
  const before = rows.map(toBooking);
  const after = massChanges(m, before);
  if (m.action === 'badge' && body.force !== true) askOnce(massQuestions(before, after, await sleepers(db, event), bedsByDate));
  if (m.action === 'check_in' && bedsByDate && body.force !== true) askOnce(await tooEarly(db, event, before, after));
  const had = new Map(before.map(b => [b.id, b]));
  await db.query(
    `UPDATE bookings b SET badge = x.badge, status = x.status, check_in = NULLIF(x."checkIn", '')::date, check_out = NULLIF(x."checkOut", '')::date,
       est_check_out = NULLIF(x."estCheckOut", '')::date, days_stay = x."daysStay", updated_by = $2, updated_at = NOW()
     FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, badge text, status text, "checkIn" text, "checkOut" text, "estCheckOut" text, "daysStay" int) WHERE b.id = x.id`,
    [JSON.stringify(after), user.email]);
  await db.query(
    `INSERT INTO audit_logs (user_email, action, entity, entity_id, before_json, after_json, event_id)
     SELECT $1, $2, 'bookings', x.after->>'id', x.before, x.after, $4 FROM jsonb_to_recordset($3::jsonb) AS x(before jsonb, after jsonb)`,
    [user.email, m.action === 'badge' ? 'update_booking' : m.action, JSON.stringify(after.map(b => ({ before: had.get(b.id), after: b }))), event]);
  return { saved: after.length, skipped: m.ids.length - after.length };
});

/** Moves a booking along. `family` takes the people who booked with them along: the ids in a list, or true for all at the same point. */
const move = (step: Step) => (user: User, event: string, id: string, body: Body): Promise<Booking> => tx(async db => {
  const { beddingKinds: kinds, bedsByDate } = await heldSettings(db, event);
  const lead = await lockBooking(db, event, id);
  const all = [lead];
  const ids = Array.isArray(body.family) ? body.family.filter(x => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)) : null;
  if ((ids?.length || body.family === true) && lead.familyId) {
    const { rows } = await db.query(
      `SELECT * FROM bookings WHERE family_id = $1 AND event_id = $2 AND id <> $3 AND status = $4 AND ${LIVE} AND ($5::uuid[] IS NULL OR id = ANY($5)) ORDER BY booking_id FOR UPDATE`,
      [lead.familyId, event, id, lead.status, ids]);
    all.push(...rows.map(toBooking));
  }
  const changes = moveAll(step, all, body, user.email, kinds);
  if (step === 'check_in' && bedsByDate && body.force !== true) askOnce(await tooEarly(db, event, all, all.map((b, i) => ({ ...b, ...changes[i] }))));
  const moved: Booking[] = [];
  for (const [i, before] of all.entries()) {
    const b = { ...before, ...changes[i] };
    const { rows } = await db.query(
      `UPDATE bookings SET status=$1, check_in=$2, check_out=$3, est_check_out=$4, days_stay=$5,
         bedding=$6, owes=$7, updated_by=$8, updated_at=NOW(),
         price=$10, paid=$11, amount_paid=$12, paid_at=$13, paid_by=$14, paid_via=$15, receipts=$16 WHERE id=$9 RETURNING *`,
      [b.status, b.checkIn || null, b.checkOut || null, b.estCheckOut || null, b.daysStay, JSON.stringify(b.bedding), JSON.stringify(b.owes), user.email, before.id, ...payment(b)]);
    const after = toBooking(rows[0]);
    await audit(db, event, user.email, step, 'bookings', before.id, before, after);
    moved.push(after);
  }
  return moved[0];
});
export const checkIn = move('check_in');
export const checkOut = move('check_out');
export const cancel = move('cancel');
export const pay = move('take_payment');
export const beddingBack = move('bedding_back');

export async function bedding(event: string): Promise<BeddingState> {
  const [came, { rows }] = await Promise.all([
    getPool().query('SELECT * FROM bedding_lots WHERE event_id = $1 ORDER BY date, created_at', [event]),
    getPool().query(
      `SELECT * FROM bookings WHERE event_id = $1 AND ${LIVE} AND (status = 'Checked In' OR owes <> '{}')
       ORDER BY check_out DESC NULLS LAST, booking_id`, [event]),
  ]);
  const all = rows.map(toBooking);
  const lots = came.rows.map(toLot);
  return {
    lots, stock: stockOf(lots), out: addUp(all.filter(b => b.status === 'Checked In').map(b => b.bedding)), missing: addUp(all.map(b => b.owes)),
    guests: all.filter(b => beddingCount(b.owes) > 0),
  };
}

async function findLot(db: Db, event: string, id: string) {
  const { rows } = await db.query('SELECT * FROM bedding_lots WHERE id = $1 AND event_id = $2 FOR UPDATE', [id, event]);
  if (!rows.length) throw new HttpError(404, 'That stock is no longer in the list');
  return toLot(rows[0]);
}
/** What the activity list calls it */
const named = (lot: BeddingLot, kinds: string[]) => ({ ...lot, name: beddingText(lot.items, kinds) });

export const addLot = (user: User, event: string, body: Body) => tx(async db => {
  const { beddingKinds: kinds } = await heldSettings(db, event);
  const l = checkLot(body, kinds);
  const { rows } = await db.query(
    'INSERT INTO bedding_lots (event_id, date, items, note, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [event, l.date, JSON.stringify(l.items), l.note, user.email]);
  const lot = toLot(rows[0]);
  await audit(db, event, user.email, 'add_bedding', 'bedding', lot.id, null, named(lot, kinds));
  return lot;
});
export const changeLot = (user: User, event: string, id: string, body: Body) => tx(async db => {
  const { beddingKinds: kinds } = await heldSettings(db, event);
  const before = await findLot(db, event, id);
  const l = checkLot(body, kinds, before);
  const { rows } = await db.query('UPDATE bedding_lots SET date=$1, items=$2, note=$3 WHERE id=$4 RETURNING *', [l.date, JSON.stringify(l.items), l.note, id]);
  const lot = toLot(rows[0]);
  await audit(db, event, user.email, 'update_bedding', 'bedding', id, named(before, kinds), named(lot, kinds));
  return lot;
});
export const removeLot = (user: User, event: string, id: string) => tx(async db => {
  const before = await findLot(db, event, id);
  await db.query('DELETE FROM bedding_lots WHERE id = $1', [id]);
  await audit(db, event, user.email, 'delete_bedding', 'bedding', id, named(before, (await settings(event, db)).beddingKinds), null);
  return { success: true };
});

/** Guests who are in the room and haven't paid owe its new price. */
export const repriceRoom = (db: Db, event: string, room: Room) => db.query(
  `UPDATE bookings SET price = $3 WHERE event_id = $1 AND room_no = $2 AND ${ACTIVE} AND NOT paid AND amount_paid = 0 AND price <> $3`, [event, room.number, room.price]);

export async function remove(user: User, event: string, id: string) {
  return tx(async db => {
    const before = await lockBooking(db, event, id);
    await db.query('UPDATE bookings SET deleted_at = NOW(), updated_by = $1, updated_at = NOW() WHERE id = $2', [user.email, id]);
    await audit(db, event, user.email, 'delete_booking', 'bookings', id, before, null);
    return { success: true };
  });
}

// ── Searching ─────────────────────────────────────────────────────────────────
const like = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;

function where(event: string, query: Query) {
  const f = bookingFilters(query);
  const parts = ['event_id = $1', LIVE];
  const params: unknown[] = [event];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    parts.push(sql.replaceAll('?', `$${params.length}`));
  };
  if (f.room) add('LOWER(room_no) = LOWER(?)', f.room);
  if (f.roomType) add('room_no IN (SELECT number FROM rooms WHERE event_id = $1 AND type = ?)', f.roomType);
  if (f.q) add('(guest_name ILIKE ? OR contact ILIKE ? OR city ILIKE ?)', like(f.q));
  if (f.city) add('LOWER(city) = LOWER(?)', f.city);
  if (f.status) add('status = ?', f.status);
  if (f.gender) add('gender = ?', f.gender);
  if (f.badge) add('badge = ?', f.badge);
  if (f.bookingType) add('booking_type = ?', f.bookingType);
  if (f.from) add('COALESCE(check_in, est_check_in) >= ?', f.from);
  if (f.to) add('COALESCE(check_in, est_check_in) <= ?', f.to);
  if (f.payment) parts.push(f.payment === 'paid' ? 'paid' : f.payment === 'part' ? `${OWES} AND amount_paid > 0` : OWES);
  return { sql: parts.join(' AND '), params };
}

export async function search(event: string, query: Query): Promise<Page<Booking>> {
  const { page, pageSize, offset } = paging(query);
  const { sql, params } = where(event, query);
  const n = params.length;
  const [counted, found] = await Promise.all([
    getPool().query(`SELECT COUNT(*)::int AS n FROM bookings WHERE ${sql}`, params),
    getPool().query(
      `SELECT * FROM bookings WHERE ${sql}
       ORDER BY COALESCE(check_in, est_check_in) DESC NULLS LAST, booking_id DESC LIMIT $${n + 1} OFFSET $${n + 2}`,
      [...params, pageSize, offset]),
  ]);
  const total = counted.rows[0].n;
  return { data: found.rows.map(toBooking), total, page, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function choices(event: string) {
  const { rows } = await getPool().query(`SELECT DISTINCT city, room_no FROM bookings WHERE event_id = $1 AND ${LIVE} ORDER BY city, room_no`, [event]);
  return guestChoices(rows.map(r => r.city), rows.map(r => r.room_no));
}

export async function report(event: string, query: Query) {
  const range = reportRange(query);
  const [found, rooms] = await Promise.all([
    getPool().query(
      `SELECT * FROM bookings WHERE event_id = $3 AND ${LIVE} AND (
         status = 'Reserved'
         OR (status IN ('Checked In','Checked Out') AND check_in BETWEEN $1 AND $2)
         OR (status = 'Checked Out' AND check_out BETWEEN $1 AND $2)
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(receipts) x WHERE NULLIF(x->>'date', '')::date BETWEEN $1 AND $2)
         OR (${OWES}))`,
      [range.from, range.to, event]),
    getPool().query('SELECT number, dorm_name FROM rooms WHERE event_id = $1', [event]),
  ]);
  return buildReport(found.rows.map(toBooking), new Map(rooms.rows.map(r => [r.number, r.dorm_name])), range);
}
