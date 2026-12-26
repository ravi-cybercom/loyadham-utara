// npm run seed
// Adds an event called "Test event" with made-up rooms and guests. To take it
// away again, delete the event on the Events page.
import 'dotenv/config';
import { SAMPLE_EVENT, sampleData } from '../shared/sample.js';
import { closePool, prepareDatabase, tx } from './db.js';

await prepareDatabase();
const { rooms, bookings, tickets, staff, lots, beddingKinds } = sampleData();
await tx(async db => {
  const e = SAMPLE_EVENT();
  const { rows: [event] } = await db.query(
    'INSERT INTO events (name, place, start_date, end_date) VALUES ($1,$2,$3,$4) RETURNING id', [e.name, e.place, e.startDate, e.endDate]);
  await db.query(`INSERT INTO settings (event_id, key, value) VALUES ($1, 'beddingKinds', $2)`, [event.id, JSON.stringify(beddingKinds)]);
  for (const l of lots) {
    await db.query(`INSERT INTO bedding_lots (event_id, date, items, note, created_by) VALUES ($1,$2,$3,$4,'test data')`, [event.id, l.date, JSON.stringify(l.items), l.note]);
  }
  for (const r of rooms) {
    await db.query(
      'INSERT INTO rooms (number, dorm_name, type, floor, capacity, status, description, event_id, price, for_gender) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [r.number, r.dormName, r.type, r.floor, r.capacity, r.active ? 'Available' : 'Maintenance', r.description, event.id, r.price, r.forGender]);
  }
  for (const b of bookings) {
    await db.query(
      `INSERT INTO bookings (room_no, room_id, guest_name, gender, age_category, contact, city, check_in, check_out, est_check_in,
         est_check_out, days_stay, status, booking_type, bedding, notes, created_by, event_id, price, paid, amount_paid, paid_at, paid_by, paid_via,
         owes, receipts)
       VALUES ($1,(SELECT id FROM rooms WHERE event_id=$16 AND number=$1),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'test data',$16,$17,$18,$19,$20,$21,$22,$23,$24)`,
      [b.roomNo, b.guestName, b.gender, b.ageCategory, b.contact, b.city, b.checkIn || null, b.checkOut || null,
        b.estCheckIn || null, b.estCheckOut || null, b.daysStay, b.status, b.bookingType, JSON.stringify(b.bedding), b.notes, event.id,
        b.price, b.paid, b.amountPaid, b.paidAt || null, b.paidBy, b.paidVia, JSON.stringify(b.owes ?? {}), JSON.stringify(b.receipts)]);
  }
  for (const t of tickets) {
    await db.query(
      `INSERT INTO maintenance_tickets (date_reported, room_no, category, description, priority, reported_by, assigned_to, status, start_date, end_date, comments, event_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [t.dateReported, t.roomNo, t.category, t.description, t.priority, t.reportedBy, t.assignedTo, t.status, t.startDate || null, t.endDate || null, t.comments, event.id]);
  }
  for (const s of staff) {
    await db.query(
      'INSERT INTO staff (name, role, department, email, phone, shift, status, join_date, event_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [s.name, s.role, s.department, s.email, s.phone, s.shift, s.status, s.joinDate, event.id]);
  }
}).finally(closePool);
console.log(`Added ${rooms.length} rooms, ${bookings.length} bookings, ${tickets.length} tickets and ${staff.length} staff.`);
