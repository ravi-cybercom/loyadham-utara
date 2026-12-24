// npm run seed
// Fills an empty database with made-up rooms and guests. It never deletes
// anything, and stops when the database already has rooms or bookings.
import 'dotenv/config';
import { sampleData } from '../shared/sample.js';
import { closePool, prepareDatabase, tx } from './db.js';

await prepareDatabase();
const { rooms, bookings, tickets, staff } = sampleData();
await tx(async db => {
  const { rows } = await db.query('SELECT EXISTS (SELECT 1 FROM rooms) OR EXISTS (SELECT 1 FROM bookings) AS used');
  if (rows[0].used) throw new Error('This database already has rooms or bookings, so nothing was added.');
  for (const r of rooms) {
    await db.query('INSERT INTO rooms (number, dorm_name, type, floor, capacity, status, description) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [r.number, r.dormName, r.type, r.floor, r.capacity, r.active ? 'Available' : 'Maintenance', r.description]);
  }
  for (const b of bookings) {
    await db.query(
      `INSERT INTO bookings (room_no, room_id, guest_name, gender, age_category, contact, city, check_in, check_out, est_check_in,
         est_check_out, days_stay, status, booking_type, pillow, blanket, mattress, notes, created_by)
       VALUES ($1,(SELECT id FROM rooms WHERE number=$1),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'sample data')`,
      [b.roomNo, b.guestName, b.gender, b.ageCategory, b.contact, b.city, b.checkIn || null, b.checkOut || null,
        b.estCheckIn || null, b.estCheckOut || null, b.daysStay, b.status, b.bookingType, b.pillow, b.blanket, b.mattress, b.notes]);
  }
  for (const t of tickets) {
    await db.query(
      `INSERT INTO maintenance_tickets (date_reported, room_no, category, description, priority, reported_by, assigned_to, status, start_date, end_date, comments)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [t.dateReported, t.roomNo, t.category, t.description, t.priority, t.reportedBy, t.assignedTo, t.status, t.startDate || null, t.endDate || null, t.comments]);
  }
  for (const s of staff) {
    await db.query('INSERT INTO staff (name, role, department, email, phone, shift, status, join_date) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [s.name, s.role, s.department, s.email, s.phone, s.shift, s.status, s.joinDate]);
  }
}).finally(closePool);
console.log(`Added ${rooms.length} rooms, ${bookings.length} bookings, ${tickets.length} tickets and ${staff.length} staff.`);
