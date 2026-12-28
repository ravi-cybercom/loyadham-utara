// Everything in one event, for the Excel file an Owner keeps.
import { HttpError, sortRooms, sortTickets } from '../shared/rules.js';
import type { Backup, User } from '../shared/types.js';
import { audit, getPool, toBooking, toLot, toRequest, toRoom, toStaff, toTicket, tx } from './db.js';
import { toEvent } from './events.js';
import { settings } from './settings.js';

/** Everything, noted as backed up now, so that Today knows when the next one is due. */
export async function backup(user: User, id: string): Promise<Backup> {
  const at = new Date();
  const all = await read(id);
  await getPool().query('UPDATE events SET backup_at = $2 WHERE id = $1', [id, at]);
  await audit(getPool(), id, user.email, 'backup_event', 'events', id, null, { name: all.event.name });
  return all;
}

const read = (id: string): Promise<Backup> => tx(async db => {
  // One moment for all of the lists, also while the desks go on working
  await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
  const { rows: [event] } = await db.query('SELECT * FROM events WHERE id::text = $1', [id]);
  if (!event) throw new HttpError(404, 'That event no longer exists');
  const all = async (sql: string) => (await db.query(sql, [id])).rows;
  return {
    event: toEvent(event),
    rooms: sortRooms((await all('SELECT * FROM rooms WHERE event_id = $1')).map(toRoom)),
    bookings: (await all('SELECT * FROM bookings WHERE event_id = $1 AND deleted_at IS NULL ORDER BY booking_id')).map(toBooking),
    tickets: sortTickets((await all('SELECT * FROM maintenance_tickets WHERE event_id = $1')).map(toTicket)),
    lots: (await all('SELECT * FROM bedding_lots WHERE event_id = $1 ORDER BY date, created_at')).map(toLot),
    staff: (await all('SELECT * FROM staff WHERE event_id = $1 ORDER BY LOWER(name)')).map(toStaff),
    requests: (await all('SELECT * FROM requests WHERE event_id = $1 ORDER BY created_at')).map(toRequest),
    users: (await all('SELECT u.name, u.email, m.role, m.permissions FROM event_users m JOIN users u ON u.id = m.user_id WHERE m.event_id = $1 ORDER BY LOWER(u.name)'))
      .map(({ name, email, role, permissions }) => ({ name, email, role, permissions })),
    settings: await settings(id, db),
    names: Object.fromEntries((await db.query(`SELECT email, name FROM users WHERE name <> ''`)).rows.map(r => [r.email, r.name])),
  };
});
