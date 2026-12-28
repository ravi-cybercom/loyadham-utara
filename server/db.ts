import pg from 'pg';
import { permissionSet } from '../shared/access.js';
import type { BeddingLot, Booking, GuestRequest, Room, RoomWithCounts, StaffMember, Ticket, User } from '../shared/types.js';

// Dates stay plain YYYY-MM-DD text; turning them into Date objects shifts days.
pg.types.setTypeParser(1082, value => value);

export type Db = pg.Pool | pg.PoolClient;
export type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

let pool: pg.Pool | undefined;

export function getPool(): pg.Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('Set DATABASE_URL to your PostgreSQL connection string');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString);
    pool = new pg.Pool({
      connectionString,
      ssl: local ? undefined : true,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on('error', e => console.error('[db]', e.message));
  }
  return pool;
}

export async function closePool() {
  await pool?.end();
  pool = undefined;
  ready = undefined;
}

export async function tx<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// ── Tables ────────────────────────────────────────────────────────────────────
// Only ever adds to an existing database; it never drops a table or a row.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    place TEXT NOT NULL DEFAULT '',
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'Viewer' CHECK (role IN ('Owner','Editor','Viewer')),
    permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
    force_change_pw BOOLEAN NOT NULL DEFAULT true,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- What someone who isn't an Owner may do in one event
  CREATE TABLE IF NOT EXISTS event_users (
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'Viewer' CHECK (role IN ('Editor','Viewer')),
    permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
    PRIMARY KEY (event_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    number TEXT NOT NULL UNIQUE,
    dorm_name TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'General',
    floor INTEGER NOT NULL DEFAULT 1,
    capacity INTEGER NOT NULL DEFAULT 2,
    status TEXT NOT NULL DEFAULT 'Available',
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE rooms ADD COLUMN IF NOT EXISTS dorm_name TEXT NOT NULL DEFAULT '';
  -- Room types come from Settings, so the old fixed list must not block new ones
  ALTER TABLE rooms DROP CONSTRAINT IF EXISTS rooms_type_check;

  CREATE SEQUENCE IF NOT EXISTS booking_id_seq START 10001;

  CREATE TABLE IF NOT EXISTS bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id INTEGER UNIQUE DEFAULT nextval('booking_id_seq'),
    room_no TEXT NOT NULL DEFAULT '',
    room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
    guest_name TEXT NOT NULL,
    gender TEXT NOT NULL DEFAULT 'Male',
    age_category TEXT NOT NULL DEFAULT 'Adult',
    contact TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    check_in DATE,
    check_out DATE,
    est_check_in DATE,
    est_check_out DATE,
    days_stay INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Reserved' CHECK (status IN ('Checked In','Reserved','Checked Out','Cancelled')),
    booking_type TEXT NOT NULL DEFAULT 'Walk-In',
    pillow INTEGER NOT NULL DEFAULT 0,
    blanket INTEGER NOT NULL DEFAULT 0,
    mattress INTEGER NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE bookings ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

  -- Whole rupees. A booking keeps the price it was made at.
  ALTER TABLE rooms ADD COLUMN IF NOT EXISTS price INTEGER NOT NULL DEFAULT 0;
  -- '' anyone, 'Male' only men, 'Female' only women
  ALTER TABLE rooms ADD COLUMN IF NOT EXISTS for_gender TEXT NOT NULL DEFAULT '';
  ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS price INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS paid BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS amount_paid INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS paid_at DATE,
    ADD COLUMN IF NOT EXISTS paid_by TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS paid_via TEXT NOT NULL DEFAULT '',
    -- each time money came in: date, amount, via, by
    ADD COLUMN IF NOT EXISTS receipts JSONB NOT NULL DEFAULT '[]',
    -- the same for everyone who booked on one form
    ADD COLUMN IF NOT EXISTS family_id UUID,
    -- bedding a guest left without giving back
    ADD COLUMN IF NOT EXISTS owes_mattress INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS owes_pillow INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS owes_blanket INTEGER NOT NULL DEFAULT 0;
  -- How many of each kind of bedding, by its name. The columns with a kind in their name were there before
  -- each event had kinds of its own; they are no longer used
  ALTER TABLE bookings ADD COLUMN IF NOT EXISTS bedding JSONB, ADD COLUMN IF NOT EXISTS owes JSONB;
  ALTER TABLE bookings ADD COLUMN IF NOT EXISTS badge TEXT NOT NULL DEFAULT '';
  -- Payments from before there were receipts were all taken in one go
  UPDATE bookings SET receipts = jsonb_build_array(jsonb_build_object('date', COALESCE(paid_at::text, ''), 'amount', amount_paid, 'via', paid_via, 'by', paid_by))
    WHERE paid AND receipts = '[]'::jsonb;
  CREATE INDEX IF NOT EXISTS idx_bookings_family ON bookings(family_id) WHERE family_id IS NOT NULL;

  -- The public page for asking for a room: off until an Owner turns it on
  ALTER TABLE events
    ADD COLUMN IF NOT EXISTS request_token TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS request_open BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS backup_at TIMESTAMPTZ;
  CREATE TABLE IF NOT EXISTS requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    people JSONB NOT NULL,
    contact TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT '',
    arrive DATE NOT NULL,
    leave DATE,
    room_type TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New','Approved','Refused')),
    room_no TEXT NOT NULL DEFAULT '',
    handled_by TEXT NOT NULL DEFAULT '',
    sender TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE requests ADD COLUMN IF NOT EXISTS answers JSONB NOT NULL DEFAULT '[]';
  CREATE INDEX IF NOT EXISTS idx_requests_event ON requests(event_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS staff (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL DEFAULT 'Front Office',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    shift TEXT NOT NULL DEFAULT 'Morning',
    status TEXT NOT NULL DEFAULT 'Active',
    join_date TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  -- Bedding as it came in, a lot at a time
  CREATE TABLE IF NOT EXISTS bedding_lots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    mattress INTEGER NOT NULL DEFAULT 0,
    pillow INTEGER NOT NULL DEFAULT 0,
    blanket INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  ALTER TABLE bedding_lots ADD COLUMN IF NOT EXISTS items JSONB;
  CREATE INDEX IF NOT EXISTS idx_bedding_event ON bedding_lots(event_id, date);

  CREATE TABLE IF NOT EXISTS maintenance_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date_reported DATE NOT NULL DEFAULT CURRENT_DATE,
    room_no TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Other',
    description TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'Medium',
    reported_by TEXT NOT NULL DEFAULT '',
    assigned_to TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Reported',
    start_date DATE,
    end_date DATE,
    comments TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS error_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    user_email TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    stack TEXT NOT NULL DEFAULT '',
    browser TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    user_email TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL DEFAULT '',
    entity TEXT NOT NULL DEFAULT '',
    entity_id TEXT NOT NULL DEFAULT '',
    before_json JSONB,
    after_json JSONB
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT 'null'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_bookings_active ON bookings(room_no) WHERE deleted_at IS NULL AND status IN ('Checked In','Reserved');
  CREATE INDEX IF NOT EXISTS idx_bookings_check_in ON bookings(check_in DESC);
  CREATE INDEX IF NOT EXISTS idx_bookings_check_out ON bookings(check_out DESC);
  CREATE INDEX IF NOT EXISTS idx_maint_room ON maintenance_tickets(room_no);
  CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(timestamp DESC);

  -- Phone numbers are ten digits: +91, a leading 0, spaces and dashes go
  UPDATE bookings SET contact = RIGHT(REGEXP_REPLACE(contact, '\\D', '', 'g'), 10)
    WHERE contact !~ '^\\d{10}$' AND REGEXP_REPLACE(contact, '\\D', '', 'g') ~ '^(91|0)?\\d{10}$';
  UPDATE requests SET contact = RIGHT(REGEXP_REPLACE(contact, '\\D', '', 'g'), 10)
    WHERE contact !~ '^\\d{10}$' AND REGEXP_REPLACE(contact, '\\D', '', 'g') ~ '^(91|0)?\\d{10}$';
  UPDATE staff SET phone = RIGHT(REGEXP_REPLACE(phone, '\\D', '', 'g'), 10)
    WHERE phone !~ '^\\d{10}$' AND REGEXP_REPLACE(phone, '\\D', '', 'g') ~ '^(91|0)?\\d{10}$';
`;

// Only this server may read the tables. Neon's Data API, if someone turns it on, gives
// every signed-in visitor its "authenticated" role; with row security on and no policy,
// that role sees nothing. The server owns the tables, so it isn't affected.
const LOCK = `
  DO $$ DECLARE t text; BEGIN
    FOR t IN SELECT c.relname FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND NOT c.relrowsecurity
        AND pg_get_userbyid(c.relowner) = current_user
    LOOP EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t); END LOOP;
  END $$;
`;

/**
 * Runs once in the life of a database: every row gets an event. Data from before
 * there were events goes into a first one, with its people and their rights.
 */
async function addEvents(db: pg.PoolClient) {
  const { rows: done } = await db.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'rooms' AND column_name = 'event_id'`);
  if (done.length) return;
  const tables = ['rooms', 'bookings', 'staff', 'maintenance_tickets', 'audit_logs', 'settings'];
  for (const t of tables) await db.query(`ALTER TABLE ${t} ADD COLUMN event_id UUID REFERENCES events(id) ON DELETE CASCADE`);

  const { rows: [old] } = await db.query(`SELECT
    (SELECT COUNT(*) FROM rooms) + (SELECT COUNT(*) FROM bookings) + (SELECT COUNT(*) FROM staff)
      + (SELECT COUNT(*) FROM maintenance_tickets) + (SELECT COUNT(*) FROM users WHERE role <> 'Owner') > 0 AS used,
    EXISTS (SELECT 1 FROM settings WHERE key = 'testData') AS test`);
  if (old.used) {
    const { rows: [event] } = await db.query(
      `INSERT INTO events (name, place, start_date, end_date)
       SELECT $1, 'Loyadham', LEAST(MIN(check_in), MIN(est_check_in), CURRENT_DATE),
         GREATEST(MAX(check_out), MAX(est_check_out), MAX(est_check_in), CURRENT_DATE) FROM bookings WHERE deleted_at IS NULL
       RETURNING id`, [old.test ? 'Test event' : 'First event']);
    for (const t of tables) await db.query(`UPDATE ${t} SET event_id = $1`, [event.id]);
    await db.query(
      `INSERT INTO event_users (event_id, user_id, role, permissions)
       SELECT $1, id, role, permissions FROM users WHERE role <> 'Owner'`, [event.id]);
  }
  await db.query(`
    DELETE FROM settings WHERE event_id IS NULL OR key NOT IN ('roomTypes','maintCategories');
    ALTER TABLE rooms ALTER COLUMN event_id SET NOT NULL, DROP CONSTRAINT IF EXISTS rooms_number_key, ADD UNIQUE (event_id, number);
    ALTER TABLE bookings ALTER COLUMN event_id SET NOT NULL;
    ALTER TABLE staff ALTER COLUMN event_id SET NOT NULL;
    ALTER TABLE maintenance_tickets ALTER COLUMN event_id SET NOT NULL;
    ALTER TABLE settings ALTER COLUMN event_id SET NOT NULL, DROP CONSTRAINT IF EXISTS settings_pkey, ADD PRIMARY KEY (event_id, key);
    CREATE INDEX idx_bookings_event ON bookings(event_id, room_no);
    CREATE INDEX idx_staff_event ON staff(event_id);
    CREATE INDEX idx_tickets_event ON maintenance_tickets(event_id, room_no);
    CREATE INDEX idx_audit_event ON audit_logs(event_id, timestamp DESC);
    CREATE INDEX idx_event_users_user ON event_users(user_id);
  `);
}

/** The stock used to be one count in the settings. It becomes the event's first lot. */
const LOTS = `
  WITH old AS (DELETE FROM settings WHERE key = 'bedding' RETURNING event_id, value, updated_at)
  INSERT INTO bedding_lots (event_id, date, mattress, pillow, blanket)
  SELECT event_id, (updated_at AT TIME ZONE 'Asia/Kolkata')::date, (value->>'mattress')::int, (value->>'pillow')::int, (value->>'blanket')::int FROM old
  WHERE (value->>'mattress')::int + (value->>'pillow')::int + (value->>'blanket')::int > 0
`;

/** The three kinds that every event had before they were chosen in Settings. An event without the setting is from that time. */
const byName = (prefix = '') => `jsonb_strip_nulls(jsonb_build_object(
  'Mattress', NULLIF(${prefix}mattress, 0), 'Pillow', NULLIF(${prefix}pillow, 0), 'Blanket', NULLIF(${prefix}blanket, 0)))`;
const KINDS = `
  UPDATE bookings SET bedding = ${byName()}, owes = ${byName('owes_')} WHERE bedding IS NULL;
  UPDATE bedding_lots SET items = ${byName()} WHERE items IS NULL;
  INSERT INTO settings (event_id, key, value) SELECT id, 'beddingKinds', '["Mattress", "Pillow", "Blanket"]' FROM events ON CONFLICT (event_id, key) DO NOTHING;
`;

/** Every Editor had the Staff page before it could be chosen for each person. Rights from that time don't name it. */
const STAFF_PAGE = `UPDATE event_users SET permissions = permissions || '{"staff": true}' WHERE role = 'Editor' AND NOT permissions ? 'staff'`;

/** Requests were a part of the Bookings page before they got one of their own, so whoever had that page has both. */
const REQUESTS_PAGE = `UPDATE event_users SET permissions = permissions || jsonb_build_object('requests', permissions->'bookings' = 'true') WHERE NOT permissions ? 'requests' AND permissions ? 'bookings'`;

let ready: Promise<void> | undefined;

/** Creates missing tables, once per server start. */
export function prepareDatabase(): Promise<void> {
  ready ??= tx(async client => {
    await client.query('SELECT pg_advisory_xact_lock(724108)');
    await client.query(SCHEMA);
    await addEvents(client);
    await client.query(LOTS);
    await client.query(KINDS);
    await client.query(STAFF_PAGE);
    await client.query(REQUESTS_PAGE);
    await client.query(LOCK);
  }).catch(e => {
    ready = undefined;
    throw e;
  });
  return ready;
}

// ── Rows to objects ───────────────────────────────────────────────────────────
export const toRoom = (r: Row): Room => ({
  id: r.id,
  number: r.number,
  dormName: r.dorm_name,
  type: r.type,
  floor: r.floor,
  capacity: r.capacity,
  active: r.status !== 'Maintenance',
  description: r.description,
  price: r.price,
  forGender: r.for_gender,
});

export const toRoomWithCounts = (r: Row): RoomWithCounts => ({
  ...toRoom(r),
  checkedIn: Number(r.checked_in),
  reserved: Number(r.reserved),
  needsRepair: r.needs_repair,
  badges: r.badges,
});

export const toLot = (r: Row): BeddingLot => ({ id: r.id, date: r.date, items: r.items, note: r.note, createdBy: r.created_by });

export const toBooking = (r: Row): Booking => ({
  id: r.id,
  bookingId: r.booking_id,
  roomNo: r.room_no,
  guestName: r.guest_name,
  gender: r.gender,
  ageCategory: r.age_category,
  contact: r.contact,
  city: r.city,
  checkIn: r.check_in ?? '',
  checkOut: r.check_out ?? '',
  estCheckIn: r.est_check_in ?? '',
  estCheckOut: r.est_check_out ?? '',
  daysStay: r.days_stay,
  status: r.status,
  bookingType: r.booking_type,
  badge: r.badge,
  bedding: r.bedding ?? {},
  notes: r.notes,
  price: r.price,
  paid: r.paid,
  amountPaid: r.amount_paid,
  receipts: r.receipts,
  paidAt: r.paid_at ?? '',
  paidBy: r.paid_by,
  paidVia: r.paid_via,
  familyId: r.family_id ?? '',
  owes: r.owes ?? {},
  createdBy: r.created_by,
  updatedBy: r.updated_by,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});

export const toRequest = (r: Row): GuestRequest => ({
  id: r.id,
  createdAt: r.created_at.toISOString(),
  // Before everyone had days and a phone of their own, the request held them for all
  people: r.people.map((p: Row) => ({ ...p, arrive: p.arrive ?? r.arrive, leave: p.leave ?? r.leave ?? '', contact: p.contact ?? r.contact, relation: p.relation ?? '' })),
  contact: r.contact,
  city: r.city,
  arrive: r.arrive,
  leave: r.leave ?? '',
  roomType: r.room_type,
  notes: r.notes,
  answers: r.answers,
  status: r.status,
  handledBy: r.handled_by,
  roomNo: r.room_no,
});

export const toTicket = (r: Row): Ticket => ({
  id: r.id,
  dateReported: r.date_reported,
  roomNo: r.room_no,
  category: r.category,
  description: r.description,
  priority: r.priority,
  reportedBy: r.reported_by,
  assignedTo: r.assigned_to,
  status: r.status,
  startDate: r.start_date ?? '',
  endDate: r.end_date ?? '',
  comments: r.comments,
});

export const toStaff = (r: Row): StaffMember => ({
  id: r.id,
  name: r.name,
  role: r.role,
  department: r.department,
  email: r.email,
  phone: r.phone,
  shift: r.shift,
  status: r.status,
  joinDate: r.join_date,
});

/** The account by itself. Rights in an event are added by inEvent (events.ts). */
export const toUser = (r: Row): User => ({
  id: r.id,
  email: r.email,
  name: r.name,
  role: r.role === 'Owner' ? 'Owner' : 'Viewer',
  permissions: permissionSet(r.role === 'Owner' ? 'all' : []),
  forceChangePw: r.force_change_pw,
  createdAt: r.created_at.toISOString(),
});

// ── Audit ─────────────────────────────────────────────────────────────────────
/** An event's log goes with the event; what concerns no single event has none. */
export async function audit(db: Db, event: string | null, user: string, action: string, entity: string, id: string, before: unknown, after: unknown) {
  await db.query(
    `INSERT INTO audit_logs (user_email, action, entity, entity_id, before_json, after_json, event_id) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [user, action, entity, id, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null, event],
  );
}
