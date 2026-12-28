// A database from before there were events must keep everything, inside a first event.
import type { User } from '../shared/types.js';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
let close = async () => {};
afterAll(() => close());

it.skipIf(!url)('moves an older database into its first event, once', async () => {
  const admin = new pg.Client(url);
  await admin.connect();
  await admin.query('DROP DATABASE IF EXISTS utara_upgrade_test WITH (FORCE)');
  await admin.query('CREATE DATABASE utara_upgrade_test');
  await admin.end();
  process.env.DATABASE_URL = url!.replace(/\/[^/?]+(\?|$)/, '/utara_upgrade_test$1');

  const old = new pg.Client(process.env.DATABASE_URL);
  await old.connect();
  await old.query(readFileSync('tests/before-events.sql', 'utf8'));
  await old.query(`
    SET search_path = public;
    INSERT INTO users (email, password_hash, name, role, permissions) VALUES
      ('o@example.org', 'x', 'Owner', 'Owner', '{}'), ('e@example.org', 'x', 'Editor', 'Editor', '{"rooms": true, "history": false, "bookings": true}');
    INSERT INTO rooms (number, capacity) VALUES ('A-1', 2), ('A-2', 2);
    INSERT INTO bookings (room_no, guest_name, contact, check_in, est_check_out, status) VALUES ('A-1', 'Asha', '+91 98765-43210', '2026-01-10', '2026-01-14', 'Checked In');
    INSERT INTO staff (name, phone) VALUES ('Helper', '12 34');
    INSERT INTO maintenance_tickets (room_no, description) VALUES ('A-1', 'Fan');
    INSERT INTO settings (key, value) VALUES ('roomTypes', '["Tent"]'), ('testData', '{"rooms": []}');
    INSERT INTO audit_logs (user_email, action) VALUES ('o@example.org', 'create_room');`);
  await old.end();

  const db = await import('../server/db.js');
  const events = await import('../server/events.js');
  const settings = await import('../server/settings.js');
  const bookings = await import('../server/bookings.js');
  close = db.closePool;
  await db.prepareDatabase();
  // A payment from before every receipt was kept
  await db.getPool().query(`UPDATE bookings SET price = 500, paid = true, amount_paid = 400, paid_at = '2026-01-10', paid_via = 'UPI', paid_by = 'o@example.org'`);
  // Bedding from before it came in lots
  await db.getPool().query(`INSERT INTO settings (event_id, key, value, updated_at) SELECT id, 'bedding', '{"mattress": 100, "pillow": 0, "blanket": 7}', '2026-01-09T20:00:00Z' FROM events`);
  // … and from before each event had kinds of its own
  await db.getPool().query('UPDATE bookings SET mattress = 2, owes_pillow = 1, bedding = NULL, owes = NULL');
  await db.getPool().query(`WITH e AS (INSERT INTO events (name, place, start_date, end_date) VALUES ('Without', '', '2026-02-01', '2026-02-02') RETURNING id) INSERT INTO settings (event_id, key, value) SELECT id, 'beddingKinds', '[]' FROM e`);
  await db.closePool();
  await db.prepareDatabase(); // the next start of the server changes nothing

  const list = await events.list({ id: '', role: 'Owner' } as User);
  const without = list.findIndex(e => e.name === 'Without');
  expect((await settings.settings(list.splice(without, 1)[0].id)).beddingKinds).toEqual([]);
  expect(list).toEqual([expect.objectContaining({ name: 'Test event', place: 'Loyadham', startDate: '2026-01-10', rooms: 2, bookings: 1, staying: 1, people: 1 })]);
  const { id } = list[0];
  expect((await settings.settings(id)).roomTypes).toEqual(['Tent']);
  expect((await bookings.active(id))[0]).toMatchObject({ guestName: 'Asha', contact: '9876543210', paid: true, amountPaid: 400, receipts: [{ date: '2026-01-10', amount: 400, via: 'UPI', by: 'o@example.org' }] });
  expect((await db.getPool().query('SELECT phone FROM staff')).rows).toEqual([{ phone: '12 34' }]); // too short to put right
  expect((await bookings.active(id))[0]).toMatchObject({ bedding: { Mattress: 2 }, owes: { Pillow: 1 } });
  expect((await settings.settings(id)).beddingKinds).toEqual(['Mattress', 'Pillow', 'Blanket']);
  const { lots, stock } = await bookings.bedding(id);
  expect(stock).toEqual({ Mattress: 100, Blanket: 7 });
  expect(lots).toEqual([expect.objectContaining({ date: '2026-01-10', items: { Mattress: 100, Blanket: 7 } })]);
  expect(await settings.settings(id)).not.toHaveProperty('bedding');
  const editor = (await events.accounts()).find(a => a.email === 'e@example.org')!;
  expect(editor.events).toEqual([expect.objectContaining({ id, role: 'Editor', permissions: { rooms: true, history: false, bookings: true, requests: true, staff: true } })]);
  for (const table of ['staff', 'maintenance_tickets', 'audit_logs']) {
    expect((await db.getPool().query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE event_id = $1`, [id])).rows[0].n, table).toBe(1);
  }
}, 30_000);
