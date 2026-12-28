// The settings of an event. The lists hold what rooms, tickets and bookings can choose from.
import { changeList, checkSetting, checkUnused, DEFAULT_SETTINGS, isOneSetting, noUses, type ListChange, type UsedBy, type Uses } from '../shared/rules.js';
import type { Settings, User } from '../shared/types.js';
import { audit, getPool, tx, type Db } from './db.js';

export async function settings(event: string, db: Pick<Db, 'query'> = getPool()): Promise<Settings> {
  const { rows } = await db.query('SELECT key, value FROM settings WHERE event_id = $1', [event]);
  const stored: Partial<Settings> = Object.fromEntries(rows.map(r => [r.key, r.value]));
  // A form saved before it could ask something new lacks that part
  return { ...DEFAULT_SETTINGS, ...stored, form: { ...DEFAULT_SETTINGS.form, ...stored.form } };
}

/**
 * The settings, for saving something that uses a list. They can't change until that is saved, so
 * nothing is left with a name that was just removed. Comes first in its transaction, before any other lock.
 */
export async function heldSettings(db: Db, event: string): Promise<Settings> {
  await db.query('SELECT 1 FROM events WHERE id = $1 FOR SHARE', [event]);
  return settings(event, db);
}

export async function uses(event: string, db: Pick<Db, 'query'> = getPool()): Promise<Uses> {
  const { rows } = await db.query(`
    SELECT 'roomTypes' AS list, type AS name, 'room' AS used_by, COUNT(*)::int AS n FROM rooms WHERE event_id = $1 GROUP BY type
    UNION ALL SELECT 'maintCategories', category, 'ticket', COUNT(*)::int FROM maintenance_tickets WHERE event_id = $1 GROUP BY category
    UNION ALL SELECT 'badges', badge, 'booking', COUNT(*)::int FROM bookings WHERE event_id = $1 AND deleted_at IS NULL AND badge <> '' GROUP BY badge
    UNION ALL SELECT 'beddingKinds', kind, 'booking', COUNT(*)::int FROM bookings, jsonb_object_keys(COALESCE(bedding, '{}') || COALESCE(owes, '{}')) kind
      WHERE event_id = $1 AND deleted_at IS NULL GROUP BY kind
    UNION ALL SELECT 'beddingKinds', kind, 'lot', COUNT(*)::int FROM bedding_lots, jsonb_object_keys(items) kind WHERE event_id = $1 GROUP BY kind`, [event]);
  const found = noUses();
  for (const r of rows as { list: keyof Uses; name: string; used_by: UsedBy; n: number }[]) (found[r.list][r.name] ??= {})[r.used_by] = r.n;
  return found;
}

const newKind = (column: string) => `${column} = CASE WHEN ${column} ? $2
  THEN (${column} - $2) || jsonb_build_object($3::text, (${column}->>$2)::int + COALESCE((${column}->>$3)::int, 0)) ELSE ${column} END`;

/** What holds the old name gets the new one. */
const RENAME: Record<ListChange['key'], string[]> = {
  roomTypes: ['UPDATE rooms SET type = $3 WHERE event_id = $1 AND type = $2', 'UPDATE requests SET room_type = $3 WHERE event_id = $1 AND room_type = $2'],
  maintCategories: ['UPDATE maintenance_tickets SET category = $3 WHERE event_id = $1 AND category = $2'],
  badges: ['UPDATE bookings SET badge = $3 WHERE event_id = $1 AND badge = $2'],
  beddingKinds: [
    `UPDATE bookings SET ${newKind('bedding')}, ${newKind('owes')} WHERE event_id = $1 AND (bedding ? $2 OR owes ? $2)`,
    `UPDATE bedding_lots SET ${newKind('items')} WHERE event_id = $1 AND items ? $2`,
  ],
};

const store = (db: Pick<Db, 'query'>, event: string, key: string, value: unknown) => db.query(
  `INSERT INTO settings (event_id, key, value) VALUES ($1, $2, $3)
   ON CONFLICT (event_id, key) DO UPDATE SET value = $3, updated_at = NOW()`, [event, key, JSON.stringify(value)]);
/** Several settings at once, for a new event or one that is copied into */
export async function storeAll(db: Db, event: string, values: Partial<Settings>) {
  for (const [key, value] of Object.entries(values)) await store(db, event, key, value);
}

export async function save(user: User, event: string, body: Record<string, unknown>) {
  if (isOneSetting(body.key)) {
    const { key, value } = checkSetting(body, user.role);
    await store(getPool(), event, key, value);
    await audit(getPool(), event, user.email, 'update_settings', 'settings', key, null, value);
    return { key, value };
  }
  return tx(async db => {
    // Whoever is saving something with the old list finishes first, and others wait
    await db.query('SELECT 1 FROM events WHERE id = $1 FOR NO KEY UPDATE', [event]);
    const change = changeList(body, await settings(event, db));
    if (change.step === 'remove') checkUnused(change, await uses(event, db));
    if (change.step === 'rename') for (const sql of RENAME[change.key]) await db.query(sql, [event, change.name, change.to]);
    await store(db, event, change.key, change.list);
    await audit(db, event, user.email, `${change.step}_option`, 'settings', change.key, null, { name: change.step === 'rename' ? `${change.name} → ${change.to}` : change.name });
    return { key: change.key, value: change.list };
  });
}
