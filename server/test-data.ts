// Made-up rooms, guests, tickets and staff for trying the site out. What was added is
// remembered, so removing it never touches anything a person entered.
import { sampleData } from '../shared/sample.js';
import { tx } from './db.js';

const KEY = 'testData';
const TABLES = ['bookings', 'maintenance_tickets', 'staff', 'rooms'] as const;
type Added = Record<(typeof TABLES)[number], string[]>;

export const addTestData = () => tx(async db => {
  const { rooms, bookings, tickets, staff } = sampleData();
  if ((await db.query('SELECT 1 FROM settings WHERE key = $1', [KEY])).rows.length) throw new Error('The test data is there already, so nothing was added.');
  const clash = await db.query('SELECT 1 FROM rooms WHERE number = ANY($1) LIMIT 1', [rooms.map(r => r.number)]);
  if (clash.rows.length) throw new Error('You already have rooms with the same numbers as the test rooms, so nothing was added.');

  const added: Added = { bookings: [], maintenance_tickets: [], staff: [], rooms: [] };
  const add = async (table: keyof Added, sql: string, values: unknown[]) => {
    added[table].push((await db.query(`${sql} RETURNING id`, values)).rows[0].id);
  };
  for (const r of rooms) {
    await add('rooms', 'INSERT INTO rooms (number, dorm_name, type, floor, capacity, status, description) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [r.number, r.dormName, r.type, r.floor, r.capacity, r.active ? 'Available' : 'Maintenance', r.description]);
  }
  for (const b of bookings) {
    await add('bookings',
      `INSERT INTO bookings (room_no, room_id, guest_name, gender, age_category, contact, city, check_in, check_out, est_check_in,
         est_check_out, days_stay, status, booking_type, pillow, blanket, mattress, notes, created_by)
       VALUES ($1,(SELECT id FROM rooms WHERE number=$1),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'test data')`,
      [b.roomNo, b.guestName, b.gender, b.ageCategory, b.contact, b.city, b.checkIn || null, b.checkOut || null,
        b.estCheckIn || null, b.estCheckOut || null, b.daysStay, b.status, b.bookingType, b.pillow, b.blanket, b.mattress, b.notes]);
  }
  for (const t of tickets) {
    await add('maintenance_tickets',
      `INSERT INTO maintenance_tickets (date_reported, room_no, category, description, priority, reported_by, assigned_to, status, start_date, end_date, comments)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [t.dateReported, t.roomNo, t.category, t.description, t.priority, t.reportedBy, t.assignedTo, t.status, t.startDate || null, t.endDate || null, t.comments]);
  }
  for (const s of staff) {
    await add('staff', 'INSERT INTO staff (name, role, department, email, phone, shift, status, join_date) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [s.name, s.role, s.department, s.email, s.phone, s.shift, s.status, s.joinDate]);
  }
  await db.query('INSERT INTO settings (key, value) VALUES ($1, $2)', [KEY, JSON.stringify(added)]);
  return `Added ${rooms.length} rooms, ${bookings.length} bookings, ${tickets.length} tickets and ${staff.length} staff.`;
});

export const removeTestData = () => tx(async db => {
  const { rows } = await db.query('DELETE FROM settings WHERE key = $1 RETURNING value', [KEY]);
  if (!rows.length) return 'There is no test data to remove.';
  const added = rows[0].value as Added;
  const counts: string[] = [];
  for (const table of TABLES) {
    // A test room stays while it holds a booking that someone entered by hand
    const keep = table === 'rooms' ? 'AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.room_no = t.number AND b.deleted_at IS NULL)' : '';
    const { rowCount } = await db.query(`DELETE FROM ${table} t WHERE id = ANY($1::uuid[]) ${keep}`, [added[table]]);
    counts.push(`${rowCount} ${table.replace('maintenance_', '')}`);
  }
  const kept = await db.query('SELECT COUNT(*)::int AS n FROM rooms WHERE id = ANY($1::uuid[])', [added.rooms]);
  return `Removed ${counts.join(', ')}.${kept.rows[0].n ? ` Kept ${kept.rows[0].n} rooms that hold bookings entered by hand.` : ''}`;
});
