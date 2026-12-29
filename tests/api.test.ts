// The same checks run against the real server (with a PostgreSQL database in
// TEST_DATABASE_URL) and against the browser-only test version, so the two
// can't drift apart.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { permissionSet, ROUTES } from '../shared/access.js';
import type { Permission } from '../shared/types.js';
import { addDays, today } from '../shared/dates.js';
import { HttpError } from '../shared/rules.js';

type Who = 'owner' | 'editor' | 'desk' | 'viewer' | null;
interface Result { status: number; body: any } // eslint-disable-line @typescript-eslint/no-explicit-any
interface Backend {
  start(): Promise<void>;
  stop(): Promise<void>;
  call(who: Who, method: string, path: string, body?: unknown, event?: string): Promise<Result>;
}

const people = {
  owner: { role: 'Owner', permissions: permissionSet('all') },
  editor: { role: 'Editor', permissions: permissionSet('all') },
  desk: { role: 'Viewer', permissions: permissionSet(['occupancy', 'bookings', 'requests', 'services']) },
  viewer: { role: 'Viewer', permissions: permissionSet(['occupancy', 'reports']) },
} as const;

const PASSWORD = 'correct horse battery';

/** One web request to the real server, without a network in between. */
async function send(method: string, path: string, body?: unknown, token?: string, event?: string): Promise<Result> {
  const { handle } = await import('../server/app.js');
  const res = await handle(new Request(`http://server.test${path}`, {
    method: method.toUpperCase(),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(event ? { 'X-Event': event } : {}) },
    body: method.toUpperCase() === 'GET' ? undefined : JSON.stringify(body ?? {}),
  }));
  return { status: res.status, body: await res.json() };
}

function server(): Backend {
  let db: typeof import('../server/db.js');
  const tokens = new Map<Who, string>();
  return {
    async start() {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      db = await import('../server/db.js');
      const name = (await db.getPool().query('SELECT current_database() AS n')).rows[0].n;
      if (!name.endsWith('_test')) throw new Error('The test database’s name must end in _test, because it is emptied first');
      await db.getPool().query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
      await db.prepareDatabase();
      const { hashPassword } = await import('../server/auth.js');
      const hash = await hashPassword(PASSWORD);
      for (const [name, p] of Object.entries(people)) {
        await db.getPool().query(
          'INSERT INTO users (email, name, password_hash, role, force_change_pw) VALUES ($1,$2,$3,$4,false)',
          [`${name}@example.org`, name, hash, p.role === 'Owner' ? 'Owner' : 'Viewer']);
        const res = await send('POST', '/api/auth/login', { email: `${name}@example.org`, password: PASSWORD });
        tokens.set(name as Who, res.body.token);
      }
    },
    async stop() { await db.closePool(); },
    call: (who, method, path, body, event) => send(method, path, body, who ? tokens.get(who) : undefined, event),
  };
}

function demo(): Backend {
  let lib: typeof import('../src/lib/demo');
  return {
    async start() {
      lib = await import('../src/lib/demo');
    },
    async stop() {},
    async call(who, method, path, body, event) {
      const user = lib.demoUsers().find(u => u.email === `${who}@example.org`);
      try {
        const result = await lib.demoRequest(method, path, body ?? {}, user ? lib.demoToken(user.id) : null, event ?? null);
        const created = method === 'POST' && /^\/api\/(bookings|rooms|staff|users|maintenance|events)$/.test(path);
        return { status: created ? 201 : 200, body: result };
      } catch (e) {
        if (e instanceof HttpError) return { status: e.status, body: { error: e.message, code: e.code } };
        throw e;
      }
    },
  };
}

const backends: [string, () => Backend][] = [['test version in the browser', demo]];
if (process.env.TEST_DATABASE_URL) backends.push(['real server', server]);

describe.each(backends)('%s', (name, make) => {
  const backend = make();
  const now = today();
  let main = ''; // the event that most checks work in
  const api = {
    call: (who: Who, method: string, path: string, body?: unknown, event = main) => backend.call(who, method, path, body, event),
  };
  const idOf = async (who: Who): Promise<string> => (await backend.call(who, 'GET', '/api/auth/me')).body.user.id;

  beforeAll(async () => {
    await backend.start();
    main = (await backend.call('owner', 'POST', '/api/events', { name: 'Mahotsav 2026', place: 'Loyadham', startDate: addDays(now, -5), endDate: addDays(now, 5) })).body.id;
    for (const add of KINDS) await ok('owner', 'PUT', '/api/settings', { key: 'beddingKinds', add });
    await ok('owner', 'PUT', '/api/settings', { key: 'roomTypes', add: 'Family' });
    for (const who of ['editor', 'desk', 'viewer'] as const) await ok('owner', 'PUT', `/api/users/${await idOf(who)}`, people[who]);
  }, 60_000);
  afterAll(() => backend.stop());

  const KINDS = ['Mattress', 'Pillow', 'Blanket'];
  const guest = (over = {}) => ({ roomNo: 'T-1', guestName: 'Asha Patel', gender: 'Female', city: 'Surat', contact: '98765 43210', ...over });
  const ok = async (who: Who, method: string, path: string, body?: unknown, event = main) => {
    const res = await api.call(who, method, path, body, event);
    expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
    return res.body;
  };

  it('turns everyone away without a sign-in', async () => {
    for (const key of Object.keys(ROUTES)) {
      const [method, path] = key.split(' ');
      const res = await api.call(null, method, path.replace(':id', crypto.randomUUID()));
      expect(res.status, key).toBe(401);
    }
  });

  it('enforces roles and permissions on every route', async () => {
    const allowed: Record<string, Who[]> = {
      'GET /api/dashboard': ['owner', 'editor', 'desk', 'viewer'],
      'GET /api/bookings/active': ['owner', 'editor', 'desk'],
      'GET /api/bookings': ['owner', 'editor'],
      'GET /api/requests': ['owner', 'editor', 'desk'],
      'GET /api/reports': ['owner', 'editor', 'viewer'],
      'GET /api/maintenance': ['owner', 'editor', 'desk'],
      'GET /api/staff': ['owner', 'editor'],
      'GET /api/users': ['owner'],
      'GET /api/events': ['owner', 'editor'],
      'GET /api/audit-logs': ['owner'],
      'GET /api/errorlogs': ['owner'],
      'GET /api/rooms': ['owner', 'editor', 'desk', 'viewer'],
    };
    for (const [key, who] of Object.entries(allowed)) {
      const [method, path] = key.split(' ');
      for (const p of Object.keys(people) as Who[]) {
        expect((await api.call(p, method, path)).status, `${p} ${key}`).toBe(who.includes(p) ? 200 : 403);
      }
    }
    const id = crypto.randomUUID();
    for (const [method, path] of [
      ['POST', '/api/rooms'], ['PUT', `/api/rooms/${id}`], ['DELETE', `/api/rooms/${id}`], ['PUT', `/api/bookings/${id}`],
      ['DELETE', `/api/bookings/${id}`], ['PUT', '/api/settings'], ['POST', '/api/staff'], ['POST', '/api/users'], ['DELETE', `/api/maintenance/${id}`],
    ]) expect((await api.call('desk', method, path)).status, `desk ${method} ${path}`).toBe(403);
    expect((await api.call('viewer', 'POST', '/api/bookings', guest())).status).toBe(403);
    for (const who of ['editor', 'desk', 'viewer'] as const) expect((await api.call(who, 'POST', '/api/bookings/mass', {})).status).toBe(403);
    expect((await api.call('editor', 'POST', '/api/users', {})).status).toBe(403);
  });

  it('opens the Staff page for those who were given it', async () => {
    const id = await idOf('viewer');
    const rights = (...on: Permission[]) => ok('owner', 'PUT', `/api/users/${id}`, { role: 'Viewer', permissions: permissionSet(on) });
    await rights('occupancy', 'reports', 'staff');
    expect((await api.call('viewer', 'GET', '/api/staff')).status).toBe(200);
    // A Viewer looks, an Editor changes
    expect((await api.call('viewer', 'POST', '/api/staff', { name: 'Nobody' })).status).toBe(403);
    await rights('occupancy', 'reports');
    expect((await api.call('viewer', 'GET', '/api/staff')).status).toBe(403);
    const editor = await idOf('editor');
    await ok('owner', 'PUT', `/api/users/${editor}`, { role: 'Editor', permissions: permissionSet(['rooms']) });
    expect((await api.call('editor', 'GET', '/api/staff')).status).toBe(403);
    await ok('owner', 'PUT', `/api/users/${editor}`, { role: 'Editor', permissions: permissionSet('all') });
    expect((await api.call('editor', 'GET', '/api/staff')).status).toBe(200);
  });

  it('adds rooms and refuses a number twice', async () => {
    await ok('editor', 'POST', '/api/rooms', { number: 'T-1', dormName: 'Test Bhavan', type: 'General', capacity: 2 });
    await ok('editor', 'POST', '/api/rooms', { number: 'T-10', dormName: 'Test Bhavan', type: 'Family', capacity: 4 });
    await ok('editor', 'POST', '/api/rooms', { number: 'T-2', dormName: 'Test Bhavan', type: 'VIP', capacity: 1, active: false });
    expect((await api.call('editor', 'POST', '/api/rooms', { number: 'T-1', capacity: 2 })).status).toBe(409);
    expect((await api.call('editor', 'POST', '/api/rooms', { number: 'T-9', capacity: 0 })).status).toBe(400);
    expect((await ok('viewer', 'GET', '/api/rooms')).map((r: { number: string }) => r.number)).toEqual(['T-1', 'T-2', 'T-10']);
  });

  it('checks a guest in and out, freeing the bed', async () => {
    const before = (await ok('desk', 'POST', '/api/bookings', guest({ estCheckOut: addDays(now, 2), bedding: { Pillow: 2 } })));
    expect(before).toMatchObject({ status: 'Checked In', checkIn: now, checkOut: '', estCheckOut: addDays(now, 2), bedding: { Pillow: 2 }, createdBy: 'desk@example.org' });
    expect(before.bookingId).toBeGreaterThanOrEqual(10001);
    let room = (await ok('desk', 'GET', '/api/dashboard')).rooms.find((r: { number: string }) => r.number === 'T-1');
    expect(room).toMatchObject({ checkedIn: 1, reserved: 0 });
    expect(room.guests[0].guestName).toBe('Asha Patel');
    const out = await ok('desk', 'POST', `/api/bookings/${before.id}/check-out`);
    expect(out).toMatchObject({ status: 'Checked Out', checkOut: now, daysStay: 0 });
    room = (await ok('desk', 'GET', '/api/dashboard')).rooms.find((r: { number: string }) => r.number === 'T-1');
    expect(room.checkedIn).toBe(0);
    expect((await api.call('desk', 'POST', `/api/bookings/${before.id}/check-out`)).status).toBe(409);
  });

  it('gives each booking the next number', async () => {
    const a = await ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'T-10' }));
    const b = await ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'T-10' }));
    expect(b.bookingId).toBe(a.bookingId + 1);
    await ok('desk', 'POST', `/api/bookings/${a.id}/check-out`);
    await ok('desk', 'POST', `/api/bookings/${b.id}/check-out`);
  });

  it('asks before overbooking, and never uses a closed room', async () => {
    const ids: string[] = [];
    ids.push((await ok('desk', 'POST', '/api/bookings', guest())).id);
    // A reservation holds a bed too
    ids.push((await ok('desk', 'POST', '/api/bookings', guest({ bookingType: 'Reservation', estCheckIn: now }))).id);
    const full = await api.call('desk', 'POST', '/api/bookings', guest());
    expect(full).toMatchObject({ status: 409, body: { code: 'ROOM_FULL' } });
    ids.push((await ok('desk', 'POST', '/api/bookings', guest({ force: true }))).id);
    expect((await api.call('desk', 'POST', '/api/bookings', guest({ roomNo: 'T-2', force: true }))).status).toBe(409);
    expect((await api.call('desk', 'POST', '/api/bookings', guest({ roomNo: 'nowhere' }))).status).toBe(400);
    const room = (await ok('owner', 'GET', '/api/rooms')).find((r: { number: string }) => r.number === 'T-1');
    expect(room).toMatchObject({ checkedIn: 2, reserved: 1, capacity: 2 });
    expect((await api.call('editor', 'DELETE', `/api/rooms/${room.id}`)).status).toBe(409);
    for (const id of ids) await ok('editor', 'DELETE', `/api/bookings/${id}`);
  });

  it('moves a reservation to checked in, or cancels it', async () => {
    const r = await ok('desk', 'POST', '/api/bookings', guest({ bookingType: 'Reservation', estCheckIn: addDays(now, 1), estCheckOut: addDays(now, 3) }));
    expect(r).toMatchObject({ status: 'Reserved', checkIn: '' });
    const arrived = await ok('desk', 'POST', `/api/bookings/${r.id}/check-in`, { bedding: { Mattress: 1, Pillow: 0 } });
    expect(arrived).toMatchObject({ status: 'Checked In', checkIn: now, bedding: { Mattress: 1 } });
    expect((await api.call('desk', 'POST', `/api/bookings/${r.id}/cancel`)).status).toBe(409);
    await ok('desk', 'POST', `/api/bookings/${r.id}/check-out`);

    const c = await ok('desk', 'POST', '/api/bookings', guest({ bookingType: 'Reservation', estCheckIn: addDays(now, 1) }));
    expect((await ok('desk', 'POST', `/api/bookings/${c.id}/cancel`)).status).toBe('Cancelled');
    expect((await ok('desk', 'GET', '/api/bookings/active')).some((b: { id: string }) => b.id === c.id)).toBe(false);
    expect((await ok('owner', 'GET', '/api/bookings?status=Cancelled')).data.map((b: { id: string }) => b.id)).toContain(c.id);
  });

  it('keeps Gujarati names and refuses bad input', async () => {
    const b = await ok('desk', 'POST', '/api/bookings', guest({ guestName: '  રમેશભાઈ પટેલ 12૩ ', contact: '+91 98765-43210' }));
    expect(b).toMatchObject({ guestName: 'રમેશભાઈ પટેલ', contact: '9876543210' });
    for (const wrong of [
      { guestName: '123' }, { roomNo: '' }, { checkIn: '2026-02-30' }, { estCheckOut: addDays(now, -5) },
      { gender: 'x' }, { bedding: { Pillow: -1 } }, { bedding: { Pillow: 1.5 } }, { bedding: { Pillow: 100 } }, { bedding: { Sofa: 1 } }, { bedding: { toString: 1 } },
    ]) expect((await api.call('desk', 'POST', '/api/bookings', guest(wrong))).status, JSON.stringify(wrong)).toBe(400);
    await ok('editor', 'DELETE', `/api/bookings/${b.id}`);
  });

  it('edits a booking, clears fields, and spots a clash between two editors', async () => {
    const b = await ok('desk', 'POST', '/api/bookings', guest({ notes: 'Ground floor please', estCheckOut: addDays(now, 1) }));
    await new Promise(r => setTimeout(r, 5));
    const edited = await ok('editor', 'PUT', `/api/bookings/${b.id}`, {
      updatedAt: b.updatedAt, notes: '', city: '', status: 'Checked Out', checkIn: addDays(now, -3), checkOut: now,
    });
    expect(edited).toMatchObject({ notes: '', city: '', status: 'Checked Out', daysStay: 3, updatedBy: 'editor@example.org' });
    const clash = await api.call('owner', 'PUT', `/api/bookings/${b.id}`, { updatedAt: b.updatedAt, city: 'Rajkot' });
    expect(clash).toMatchObject({ status: 409, body: { code: 'CHANGED' } });
    expect((await api.call('owner', 'PUT', `/api/bookings/${b.id}`, { checkOut: addDays(now, -9) })).status).toBe(400);
    expect((await api.call('owner', 'PUT', `/api/bookings/${crypto.randomUUID()}`, {})).status).toBe(404);
  });

  it('tells whose names the emails belong to', async () => {
    const names = await ok('desk', 'GET', '/api/names');
    expect(names).toMatchObject({ 'owner@example.org': expect.stringMatching(/owner$/i), 'desk@example.org': expect.stringMatching(/desk$/i) });
    expect(JSON.stringify(names)).not.toMatch(/password|hash/i);
    expect((await api.call(null, 'GET', '/api/names')).status).toBe(401);
  });

  it('keeps one spelling for each city', async () => {
    const at = async (city: string) => (await ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'CT-1', guestName: 'Speller', city }))).city;
    await ok('editor', 'POST', '/api/rooms', { number: 'CT-1', capacity: 9 });
    expect(await at('Newgaam')).toBe('Newgaam');
    expect(await at(' NEWGAAM ')).toBe('Newgaam');
    expect(await at('ahmedabad')).toBe('Ahmedabad'); // one of the usual cities, though nobody came from it yet
    await ok('desk', 'POST', '/api/bookings/import', { rows: [{ roomNo: 'CT-1', guestName: 'Speller', city: 'newgaam', arrive: now }] });
    const list = (await ok('editor', 'GET', '/api/bookings?q=Speller')).data as { id: string; city: string }[];
    expect(list.filter(b => b.city === 'Newgaam')).toHaveLength(3);
    const id = list.find(b => b.city === 'Newgaam')!.id;
    expect((await ok('editor', 'PUT', `/api/bookings/${id}`, { city: 'NewGaam' })).city).toBe('NewGaam');
    expect((await ok('editor', 'PUT', `/api/bookings/${id}`, { city: 'AHMEDABAD' })).city).toBe('Ahmedabad');
  });

  it('takes phone numbers of ten digits, one for each of a family', async () => {
    await ok('editor', 'POST', '/api/rooms', { number: 'PH-1', capacity: 5 });
    for (const contact of ['98765', '987654321012', 'call me']) {
      expect(await api.call('desk', 'POST', '/api/bookings', guest({ roomNo: 'PH-1', contact }))).toMatchObject({ status: 400, body: { error: 'A phone number has 10 digits' } });
    }
    expect((await api.call('editor', 'POST', '/api/staff', { name: 'Short', phone: '123' })).status).toBe(400);
    const lead = await ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'PH-1', guestName: 'Phone One', city: 'Phoneville', contact: '09811122233',
      people: [{ guestName: 'Phone Same', gender: 'Male' }, { guestName: 'Phone Own', gender: 'Male', contact: '98222 33344' }, { guestName: 'Phone None', gender: 'Male', contact: '' }] }));
    const list = (await ok('editor', 'GET', '/api/bookings?city=Phoneville')).data as { guestName: string; contact: string }[];
    expect(Object.fromEntries(list.map(b => [b.guestName, b.contact]))).toEqual({ 'Phone One': '9811122233', 'Phone Same': '9811122233', 'Phone Own': '9822233344', 'Phone None': '' });
    expect((await ok('editor', 'GET', '/api/bookings?q=%2B91%2098222%2033344')).data).toEqual([expect.objectContaining({ guestName: 'Phone Own' })]);
    expect((await api.call('editor', 'PUT', `/api/bookings/${lead.id}`, { contact: '12' })).status).toBe(400);
    expect((await ok('editor', 'PUT', `/api/bookings/${lead.id}`, { contact: '' })).contact).toBe('');
  });

  it('offers the rooms and cities in history, and finds by them and by room type', async () => {
    await ok('desk', 'POST', '/api/bookings', guest({ guestName: 'City One', city: 'Navsari', roomNo: 'T-10' }));
    await ok('desk', 'POST', '/api/bookings', guest({ guestName: 'City Next', city: 'navsari', roomNo: 'T-10' }));
    const { cities, rooms } = await ok('editor', 'GET', '/api/bookings/choices');
    expect(cities.filter((c: string) => c.toLowerCase() === 'navsari')).toHaveLength(1);
    expect(cities).not.toContain('');
    expect(rooms).toContain('T-10');
    expect((await api.call('viewer', 'GET', '/api/bookings/choices')).status).toBe(403);
    const total = async (q: string) => (await ok('editor', 'GET', `/api/bookings?${q}`)).total;
    expect(await total('city=NAVSARI')).toBe(2);
    expect(await total('city=Nav')).toBe(0);
    expect(await total('room=T-1&city=Navsari')).toBe(0);
    const type = (await ok('editor', 'GET', '/api/rooms')).find((r: { number: string }) => r.number === 'T-10').type;
    expect(await total(`city=Navsari&roomType=${encodeURIComponent(type)}`)).toBe(2);
    expect(await total('city=Navsari&roomType=Nothing')).toBe(0);
  });

  it('searches the guests', async () => {
    await ok('desk', 'POST', '/api/bookings', guest({ guestName: 'Find Me', city: 'Anand', roomNo: 'T-10' }));
    const second = await ok('desk', 'POST', '/api/bookings', guest({ guestName: 'find me', city: 'Anand', roomNo: 'T-10' }));
    const found = await ok('editor', 'GET', '/api/bookings?q=FIND&city=ANAND&pageSize=1');
    expect(found).toMatchObject({ total: 2, pages: 2, page: 1 });
    expect(found.data).toHaveLength(1);
    expect((await ok('editor', 'GET', '/api/bookings?q=%25')).total).toBe(0);
    expect((await ok('editor', 'GET', `/api/bookings?from=${addDays(now, 1)}`)).data.every((b: { estCheckIn: string }) => b.estCheckIn > now)).toBe(true);
    // One box for the name, the phone and the city
    expect((await ok('editor', 'GET', '/api/bookings?q=anan')).data.map((b: { guestName: string }) => b.guestName)).toEqual(expect.arrayContaining(['Find Me', 'find me']));
    await ok('desk', 'POST', `/api/bookings/${second.id}/check-out`);
  });

  it('counts a guest who came and left in both report columns', async () => {
    const day = addDays(now, -200);
    const b = await ok('desk', 'POST', '/api/bookings', guest({ guestName: 'Report Person', city: "O'Town", roomNo: 'T-10', checkIn: day }));
    await ok('editor', 'PUT', `/api/bookings/${b.id}`, { status: 'Checked Out', checkOut: addDays(day, 2) });
    const r = await ok('viewer', 'GET', `/api/reports?from=${day}&to=${addDays(day, 5)}&city=${encodeURIComponent("o'town")}&dorm=${encodeURIComponent('Test Bhavan')}`);
    expect(r.cities).toEqual([{
      city: "O'Town", checkIns: { male: 0, female: 1, other: 0, total: 1 }, checkOuts: { male: 0, female: 1, other: 0, total: 1 },
    }]);
    expect(r.daily).toHaveLength(6);
    expect(r.totals).toMatchObject({ checkIns: 1, checkOuts: 1 });
    expect((await api.call('viewer', 'GET', `/api/reports?from=${now}&to=${day}`)).status).toBe(400);
  });

  describe('payments', () => {
    const room = (price: unknown) => ({ dormName: 'Paid Bhavan', type: 'VIP', capacity: 50, price });
    const book = (over = {}) => ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'P-1', city: 'Paytown', ...over }));
    const report = async () => (await ok('viewer', 'GET', '/api/reports?city=Paytown')).money;
    const pays = (id: string, body = {}) => api.call('desk', 'POST', `/api/bookings/${id}/payment`, body);
    let roomId: string;

    it('gives a room a price in whole rupees, or none', async () => {
      for (const wrong of [-1, 1.5, 'x', 1_000_001]) expect((await api.call('editor', 'POST', '/api/rooms', { number: 'P-1', ...room(wrong) })).status, String(wrong)).toBe(400);
      const r = await ok('editor', 'POST', '/api/rooms', { number: 'P-1', ...room(500) });
      expect(r.price).toBe(500);
      roomId = r.id;
      expect((await ok('editor', 'POST', '/api/rooms', { number: 'P-2', capacity: 50 })).price).toBe(0);
    });

    it('takes the price from the room, and the amount from the desk', async () => {
      const full = await book({ paid: true, amountPaid: 500, price: 1 });
      expect(full).toMatchObject({ price: 500, paid: true, amountPaid: 500, paidAt: today(), paidBy: 'desk@example.org' });
      expect(await book({ paid: true, amountPaid: 350 })).toMatchObject({ price: 500, paid: true, amountPaid: 350 });
      expect(await book({ paid: true })).toMatchObject({ amountPaid: 500 });
      expect(await book({ amountPaid: 200, paidBy: 'someone' })).toMatchObject({ price: 500, paid: false, amountPaid: 0, paidBy: '' });
      expect(await book({ bookingType: 'Reservation', paid: true, amountPaid: 400 })).toMatchObject({ status: 'Reserved', paid: true, amountPaid: 400 });
      // A free room takes no money
      expect(await book({ roomNo: 'P-2', paid: true, amountPaid: 100 })).toMatchObject({ price: 0, paid: false, amountPaid: 0 });
      expect((await api.call('desk', 'POST', '/api/bookings', guest({ roomNo: 'P-1', paid: true, amountPaid: -5 }))).status).toBe(400);
      expect(await report()).toMatchObject({ payments: 4, collected: 1750, discount: 250, unpaid: 1, due: 500, buildings: [{ name: 'Paid Bhavan', payments: 4, collected: 1750, discount: 250, unpaid: 1, due: 500 }] });
    });

    it('takes a payment later, once', async () => {
      const b = await book({ guestName: 'Later Payer' });
      expect((await api.call('viewer', 'POST', `/api/bookings/${b.id}/payment`, {})).status).toBe(403);
      expect((await pays(b.id, { amountPaid: 450 })).body).toMatchObject({ status: 'Checked In', paid: true, amountPaid: 450, paidBy: 'desk@example.org' });
      expect((await pays(b.id, { amountPaid: 450 })).status).toBe(409);
      expect((await api.call('desk', 'POST', `/api/bookings/${b.id}/check-out`, { paid: true, amountPaid: 500 })).status).toBe(409);
      const free = await book({ roomNo: 'P-2' });
      expect((await pays(free.id)).status).toBe(409);
      await ok('desk', 'POST', `/api/bookings/${free.id}/check-out`);
    });

    it('takes a payment at check-in and at check-out', async () => {
      const held = await book({ bookingType: 'Reservation' });
      expect(await ok('desk', 'POST', `/api/bookings/${held.id}/check-in`, { bedding: { Pillow: 1 }, paid: true, amountPaid: 300 })).toMatchObject({ status: 'Checked In', bedding: { Pillow: 1 }, paid: true, amountPaid: 300 });
      const b = await book();
      expect(await ok('desk', 'POST', `/api/bookings/${b.id}/check-out`, { paid: true, amountPaid: 500 })).toMatchObject({ status: 'Checked Out', paid: true, amountPaid: 500 });
      // Leaving without paying is still owed, and can be paid afterwards
      const owes = await book({ guestName: 'Left Owing' });
      expect(await ok('desk', 'POST', `/api/bookings/${owes.id}/check-out`, { paid: false })).toMatchObject({ status: 'Checked Out', paid: false, price: 500 });
      expect((await ok('editor', 'GET', '/api/bookings?payment=due&q=Left')).total).toBe(1);
      expect((await pays(owes.id)).body.paid).toBe(true);
      expect((await ok('editor', 'GET', '/api/bookings?payment=due&q=Left')).total).toBe(0);
      expect((await ok('editor', 'GET', '/api/bookings?payment=paid&q=Left')).total).toBe(1);
    });

    it('keeps or gives back the money of a cancelled reservation', async () => {
      const before = await report();
      const [kept, back] = [await book({ bookingType: 'Reservation', paid: true }), await book({ bookingType: 'Reservation', paid: true })];
      expect(await ok('desk', 'POST', `/api/bookings/${kept.id}/cancel`)).toMatchObject({ status: 'Cancelled', paid: true, amountPaid: 500 });
      expect(await ok('desk', 'POST', `/api/bookings/${back.id}/cancel`, { refunded: true })).toMatchObject({ status: 'Cancelled', paid: false, amountPaid: 0 });
      const after = await report();
      expect([after.collected - before.collected, after.due - before.due]).toEqual([500, 0]);
      expect((await pays(back.id)).status).toBe(409);
    });

    it('takes a part now and the rest later, by day and by way of paying', async () => {
      const mine = async () => (await ok('viewer', 'GET', '/api/reports?city=Parttown')).money;
      const b = await book({ guestName: 'Part Payer', city: 'Parttown', paid: true, amountPaid: 200, paidVia: 'Cash', rest: 'later' });
      expect(b).toMatchObject({ price: 500, paid: false, amountPaid: 200, receipts: [{ amount: 200, via: 'Cash', date: today(), by: 'desk@example.org' }] });
      expect(await mine()).toMatchObject({ collected: 200, cash: 200, discount: 0, due: 300, unpaid: 1 });
      expect((await mine()).coming.find((c: { status: string }) => c.status === 'Checked In')).toEqual({ status: 'Checked In', guests: 1, part: 1, price: 500, paid: 200, due: 300 });
      const total = async (payment: string) => (await ok('editor', 'GET', `/api/bookings?city=parttown&payment=${payment}`)).total;
      expect([await total('part'), await total('due'), await total('paid')]).toEqual([1, 1, 0]);
      // Another edit leaves the payment alone, and nothing taken is nothing paid
      expect(await ok('editor', 'PUT', `/api/bookings/${b.id}`, { notes: 'Late bus', paid: true, amountPaid: 200, paidVia: 'Cash', rest: 'later' })).toMatchObject({ paid: false, amountPaid: 200 });
      expect((await pays(b.id, { amountPaid: 0, rest: 'later' })).body).toMatchObject({ paid: false, amountPaid: 200 });
      expect((await pays(b.id, { amountPaid: 5, rest: 'sometime' })).status).toBe(400);
      // The rest at check-out: a second part, and a discount on what is left
      expect(await ok('desk', 'POST', `/api/bookings/${b.id}/check-out`, { paid: true, amountPaid: 250, paidVia: 'UPI', rest: 'discount' }))
        .toMatchObject({ status: 'Checked Out', paid: true, amountPaid: 450, paidVia: 'UPI', receipts: [{ amount: 200, via: 'Cash' }, { amount: 250, via: 'UPI' }] });
      expect(await mine()).toMatchObject({ payments: 1, collected: 450, cash: 200, upi: 250, discount: 50, due: 0, unpaid: 0 });
      expect((await pays(b.id, { amountPaid: 50 })).status).toBe(409);
      // Putting a mistake right keeps both days, and takes from the last one first
      expect((await ok('editor', 'PUT', `/api/bookings/${b.id}`, { paid: true, amountPaid: 150, paidVia: 'Cash', rest: 'later' })))
        .toMatchObject({ paid: false, amountPaid: 150, receipts: [{ amount: 150, via: 'Cash' }] });
      expect((await ok('editor', 'PUT', `/api/bookings/${b.id}`, { paid: true, amountPaid: 500, paidVia: 'UPI', rest: 'later' })))
        .toMatchObject({ paid: true, amountPaid: 500, receipts: [{ amount: 150, via: 'Cash' }, { amount: 350, via: 'UPI' }] });
    });

    it('shares a part payment in a family, and keeps it in another room', async () => {
      const lead = await book({ guestName: 'Half One', city: 'Halftown', bookingType: 'Reservation', people: [{ guestName: 'Half Next', gender: 'Female' }], paid: true, amountPaid: 301, rest: 'later' });
      const list = async () => (await ok('editor', 'GET', '/api/bookings?city=Halftown')).data as { id: string; amountPaid: number; paid: boolean; price: number }[];
      expect((await list()).map(b => [b.amountPaid, b.paid]).sort()).toEqual([[150, false], [151, false]]);
      expect(await ok('editor', 'PUT', `/api/bookings/${lead.id}`, { roomNo: 'P-2' })).toMatchObject({ price: 0, paid: true, amountPaid: 151 });
      await ok('desk', 'POST', `/api/bookings/${lead.id}/cancel`, { refunded: true });
      expect((await list()).find(b => b.id === lead.id)).toMatchObject({ amountPaid: 0, paid: false });
      expect((await ok('viewer', 'GET', '/api/reports?city=Halftown')).money).toMatchObject({ collected: 150, due: 350 });
    });

    it('corrects a payment in an edit, and follows the room’s price until it is paid', async () => {
      const [a, b] = [await book({ guestName: 'Moves Room' }), await book({ guestName: 'Paid Already', paid: true })];
      expect(await ok('editor', 'PUT', `/api/bookings/${b.id}`, { paid: true, amountPaid: 100, price: 5 })).toMatchObject({ price: 500, amountPaid: 100 });
      expect(await ok('editor', 'PUT', `/api/bookings/${b.id}`, { city: 'Paytown' })).toMatchObject({ paid: true, amountPaid: 100 });
      // A new price reaches the guest who hasn't paid, not the one who has
      await ok('editor', 'PUT', `/api/rooms/${roomId}`, { price: 600 });
      const now = async (id: string) => (await ok('desk', 'GET', '/api/bookings/active')).find((x: { id: string }) => x.id === id);
      expect((await now(a.id)).price).toBe(600);
      expect((await now(b.id)).price).toBe(500);
      expect((await ok('editor', 'PUT', `/api/bookings/${a.id}`, { roomNo: 'P-2' })).price).toBe(0);
      expect((await ok('editor', 'PUT', `/api/bookings/${b.id}`, { roomNo: 'P-2' }))).toMatchObject({ price: 500, paid: true, amountPaid: 100 });
      expect((await ok('editor', 'PUT', `/api/bookings/${b.id}`, { roomNo: 'P-1', paid: false }))).toMatchObject({ price: 500, paid: false, amountPaid: 0, paidAt: '' });
    });

    it('adds up for a guest, for today and for the event', async () => {
      const contact = '11223 34455';
      await book({ guestName: 'Two Stays', contact, paid: true, amountPaid: 550 });
      await book({ guestName: 'Two Stays', contact });
      expect((await ok('editor', 'GET', '/api/bookings?q=1122334455')).total).toBe(2);
      const { money, daily } = await ok('owner', 'GET', '/api/reports');
      expect(daily.at(-1)).toMatchObject({ date: today(), collected: (await ok('desk', 'GET', '/api/dashboard')).collected });
      const find = async (who: Who) => (await ok(who, 'GET', '/api/events')).find((e: { id: string }) => e.id === main);
      expect(await find('owner')).toMatchObject({ collected: money.collected, due: money.due });
      expect(await find('editor')).toMatchObject({ collected: 0, due: 0 });
      expect((await ok('owner', 'GET', '/api/audit-logs')).some((l: { action: string; label: string }) => l.action === 'take_payment' && l.label === 'Later Payer')).toBe(true);
    });
  });

  it('tracks repairs and flags the room', async () => {
    const t = await ok('desk', 'POST', '/api/maintenance', { roomNo: 'T-10', description: 'Leak', priority: 'High', category: 'Plumbing' });
    expect(t).toMatchObject({ status: 'Reported', dateReported: now, reportedBy: expect.stringMatching(/desk$/i) });
    const flag = async () => (await ok('owner', 'GET', '/api/rooms')).find((r: { number: string }) => r.number === 'T-10').needsRepair;
    expect(await flag()).toBe(true);
    await ok('desk', 'PUT', `/api/maintenance/${t.id}`, { status: 'Completed', assignedTo: 'Yash' });
    expect(await flag()).toBe(false);
    await ok('editor', 'DELETE', `/api/maintenance/${t.id}`);
  });

  it('manages staff without passwords', async () => {
    const s = await ok('editor', 'POST', '/api/staff', { name: 'Smita', phone: '૯૮૭૬૫ ૪૩૨૧૦', password: 'secret' });
    expect(JSON.stringify(s)).not.toContain('secret');
    expect((await ok('editor', 'PUT', `/api/staff/${s.id}`, { phone: '' })).phone).toBe('');
    await ok('editor', 'DELETE', `/api/staff/${s.id}`);
  });

  it('manages users and protects the last Owner', async () => {
    const u = await ok('owner', 'POST', '/api/users', { email: ' New@Example.org ', name: 'New Person', password: 'long enough', role: 'Viewer', permissions: { reports: true, nonsense: true } });
    expect(u).toMatchObject({ email: 'new@example.org', owner: false, forceChangePw: true });
    expect(u.events).toEqual([{ id: main, name: 'Mahotsav 2026', role: 'Viewer', permissions: permissionSet(['reports']) }]);
    expect(JSON.stringify(u)).not.toContain('hash');
    expect((await api.call('owner', 'POST', '/api/users', { email: 'new@example.org', name: 'X', password: 'long enough' })).status).toBe(409);
    expect((await api.call('owner', 'POST', '/api/users', { email: 'b@example.org', name: 'X', password: 'short' })).status).toBe(400);
    await ok('owner', 'DELETE', `/api/users/${u.id}`);
    const find = async () => (await ok('owner', 'GET', '/api/users')).find((a: { id: string }) => a.id === u.id);
    expect((await find()).events).toEqual([]);
    await ok('owner', 'DELETE', `/api/accounts/${u.id}`);
    expect(await find()).toBeUndefined();
    const me = (await ok('owner', 'GET', '/api/auth/me')).user;
    expect((await api.call('owner', 'DELETE', `/api/users/${me.id}`)).status).toBe(400);
    expect((await api.call('owner', 'DELETE', `/api/accounts/${me.id}`)).status).toBe(400);
    expect((await api.call('owner', 'PUT', `/api/users/${me.id}`, { role: 'Viewer' })).status).toBe(400);
  });

  it('saves settings and keeps a log', async () => {
    const types = (await ok('viewer', 'GET', '/api/settings')).roomTypes;
    expect((await ok('editor', 'PUT', '/api/settings', { key: 'roomTypes', add: '  Guest   house ' })).value).toEqual([...types, 'Guest house']);
    for (const wrong of [{ key: 'other', add: 'x' }, { key: 'roomTypes', value: ['x'] }, { key: 'roomTypes', add: ' ' }, { key: 'roomTypes', add: 'constructor' }, { key: 'roomTypes', rename: 'Guest house', to: '' }]) {
      expect((await api.call('editor', 'PUT', '/api/settings', wrong)).status, JSON.stringify(wrong)).toBe(400);
    }
    expect((await api.call('editor', 'PUT', '/api/settings', { key: 'roomTypes', add: 'guest HOUSE' })).status).toBe(409);
    expect((await api.call('editor', 'PUT', '/api/settings', { key: 'roomTypes', remove: 'Never there' })).status).toBe(409);
    expect((await ok('editor', 'PUT', '/api/settings', { key: 'roomTypes', remove: 'Guest house' })).value).toEqual(types);
    const log = await ok('owner', 'GET', '/api/audit-logs');
    expect(log[0]).toMatchObject({ action: 'remove_option', label: 'Guest house', userEmail: 'editor@example.org' });
    expect(log.some((l: { action: string; label: string }) => l.action === 'reserve' && l.label === 'Asha Patel')).toBe(true);
  });

  describe('events', () => {
    let other = '';
    const NEW = { name: 'Shibir', place: 'Surat', startDate: addDays(now, -3), endDate: now };

    it('checks an event’s name, place and days', async () => {
      for (const wrong of [{ name: ' ' }, { place: '' }, { startDate: '' }, { endDate: addDays(now, -4) }, { endDate: 'soon' }]) {
        expect((await api.call('owner', 'POST', '/api/events', { ...NEW, ...wrong })).status, JSON.stringify(wrong)).toBe(400);
      }
      for (const who of ['editor', 'desk', 'viewer'] as const) {
        expect((await api.call(who, 'POST', '/api/events', NEW)).status).toBe(403);
        expect((await api.call(who, 'DELETE', `/api/events/${main}`, { name: 'Mahotsav 2026' })).status).toBe(403);
      }
    });

    it('starts empty and shares nothing with another event', async () => {
      other = (await ok('owner', 'POST', '/api/events', NEW)).id;
      for (const path of ['/api/rooms', '/api/bookings/active', '/api/maintenance', '/api/staff']) expect(await ok('owner', 'GET', path, undefined, other), path).toEqual([]);
      expect((await ok('owner', 'GET', '/api/bookings', undefined, other)).total).toBe(0);
      expect((await ok('owner', 'GET', '/api/reports', undefined, other)).totals).toEqual({ checkIns: 0, checkOuts: 0, pending: 0 });
      expect((await ok('owner', 'GET', '/api/dashboard', undefined, other)).rooms).toEqual([]);
      expect((await ok('owner', 'GET', '/api/settings', undefined, other)).roomTypes).toContain('VIP');

      // The same room number, full in one event and free in the other
      await ok('owner', 'POST', '/api/rooms', { number: 'SAME-1', capacity: 1 });
      await ok('owner', 'POST', '/api/rooms', { number: 'SAME-1', capacity: 1 }, other);
      const mine = await ok('owner', 'POST', '/api/bookings', guest({ roomNo: 'SAME-1' }));
      const theirs = await ok('owner', 'POST', '/api/bookings', guest({ roomNo: 'SAME-1', guestName: 'Only Here' }), other);
      expect((await ok('owner', 'GET', '/api/bookings', undefined, other)).data.map((b: { id: string }) => b.id)).toEqual([theirs.id]);
      expect((await ok('owner', 'GET', '/api/bookings?q=Only')).total).toBe(0);
      expect((await ok('owner', 'GET', '/api/audit-logs', undefined, other)).some((l: { entityId: string }) => l.entityId === mine.id)).toBe(false);
    });

    it('refuses to reach into one event from another', async () => {
      const room = (await ok('owner', 'GET', '/api/rooms', undefined, other))[0];
      const booking = (await ok('owner', 'GET', '/api/bookings', undefined, other)).data[0];
      const ticket = await ok('owner', 'POST', '/api/maintenance', { roomNo: 'SAME-1', description: 'Tap', priority: 'High' }, other);
      const member = await ok('owner', 'POST', '/api/staff', { name: 'Helper' }, other);
      for (const [method, path] of [
        ['PUT', `/api/rooms/${room.id}`], ['DELETE', `/api/rooms/${room.id}`], ['PUT', `/api/bookings/${booking.id}`],
        ['DELETE', `/api/bookings/${booking.id}`], ['POST', `/api/bookings/${booking.id}/check-out`], ['POST', `/api/bookings/${booking.id}/cancel`],
        ['PUT', `/api/maintenance/${ticket.id}`], ['DELETE', `/api/maintenance/${ticket.id}`], ['PUT', `/api/staff/${member.id}`], ['DELETE', `/api/staff/${member.id}`],
      ]) expect((await api.call('editor', method, path, { capacity: 9, name: 'X', description: 'X' })).status, `${method} ${path}`).toBe(404);
      expect((await ok('owner', 'GET', '/api/rooms')).find((r: { number: string }) => r.number === 'SAME-1').needsRepair).toBe(false);
    });

    it('lets people into their own events only, with a role in each', async () => {
      for (const who of ['editor', 'desk', 'viewer'] as const) {
        const res = await api.call(who, 'GET', '/api/rooms', undefined, other);
        expect([res.status, res.body.code], who).toEqual([403, 'NO_EVENT']);
      }
      for (const event of [crypto.randomUUID(), 'nonsense']) expect((await api.call('owner', 'GET', '/api/rooms', undefined, event)).body.code).toBe('NO_EVENT');

      // Editor in one, a Viewer with one page in the other
      const editor = await idOf('editor');
      const account = await ok('owner', 'PUT', `/api/users/${editor}`, { role: 'Viewer', permissions: { occupancy: true } }, other);
      expect(account.events.map((e: { id: string; role: string }) => [e.id === main ? 'main' : e.id === other ? 'other' : '', e.role]).filter(([e]: string[]) => e).sort())
        .toEqual([['main', 'Editor'], ['other', 'Viewer']]);
      expect((await api.call('editor', 'GET', '/api/dashboard', undefined, other)).status).toBe(200);
      expect((await api.call('editor', 'GET', '/api/bookings', undefined, other)).status).toBe(403);
      expect((await api.call('editor', 'POST', '/api/rooms', { number: 'NO-1', capacity: 1 }, other)).status).toBe(403);
      expect((await api.call('editor', 'GET', '/api/bookings')).status).toBe(200);
      expect((await ok('editor', 'GET', '/api/auth/me')).events.map((e: { id: string }) => e.id)).toEqual(expect.arrayContaining([main, other]));
      expect((await ok('desk', 'GET', '/api/auth/me')).events.map((e: { id: string }) => e.id)).not.toContain(other);

      await ok('owner', 'DELETE', `/api/users/${editor}`, undefined, other);
      expect((await api.call('editor', 'GET', '/api/dashboard', undefined, other)).status).toBe(403);
      expect((await api.call('editor', 'GET', '/api/dashboard')).status).toBe(200);
    });

    it('sets someone’s whole list of events at once', async () => {
      const place = (id: string, role: string, ...on: Permission[]) => ({ id, role, permissions: permissionSet(on) });
      const u = await ok('owner', 'POST', '/api/users', { email: 'many@example.org', name: 'Many', password: 'long enough', events: [place(main, 'Viewer', 'reports'), place(other, 'Editor', 'rooms', 'events')] });
      const only = await ok('owner', 'POST', '/api/users', { email: 'only-there@example.org', name: 'Only There', password: 'long enough', events: [place(other, 'Viewer', 'rooms')] });
      expect(await ok('desk', 'GET', '/api/names')).not.toHaveProperty(['only-there@example.org']);
      expect(await ok('owner', 'GET', '/api/names', undefined, other)).toMatchObject({ 'only-there@example.org': 'Only There', 'many@example.org': 'Many' });
      await ok('owner', 'DELETE', `/api/users/${only.id}`, undefined, other);
      const places = (a: { events: { id: string; role: string }[] }) => Object.fromEntries(a.events.map(e => [e.id, e.role]));
      expect(places(u)).toEqual({ [main]: 'Viewer', [other]: 'Editor' });
      // A change without the list leaves it alone; with it, a missing event is taken away
      expect(places(await ok('owner', 'PUT', `/api/users/${u.id}`, { name: 'Many More', role: 'Viewer', events: [place(main, 'Editor', 'history')] }))).toEqual({ [main]: 'Editor' });
      expect((await api.call('owner', 'PUT', `/api/users/${u.id}`, { events: [place(crypto.randomUUID(), 'Viewer')] })).body.code).toBe('NO_EVENT');
      expect((await api.call('owner', 'PUT', `/api/users/${u.id}`, { events: [place('nonsense', 'Viewer')] })).status).toBe(400);
      expect(places((await ok('owner', 'GET', '/api/users')).find((a: { id: string }) => a.id === u.id))).toEqual({ [main]: 'Editor' });
      expect((await api.call('owner', 'PUT', `/api/users/${u.id}`, { events: [place(main, 'Owner')] })).status).toBe(400);
      await ok('owner', 'DELETE', `/api/accounts/${u.id}`);
    });

    it('shows the Events page to those who have it, with their own events only', async () => {
      const mine = await ok('editor', 'GET', '/api/events');
      expect(mine.map((e: { id: string }) => e.id)).toContain(main);
      expect(mine.map((e: { id: string }) => e.id)).not.toContain(other);
      for (const [method, path] of [['POST', '/api/events'], ['PUT', `/api/events/${main}`], ['DELETE', `/api/events/${main}`]]) {
        expect((await api.call('editor', method, path, { name: 'X' })).status, method).toBe(403);
      }
    });

    it('lists past and running events for the Owner, and edits one', async () => {
      const list = await ok('owner', 'GET', '/api/events');
      const ids = list.map((e: { id: string }) => e.id);
      expect(ids.indexOf(main)).toBeLessThan(ids.indexOf(other));
      expect(list.find((e: { id: string }) => e.id === other)).toMatchObject({ name: 'Shibir', place: 'Surat', rooms: 1, bookings: 1, staying: 1, people: 0 });
      expect(await ok('owner', 'PUT', `/api/events/${other}`, { place: 'Vadodara' })).toMatchObject({ name: 'Shibir', place: 'Vadodara', startDate: NEW.startDate });
    });

    it('deletes an event with all its data, and nothing else', async () => {
      const before = (await ok('owner', 'GET', '/api/bookings')).total;
      expect((await api.call('owner', 'DELETE', `/api/events/${other}`, { name: 'shibir' })).status).toBe(400);
      await ok('owner', 'DELETE', `/api/events/${other}`, { name: 'Shibir' });
      expect((await api.call('owner', 'GET', '/api/rooms', undefined, other)).body.code).toBe('NO_EVENT');
      expect((await ok('owner', 'GET', '/api/events')).some((e: { id: string }) => e.id === other)).toBe(false);
      expect((await ok('owner', 'GET', '/api/bookings')).total).toBe(before);
      expect((await ok('owner', 'GET', '/api/audit-logs'))[0]).toMatchObject({ action: 'delete_event', label: 'Shibir' });
    });
  });

  describe('families', () => {
    const people = [{ guestName: 'Second Shah', gender: 'Female' }, { guestName: 'Third Shah', ageCategory: 'Child' }];
    const family = (over = {}) => guest({ roomNo: 'F-1', guestName: 'First Shah', city: 'Famtown', people, ...over });
    const all = async () => (await ok('editor', 'GET', '/api/bookings?city=Famtown')).data as { guestName: string; familyId: string; status: string; amountPaid: number; price: number; owes: Record<string, number>; bedding: Record<string, number> }[];

    it('books everyone on one form and shares one payment out', async () => {
      await ok('editor', 'POST', '/api/rooms', { number: 'F-1', capacity: 4, price: 300 });
      const lead = await ok('desk', 'POST', '/api/bookings', family({ paid: true, amountPaid: 700, paidVia: 'UPI', bedding: { Pillow: 3 }, notes: 'Ground floor' }));
      expect(lead).toMatchObject({ guestName: 'First Shah', bedding: { Pillow: 3 }, notes: 'Ground floor', paidVia: 'UPI' });
      const list = await all();
      expect(list).toHaveLength(3);
      expect(new Set(list.map(b => b.familyId))).toEqual(new Set([lead.familyId]));
      expect(list.reduce((n, b) => n + b.amountPaid, 0)).toBe(700);
      expect(list.filter(b => b.guestName !== 'First Shah')).toEqual([expect.objectContaining({ bedding: {}, notes: '', price: 300 }), expect.objectContaining({ bedding: {}, notes: '', price: 300 })]);
    });

    it('gives beds to all of them or to none', async () => {
      const before = (await all()).length;
      const full = await api.call('desk', 'POST', '/api/bookings', family());
      expect(full).toMatchObject({ status: 409, body: { code: 'ROOM_FULL' } });
      expect((await all()).length).toBe(before);
      expect((await api.call('desk', 'POST', '/api/bookings', family({ people: [{ guestName: '' }] }))).status).toBe(400);
      expect((await api.call('desk', 'POST', '/api/bookings', family({ people: Array(20).fill(people[0]) }))).status).toBe(400);
      expect((await api.call('desk', 'POST', '/api/bookings', family({ people: 'x' }))).status).toBe(400);
      expect((await all()).length).toBe(before);
    });

    it('checks one person out, or the rest of the family together', async () => {
      const [one, two] = await all() as unknown as { id: string }[];
      await ok('desk', 'POST', `/api/bookings/${one.id}/check-out`);
      expect((await all()).filter(b => b.status === 'Checked Out')).toHaveLength(1);
      await ok('desk', 'POST', `/api/bookings/${two.id}/check-out`, { family: true });
      expect((await all()).every(b => b.status === 'Checked Out')).toBe(true);
    });

    it('takes one payment for a reserved family as they arrive', async () => {
      const lead = await ok('desk', 'POST', '/api/bookings', family({ bookingType: 'Reservation', city: 'Resfam', estCheckIn: now }));
      expect(lead).toMatchObject({ status: 'Reserved', paid: false });
      expect((await api.call('desk', 'POST', `/api/bookings/${lead.id}/check-in`, { family: true, paid: true, amountPaid: -1 })).status).toBe(400);
      expect(await ok('desk', 'POST', `/api/bookings/${lead.id}/check-in`, { family: true, paid: true, amountPaid: 900, paidVia: 'Cash', bedding: { Blanket: 2 } })).toMatchObject({ status: 'Checked In', bedding: { Blanket: 2 } });
      const list = (await ok('editor', 'GET', '/api/bookings?city=Resfam')).data;
      expect(list.map((b: { status: string; amountPaid: number; paidVia: string }) => [b.status, b.amountPaid, b.paidVia])).toEqual(Array(3).fill(['Checked In', 300, 'Cash']));
      expect((await api.call('desk', 'POST', `/api/bookings/${lead.id}/payment`, { family: true, amountPaid: 900 })).status).toBe(409);
      await ok('desk', 'POST', `/api/bookings/${lead.id}/check-out`, { family: true });
    });

    it('never loses a rupee when the amount doesn’t divide evenly', async () => {
      const lead = await ok('desk', 'POST', '/api/bookings', family({ city: 'Oddfam' }));
      await ok('desk', 'POST', `/api/bookings/${lead.id}/payment`, { family: true, amountPaid: 1000, paidVia: 'UPI' });
      const list = (await ok('editor', 'GET', '/api/bookings?city=Oddfam')).data as { amountPaid: number; paid: boolean }[];
      expect(list.reduce((n, b) => n + b.amountPaid, 0)).toBe(1000);
      expect(list.every(b => b.paid)).toBe(true);
      await ok('desk', 'POST', `/api/bookings/${lead.id}/check-out`, { family: true });
    });
  });

  describe('a guest’s pass', () => {
    it('finds everyone in the booking, for the desk of that event only', async () => {
      await ok('editor', 'POST', '/api/rooms', { number: 'PS-1', capacity: 4 });
      const lead = await ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'PS-1', guestName: 'Pass Asha', bookingType: 'Reservation', estCheckIn: now, people: [{ guestName: 'Pass Nita', gender: 'Female' }] }));
      const pass = (id: string, who: Who = 'desk', event = main) => api.call(who, 'GET', `/api/bookings/${id}/pass`, undefined, event);
      const names = (r: Result) => r.body.map((b: { guestName: string; status: string }) => `${b.guestName} ${b.status}`);
      const found = await pass(lead.id);
      expect(names(found)).toEqual(['Pass Asha Reserved', 'Pass Nita Reserved']);
      // Any of them may show it
      expect(names(await pass(found.body[1].id))).toEqual(['Pass Nita Reserved', 'Pass Asha Reserved']);
      await ok('desk', 'POST', `/api/bookings/${lead.id}/check-in`);
      expect(names(await pass(lead.id))).toEqual(['Pass Asha Checked In', 'Pass Nita Reserved']);
      const alone = await ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'PS-1', guestName: 'Pass Alone', bookingType: 'Reservation', estCheckIn: now }));
      expect(names(await pass(alone.id))).toEqual(['Pass Alone Reserved']);

      expect((await pass(lead.id, 'viewer')).status).toBe(403);
      const other = await ok('owner', 'POST', '/api/events', { name: 'Pass event', place: 'Surat', startDate: now, endDate: now });
      for (const [id, event] of [[lead.id, other.id], [crypto.randomUUID(), main], ['not-an-id', main]]) expect((await pass(id, 'owner', event)).status, id).toBe(404);
      await ok('owner', 'DELETE', `/api/events/${other.id}`, { name: 'Pass event' });
      await ok('editor', 'DELETE', `/api/bookings/${alone.id}`);
      expect((await pass(alone.id)).status).toBe(404);
    });
  });

  it('says when something in the event changed', async () => {
    const version = async (event = main) => (await ok('viewer', 'GET', '/api/changes', undefined, event)).version;
    const first = await version();
    expect(await version()).toBe(first);
    const room = await ok('editor', 'POST', '/api/rooms', { number: 'CH-1', capacity: 2 });
    const second = await version();
    expect(second).not.toBe(first);
    const b = await ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'CH-1' }));
    const third = await version();
    expect(third).not.toBe(second);
    await ok('editor', 'DELETE', `/api/bookings/${b.id}`);
    await ok('editor', 'DELETE', `/api/rooms/${room.id}`);
    expect(await version()).not.toBe(third);
    // Another event is not this one's business
    const now2 = await version();
    const other = await ok('owner', 'POST', '/api/events', { name: 'Elsewhere', place: 'Surat', startDate: now, endDate: now });
    await ok('owner', 'POST', '/api/rooms', { number: 'EL-1', capacity: 1 }, other.id);
    expect(await version()).toBe(now2);
    await ok('owner', 'DELETE', `/api/events/${other.id}`, { name: 'Elsewhere' });
  });

  describe('a backup of an event', () => {
    it('holds everything in that event and nothing of another, for Owners only', async () => {
      const [first, second] = [await ok('owner', 'POST', '/api/events', { name: 'Kept', place: 'Surat', startDate: now, endDate: now }), await ok('owner', 'POST', '/api/events', { name: 'Not kept', place: 'Surat', startDate: now, endDate: now })];
      for (const [e, n] of [[first, 'K-1'], [second, 'N-1']] as const) {
        await ok('owner', 'POST', '/api/rooms', { number: n, capacity: 2, price: 200 }, e.id);
        const b = await ok('owner', 'POST', '/api/bookings', guest({ roomNo: n, guestName: `Guest ${n[0]}`, paid: true, amountPaid: 150, paidVia: 'UPI' }), e.id);
        await ok('owner', 'POST', `/api/bookings/${b.id}/check-out`, {}, e.id);
        await ok('owner', 'POST', '/api/maintenance', { roomNo: n, category: 'Cleaning', description: `Dust in ${n}`, priority: 'Low' }, e.id);
        await ok('owner', 'POST', '/api/staff', { name: `Helper ${n[0]}` }, e.id);
      }
      await ok('owner', 'PUT', '/api/settings', { key: 'beddingKinds', add: 'Pillow' }, first.id);
      await ok('owner', 'POST', '/api/bedding', { date: now, items: { Pillow: 7 } }, first.id);
      const path = `/api/events/${first.id}/backup`;
      const kept = await ok('owner', 'GET', path);
      expect(kept).toMatchObject({
        event: { name: 'Kept', place: 'Surat' }, rooms: [{ number: 'K-1' }], bookings: [{ guestName: 'Guest K', status: 'Checked Out', receipts: [{ amount: 150, via: 'UPI' }] }],
        tickets: [{ description: 'Dust in K-1' }], staff: [{ name: 'Helper K' }], lots: [{ items: { Pillow: 7 } }], requests: [], users: [], settings: { beddingKinds: ['Pillow'] },
      });
      expect(JSON.stringify(kept)).not.toMatch(/N-1|Guest N|Helper N/);
      expect(JSON.stringify(kept)).not.toMatch(/password|hash/i);
      expect((await ok('owner', 'GET', `/api/events/${main}/backup`)).users.map((u: { email: string }) => u.email)).toContain('desk@example.org');
      for (const who of ['editor', 'desk', 'viewer'] as const) expect((await api.call(who, 'GET', path)).status).toBe(403);
      for (const id of [crypto.randomUUID(), 'nothing']) expect((await api.call('owner', 'GET', `/api/events/${id}/backup`)).status).toBe(404);
      for (const e of [first, second]) await ok('owner', 'DELETE', `/api/events/${e.id}`, { name: e.name });
    });
  });

  describe('cash and UPI', () => {
    it('counts each kind of payment apart', async () => {
      const before = await ok('desk', 'GET', '/api/dashboard');
      await ok('editor', 'POST', '/api/rooms', { number: 'U-1', capacity: 20, price: 100 });
      const book = (over: object) => ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'U-1', city: 'Paykind', paid: true, ...over }));
      await book({ paidVia: 'Cash' });
      const upi = await book({ paidVia: 'UPI', amountPaid: 80 });
      const old = await book({ amountPaid: 30 });
      expect(old.paidVia).toBe('');
      expect((await api.call('desk', 'POST', '/api/bookings', guest({ roomNo: 'U-1', paid: true, paidVia: 'Card' }))).status).toBe(400);
      const report = async () => ok('viewer', 'GET', '/api/reports?city=Paykind');
      const r = await report();
      expect(r.money).toMatchObject({ collected: 210, cash: 100, upi: 80 });
      expect(r.daily.at(-1)).toMatchObject({ collected: 210, cash: 100, upi: 80 });
      const after = await ok('desk', 'GET', '/api/dashboard');
      expect([after.collected - before.collected, after.collectedUpi - before.collectedUpi]).toEqual([210, 80]);
      // A wrong kind can be put right without a new payment date
      expect(await ok('editor', 'PUT', `/api/bookings/${upi.id}`, { paid: true, amountPaid: 80, paidVia: 'Cash' })).toMatchObject({ paidVia: 'Cash', paidBy: 'desk@example.org' });
      expect((await report()).money).toMatchObject({ cash: 180, upi: 0 });
    });

    it('lets only an Owner say where UPI payments go', async () => {
      const upi = { key: 'upi', value: { id: 'loyadham@examplebank', name: 'Loyadham' } };
      expect((await api.call('editor', 'PUT', '/api/settings', upi)).status).toBe(403);
      expect((await api.call('owner', 'PUT', '/api/settings', { key: 'upi', value: { id: 'not an id' } })).status).toBe(400);
      await ok('owner', 'PUT', '/api/settings', upi);
      expect((await ok('desk', 'GET', '/api/settings')).upi).toEqual(upi.value);
      await ok('owner', 'PUT', '/api/settings', { key: 'upi', value: { id: '' } });
      expect((await ok('desk', 'GET', '/api/settings')).upi).toEqual({ id: '', name: '' });
    });
  });

  it('follows bedding out, back and missing', async () => {
    const before = await ok('desk', 'GET', '/api/bedding');
    expect(before.stock).toEqual({});
    await ok('editor', 'POST', '/api/bedding', { items: { Mattress: 50, Pillow: 40, Blanket: 30 } });
    await ok('editor', 'POST', '/api/rooms', { number: 'B-1', capacity: 9 });
    const b = await ok('desk', 'POST', '/api/bookings', guest({ roomNo: 'B-1', guestName: 'Bedding Guest', bedding: { Mattress: 2, Pillow: 2 } }));
    const out = await ok('desk', 'GET', '/api/bedding');
    expect(out.stock).toEqual({ Mattress: 50, Pillow: 40, Blanket: 30 });
    expect([out.out.Mattress - (before.out.Mattress ?? 0), out.out.Pillow - (before.out.Pillow ?? 0)]).toEqual([2, 2]);
    // More than was given can't go missing
    const gone = await ok('desk', 'POST', `/api/bookings/${b.id}/check-out`, { missing: { Mattress: 0, Pillow: 9, Blanket: 5 } });
    expect(gone).toMatchObject({ status: 'Checked Out', owes: { Pillow: 2 } });
    const left = await ok('desk', 'GET', '/api/bedding');
    expect(left.missing.Pillow - (before.missing.Pillow ?? 0)).toBe(2);
    expect(left.guests.map((g: { guestName: string }) => g.guestName)).toContain('Bedding Guest');
    expect((await api.call('viewer', 'GET', '/api/bedding')).status).toBe(403);
    await ok('desk', 'POST', `/api/bookings/${b.id}/bedding-back`);
    expect((await ok('desk', 'GET', '/api/bedding')).missing).toEqual(before.missing);
  });

  it('has its own kinds of bedding in each event', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Bedding event', place: 'Surat', startDate: now, endDate: now });
    const set = (change: object, who: Who = 'owner') => api.call(who, 'PUT', '/api/settings', { key: 'beddingKinds', ...change }, event.id);
    const here = (method: string, path: string, body?: unknown) => ok('owner', method, path, body, event.id);
    expect((await here('GET', '/api/settings')).beddingKinds).toEqual([]);
    expect((await api.call('desk', 'PUT', '/api/settings', { key: 'beddingKinds', add: 'Sheet' })).status).toBe(403);
    await here('POST', '/api/rooms', { number: 'BK-1', capacity: 9 });

    // With no list at all, a file and a form still go through
    expect((await here('POST', '/api/bookings', guest({ roomNo: 'BK-1', guestName: 'No Bedding' }))).bedding).toEqual({});
    expect(await here('POST', '/api/bookings/import', { rows: [{ roomNo: 'BK-1', guestName: 'Filed', arrive: now, bedding: {} }] })).toMatchObject({ saved: 1, errors: [] });
    expect((await here('POST', '/api/bookings/import', { rows: [{ roomNo: 'BK-1', guestName: 'Filed', arrive: now, bedding: { Pillow: 1 } }] })).errors).toHaveLength(1);

    for (const add of ['Pillow', ' Mosquito  net ']) expect((await set({ add })).status).toBe(200);
    const b = await here('POST', '/api/bookings', guest({ roomNo: 'BK-1', guestName: 'Net Guest', bedding: { 'Mosquito net': 1, Pillow: 2 } }));
    expect(b.bedding).toEqual({ Pillow: 2, 'Mosquito net': 1 });
    expect((await api.call('owner', 'POST', '/api/bookings', guest({ roomNo: 'BK-1', bedding: { Blanket: 1 } }), event.id)).body.error).toContain('Blanket isn’t in this event');
    expect((await here('POST', '/api/bookings/import', { rows: [{ roomNo: 'BK-1', guestName: 'Filed too', arrive: now, bedding: { Pillow: 1, 'Mosquito net': '' } }] })).saved).toBe(1);
    await here('POST', '/api/bedding', { items: { Pillow: 20 } });

    // In use: a new name shows everywhere at once
    expect((await here('GET', '/api/settings/uses')).beddingKinds).toEqual({ Pillow: { booking: 2, lot: 1 }, 'Mosquito net': { booking: 1 } });
    expect((await set({ rename: 'Pillow', to: 'mosquito NET' })).status).toBe(409);
    expect((await set({ rename: 'Pillow', to: 'Cushion' })).body.value).toEqual(['Cushion', 'Mosquito net']);
    expect(await here('GET', '/api/bedding')).toMatchObject({ stock: { Cushion: 20 }, out: { Cushion: 2, 'Mosquito net': 1 } });
    expect((await here('POST', `/api/bookings/${b.id}/check-out`, { missing: { Cushion: 1 } })).owes).toEqual({ Cushion: 1 });
    await set({ rename: 'Cushion', to: 'cushion' });
    expect((await here('GET', '/api/bedding')).missing).toEqual({ cushion: 1 });

    // Nothing uses this one, and an event can have ten
    expect((await set({ add: 'Sheet' })).body.value).toHaveLength(3);
    expect((await set({ remove: 'Sheet' })).body.value).toEqual(['cushion', 'Mosquito net']);
    for (let i = 3; i <= 10; i++) expect((await set({ add: `Kind ${i}` })).status).toBe(200);
    expect((await set({ add: 'Eleventh' })).status).toBe(400);

    // One that guests have can go too. They keep it until it is back, and new bookings can't have it.
    for (let i = 3; i <= 10; i++) await set({ remove: `Kind ${i}` });
    await here('POST', '/api/bedding', { items: { cushion: 1, 'Mosquito net': 5 } });
    const late = await here('POST', '/api/bookings', guest({ roomNo: 'BK-1', guestName: 'Late Guest', bedding: { cushion: 2, 'Mosquito net': 1 } }));
    expect((await set({ remove: 'cushion' })).body.value).toEqual(['Mosquito net']);
    expect((await api.call('owner', 'POST', '/api/bookings', guest({ roomNo: 'BK-1', bedding: { cushion: 1 } }), event.id)).status).toBe(400);
    expect((await here('GET', '/api/bedding')).out).toEqual({ cushion: 2, 'Mosquito net': 1 });
    expect((await here('PUT', `/api/bookings/${late.id}`, { notes: 'By the door' })).bedding).toEqual({ cushion: 2, 'Mosquito net': 1 });
    expect((await here('POST', `/api/bookings/${late.id}/check-out`, { missing: { cushion: 1 } })).owes).toEqual({ cushion: 1 });
    await here('POST', `/api/bookings/${late.id}/bedding-back`);
    // Its stock doesn't go along to another event, and is there again when the kind is
    const after = await ok('owner', 'POST', '/api/events', { name: 'After it', place: 'Surat', startDate: now, endDate: now });
    await ok('owner', 'POST', `/api/events/${after.id}/copy`, { from: event.id });
    expect((await ok('owner', 'GET', '/api/settings', undefined, after.id)).beddingKinds).toEqual(['Mosquito net']);
    expect((await ok('owner', 'GET', '/api/bedding', undefined, after.id)).stock).toEqual({ 'Mosquito net': 5 });
    await ok('owner', 'DELETE', `/api/events/${after.id}`, { name: after.name });
    expect((await set({ add: 'cushion' })).body.value).toEqual(['Mosquito net', 'cushion']);
    expect((await here('GET', '/api/bedding')).stock).toEqual({ cushion: 21, 'Mosquito net': 5 });

    // Another event takes the list and the stock over
    const next = await ok('owner', 'POST', '/api/events', { name: 'Next one', place: 'Surat', startDate: now, endDate: now });
    await ok('owner', 'POST', `/api/events/${next.id}/copy`, { from: main });
    expect((await ok('owner', 'GET', '/api/settings', undefined, next.id)).beddingKinds).toEqual(KINDS);
    for (const e of [event, next]) await ok('owner', 'DELETE', `/api/events/${e.id}`, { name: e.name });
  });

  it('renames a room type or service kind everywhere, and keeps what is in use', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Lists', place: 'Surat', startDate: now, endDate: now });
    const set = (change: object) => api.call('owner', 'PUT', '/api/settings', change, event.id);
    const here = (method: string, path: string, body?: unknown) => ok('owner', method, path, body, event.id);
    const room = await here('POST', '/api/rooms', { number: 'L-1', capacity: 2, type: 'vip' });
    expect(room.type).toBe('VIP');
    const wrong = { number: 'L-2', capacity: 2, type: 'Palace' };
    expect((await api.call('owner', 'POST', '/api/rooms', wrong, event.id)).body.error).toContain('Palace isn’t in this event’s room types');
    expect((await here('POST', '/api/rooms/import', { rows: [wrong] })).errors[0].message).toContain('Palace');
    const ticket = await here('POST', '/api/maintenance', { roomNo: 'L-1', description: 'Leak', category: 'Plumbing' });
    expect((await api.call('owner', 'POST', '/api/maintenance', { roomNo: 'L-1', description: 'Leak', category: 'Magic' }, event.id)).status).toBe(400);
    expect(await here('GET', '/api/settings/uses')).toMatchObject({ roomTypes: { VIP: { room: 1 } }, maintCategories: { Plumbing: { ticket: 1 } }, badges: {} });
    expect((await set({ key: 'roomTypes', remove: 'VIP' })).body.error).toContain('VIP is used by 1 room,');
    expect((await set({ key: 'maintCategories', remove: 'Plumbing' })).body.error).toContain('used by 1 ticket,');

    await set({ key: 'roomTypes', rename: 'VIP', to: 'Suite' });
    await set({ key: 'maintCategories', rename: 'Plumbing', to: 'Water' });
    expect((await here('GET', '/api/rooms'))[0].type).toBe('Suite');
    expect((await here('GET', '/api/maintenance'))[0].category).toBe('Water');
    expect((await here('GET', '/api/settings')).roomTypes).toContain('Suite');
    // Another event has its own
    expect((await ok('owner', 'GET', '/api/settings')).roomTypes).toContain('VIP');

    // Free again once the room and the ticket are gone, but one entry stays
    await here('DELETE', `/api/rooms/${room.id}`);
    await here('DELETE', `/api/maintenance/${ticket.id}`);
    const { roomTypes } = await here('GET', '/api/settings');
    for (const remove of roomTypes.slice(1)) expect((await set({ key: 'roomTypes', remove })).status, remove).toBe(200);
    expect((await set({ key: 'roomTypes', remove: roomTypes[0] })).status).toBe(400);
    await ok('owner', 'DELETE', `/api/events/${event.id}`, { name: 'Lists' });
  });

  it('keeps badges and bedding fully apart', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Apart', place: 'Surat', startDate: now, endDate: now });
    const set = (key: string, change: object) => ok('owner', 'PUT', '/api/settings', { key, ...change }, event.id);
    const lists = async () => { const s = await ok('owner', 'GET', '/api/settings', undefined, event.id); return { badges: s.badges, bedding: s.beddingKinds }; };
    const here = (method: string, path: string, body?: unknown) => ok('owner', method, path, body, event.id);
    await here('POST', '/api/rooms', { number: 'P-1', capacity: 9 });

    await set('badges', { add: 'VIP' });
    expect(await lists()).toEqual({ badges: ['VIP'], bedding: [] });
    const star = await here('POST', '/api/bookings', guest({ roomNo: 'P-1', guestName: 'Star', badge: 'VIP' }));
    expect([star.badge, star.bedding]).toEqual(['VIP', {}]);
    expect(await here('GET', '/api/bedding')).toMatchObject({ stock: {}, out: {}, missing: {} });

    // Even with the same name in both, each goes its own way
    await set('beddingKinds', { add: 'VIP' });
    await set('beddingKinds', { add: 'Pillow' });
    const plain = await here('PUT', `/api/bookings/${star.id}`, { bedding: { VIP: 1, Pillow: 2 } });
    expect([plain.badge, plain.bedding]).toEqual(['VIP', { VIP: 1, Pillow: 2 }]);
    await set('beddingKinds', { rename: 'VIP', to: 'Quilt' });
    expect(await lists()).toEqual({ badges: ['VIP'], bedding: ['Quilt', 'Pillow'] });
    await set('badges', { rename: 'VIP', to: 'Star' });
    const [after] = await here('GET', '/api/bookings/active');
    expect([after.badge, after.bedding]).toEqual(['Star', { Quilt: 1, Pillow: 2 }]);
    expect((await here('PUT', `/api/bookings/${star.id}`, { badge: '' })).bedding).toEqual({ Quilt: 1, Pillow: 2 });
    await set('badges', { remove: 'Star' });
    expect(await lists()).toEqual({ badges: [], bedding: ['Quilt', 'Pillow'] });
    await ok('owner', 'DELETE', `/api/events/${event.id}`, { name: 'Apart' });
  });

  it('lets nobody change an event after its last day', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Over', place: 'Surat', startDate: addDays(now, -5), endDate: now });
    const call = (method: string, path: string, body?: unknown) => api.call('owner', method, path, body, event.id);
    // On its last day everything still works
    const room = (await call('POST', '/api/rooms', { number: 'O-1', capacity: 4 })).body;
    const b = (await call('POST', '/api/bookings', guest({ roomNo: 'O-1', guestName: 'Still Here' }))).body;
    const { id, ...info } = event;
    await ok('owner', 'PUT', `/api/events/${id}`, { ...info, endDate: addDays(now, -1) });

    for (const [method, path, body] of [
      ['POST', '/api/rooms', { number: 'O-2', capacity: 4 }], ['PUT', `/api/rooms/${room.id}`, { capacity: 5 }], ['DELETE', `/api/rooms/${room.id}`], ['POST', '/api/rooms/import', { rows: [{ number: 'O-3', capacity: 1 }] }],
      ['POST', '/api/bookings', guest({ roomNo: 'O-1' })], ['PUT', `/api/bookings/${b.id}`, { notes: 'x' }], ['POST', `/api/bookings/${b.id}/check-out`], ['DELETE', `/api/bookings/${b.id}`],
      ['POST', '/api/bookings/mass', { ids: [b.id], action: 'check_out', date: addDays(now, -1) }], ['POST', '/api/bedding', { items: { Pillow: 1 } }],
      ['POST', '/api/maintenance', { roomNo: 'O-1', description: 'Leak' }], ['POST', '/api/staff', { name: 'New Person' }], ['PUT', '/api/settings', { key: 'badges', add: 'VIP' }], ['PUT', '/api/requests/link', { open: true }],
      ['POST', `/api/events/${id}/copy`, { from: main }],
    ] as [string, string, unknown?][]) {
      expect(await call(method, path, body), `${method} ${path}`).toMatchObject({ status: 403, body: { code: 'EVENT_OVER', error: expect.stringContaining('This event ended on') } });
    }
    // Nothing changed, and everything can still be read
    expect((await call('GET', '/api/rooms')).body).toHaveLength(1);
    expect((await call('GET', '/api/bookings')).body.data[0]).toMatchObject({ guestName: 'Still Here', status: 'Checked In' });
    for (const path of ['/api/dashboard', '/api/reports', '/api/maintenance', '/api/staff', '/api/settings', '/api/bedding', '/api/requests', '/api/audit-logs']) expect((await call('GET', path)).status, path).toBe(200);

    // With a later last day it goes on
    await ok('owner', 'PUT', `/api/events/${id}`, { ...info, endDate: now });
    expect((await call('POST', `/api/bookings/${b.id}/check-out`)).status).toBe(200);
    await ok('owner', 'DELETE', `/api/events/${id}`, { name: 'Over' });
  });

  it('changes many guests at once', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Many', place: 'Surat', startDate: now, endDate: now });
    const here = (method: string, path: string, body?: unknown) => ok('owner', method, path, body, event.id);
    const mass = (body: object) => api.call('owner', 'POST', '/api/bookings/mass', body, event.id);
    const all = async (): Promise<Record<string, Record<string, unknown>>> => Object.fromEntries((await here('GET', '/api/bookings?pageSize=200')).data.map((b: { guestName: string }) => [b.guestName, b]));
    for (const number of ['M-1', 'M-2']) await here('POST', '/api/rooms', { number, capacity: 9, price: 100 });
    for (const add of ['VIP', 'IMP']) await here('PUT', '/api/settings', { key: 'badges', add });
    const ids: string[] = [];
    for (const [guestName, body] of Object.entries({
      Staying: { roomNo: 'M-1', checkIn: addDays(now, -3) }, Today: { roomNo: 'M-1', checkIn: now },
      Coming: { roomNo: 'M-2', bookingType: 'Reservation', estCheckIn: addDays(now, 2), estCheckOut: addDays(now, 4) },
      Late: { roomNo: 'M-2', bookingType: 'Reservation', estCheckIn: addDays(now, -4), estCheckOut: addDays(now, -2) },
    })) ids.push((await here('POST', '/api/bookings', guest({ guestName, ...body }))).id);
    const [staying, , coming, late] = ids;

    for (const wrong of [{ ids }, { ids, action: 'delete' }, { ids: [], action: 'badge', badge: 'VIP' }, { ids, action: 'badge', badge: 'Unknown' }, { ids, action: 'check_in' }, { ids, action: 'check_out', date: addDays(now, 1) }]) {
      expect((await mass(wrong)).status, JSON.stringify(wrong)).toBe(400);
    }

    // Everyone in a room gets it: nothing to ask. Only one of them: asked, as anywhere else.
    expect((await mass({ ids, action: 'badge', badge: 'VIP' })).body).toEqual({ saved: 4, skipped: 0 });
    expect(Object.values(await all()).map(b => b.badge)).toEqual(['VIP', 'VIP', 'VIP', 'VIP']);
    expect((await mass({ ids: [staying], action: 'badge', badge: '' })).body.code).toBe('ROOM_KEPT');
    expect((await mass({ ids: [staying], action: 'badge', badge: 'IMP' })).body).toEqual({ saved: 1, skipped: 0 });
    expect((await mass({ ids: [staying], action: 'badge', badge: '', force: true })).status).toBe(200);
    expect((await mass({ ids: [coming, late], action: 'badge', badge: '' })).body).toEqual({ saved: 2, skipped: 0 });

    // Only reservations check in, with the day that was chosen
    expect((await mass({ ids, action: 'check_in', date: addDays(now, -1) })).body).toEqual({ saved: 2, skipped: 2 });
    expect((await all()).Coming).toMatchObject({ status: 'Checked In', checkIn: addDays(now, -1), estCheckOut: addDays(now, 4) });
    expect((await all()).Late).toMatchObject({ status: 'Checked In', estCheckOut: '' });
    expect((await mass({ ids, action: 'check_in', date: now })).status).toBe(409);

    // All or none: one of them arrived after that day
    expect((await mass({ ids, action: 'check_out', date: addDays(now, -1) })).body.error).toBe('These guests arrived after that day: Today');
    expect((await all()).Staying.status).toBe('Checked In');
    expect((await mass({ ids: [staying, coming, crypto.randomUUID()], action: 'check_out', date: addDays(now, -1) })).body).toEqual({ saved: 2, skipped: 1 });
    expect((await all()).Staying).toMatchObject({ status: 'Checked Out', checkOut: addDays(now, -1), daysStay: 2, price: 100, paid: false });
    expect((await here('GET', '/api/audit-logs')).slice(0, 2).map((l: { action: string }) => l.action)).toEqual(['check_out', 'check_out']);
    // Another event's guests are out of reach
    expect((await api.call('owner', 'POST', '/api/bookings/mass', { ids, action: 'check_out', date: now })).status).toBe(409);
    await ok('owner', 'DELETE', `/api/events/${event.id}`, { name: 'Many' });
  });

  it('leaves no old name behind when guests are added during a rename', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Busy', place: 'Surat', startDate: now, endDate: now });
    const set = (change: object) => api.call('owner', 'PUT', '/api/settings', change, event.id);
    await ok('owner', 'POST', '/api/rooms', { number: 'B-1', capacity: 99 }, event.id);
    await set({ key: 'beddingKinds', add: 'Pillow' });
    await set({ key: 'badges', add: 'VIP' });
    const all = await Promise.all(Array.from({ length: 12 }, async (_, i) => {
      const kind = i % 4 === 2 && set({ key: 'beddingKinds', rename: 'Pillow', to: 'Cushion' });
      const badge = i % 4 === 3 && set({ key: 'badges', rename: 'VIP', to: 'Star' });
      return (await (kind || badge || api.call('owner', 'POST', '/api/bookings', guest({ roomNo: 'B-1', guestName: `Guest ${i}`, badge: 'VIP', bedding: { Pillow: 1 } }), event.id))).status;
    }));
    expect(all.filter(status => ![200, 201, 400, 409].includes(status))).toEqual([]);
    const uses = await ok('owner', 'GET', '/api/settings/uses', undefined, event.id);
    for (const names of [Object.keys(uses.beddingKinds), Object.keys(uses.badges)]) expect(['', 'Cushion', 'Star']).toContain(names.join());
    await ok('owner', 'DELETE', `/api/events/${event.id}`, { name: 'Busy' });
  });

  it('marks important guests, and asks before others share their room', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Badges', place: 'Surat', startDate: now, endDate: now });
    const set = (change: object) => api.call('owner', 'PUT', '/api/settings', { key: 'badges', ...change }, event.id);
    const here = (method: string, path: string, body?: unknown) => ok('owner', method, path, body, event.id);
    const book = (body: object) => api.call('owner', 'POST', '/api/bookings', guest(body), event.id);
    const badgesIn = async (number: string) => (await here('GET', '/api/rooms')).find((r: { number: string }) => r.number === number).badges;
    for (const number of ['V-1', 'V-2', 'V-3']) await here('POST', '/api/rooms', { number, capacity: 6 });
    expect((await book({ roomNo: 'V-1', badge: 'VIP' })).body.error).toContain('VIP isn’t in this event’s badges');
    await set({ add: 'VIP' });
    await set({ add: 'Speaker' });

    const vip = (await book({ roomNo: 'V-1', guestName: 'Main Guest', badge: 'vip' })).body;
    expect(vip.badge).toBe('VIP');
    expect(await badgesIn('V-1')).toEqual(['VIP']);
    expect((await here('GET', '/api/dashboard')).rooms.map((r: { badges: string[] }) => r.badges)).toEqual([['VIP'], [], []]);
    expect((await here('GET', '/api/bookings?badge=VIP')).total).toBe(1);

    // By chance: asked. On purpose: allowed.
    const general = { roomNo: 'V-1', guestName: 'General Guest' };
    expect(await book(general)).toMatchObject({ status: 409, body: { code: 'ROOM_KEPT', error: 'Room V-1 is for Main Guest (VIP). Without a badge: General Guest' } });
    expect((await book({ roomNo: 'V-1', guestName: 'Second Star', badge: 'Speaker' })).status).toBe(201);
    expect(await badgesIn('V-1')).toEqual(['Speaker', 'VIP']);
    expect((await book({ ...general, force: true })).status).toBe(201);
    expect((await here('POST', '/api/bookings/import', { rows: [{ roomNo: 'V-1', guestName: 'From File', arrive: now }] })).errors[0].message).toContain('Room V-1 is for');

    // The other way round, by moving and by giving a badge
    const plain = (await book({ roomNo: 'V-2', guestName: 'Plain One' })).body;
    const other = (await book({ roomNo: 'V-2', guestName: 'Plain Two' })).body;
    const edit = (id: string, body: object) => api.call('owner', 'PUT', `/api/bookings/${id}`, body, event.id);
    expect((await edit(vip.id, { roomNo: 'V-2' })).body).toMatchObject({ code: 'ROOM_KEPT', error: 'Main Guest (VIP) would share room V-2 with guests without a badge: Plain One, Plain Two' });
    expect((await edit(other.id, { badge: 'Speaker' })).body.code).toBe('ROOM_KEPT');
    expect((await edit(other.id, { roomNo: 'V-1' })).body.code).toBe('ROOM_KEPT');
    expect((await edit(plain.id, { notes: 'Late' })).status).toBe(200);
    expect((await edit(other.id, { badge: 'Speaker', force: true })).body.badge).toBe('Speaker');

    // A family comes together, so nobody is asked about them, now or when one more of them moves in
    const family = (await book({ roomNo: 'V-3', guestName: 'Father', badge: 'VIP', people: [{ guestName: 'Son', gender: 'Male', badge: '' }, { guestName: 'Brother', gender: 'Male' }] })).body;
    const three = (await here('GET', '/api/bookings/active')).filter((b: { familyId: string }) => b.familyId === family.familyId);
    expect(Object.fromEntries(three.map((b: { guestName: string; badge: string }) => [b.guestName, b.badge]))).toEqual({ Father: 'VIP', Son: '', Brother: 'VIP' });
    const son = three.find((b: { guestName: string }) => b.guestName === 'Son').id;
    expect((await edit(son, { roomNo: 'V-2', force: true })).status).toBe(200);
    expect((await edit(son, { roomNo: 'V-3' })).status).toBe(200);
    expect((await here('POST', '/api/bookings/import', { rows: [
      { roomNo: 'V-3', guestName: 'Guru', arrive: now, badge: 'speaker', family: 'S' }, { roomNo: 'V-3', guestName: 'Helper', arrive: now, family: 'S' },
    ] })).errors).toMatchObject([{ row: 3 }]);

    // Full and kept in one question
    for (let i = 0; i < 3; i++) expect((await book({ roomNo: 'V-3', guestName: `Star ${i}`, badge: 'VIP' })).status).toBe(201);
    expect((await book({ roomNo: 'V-3', guestName: 'Too Many' })).body.code).toBe('ROOM_FULL ROOM_KEPT');

    expect((await set({ remove: 'VIP' })).body.error).toContain('VIP is used by 6 bookings,');
    await set({ rename: 'VIP', to: 'Mukhya mehman' });
    expect(await badgesIn('V-3')).toEqual(['Mukhya mehman']);
    // Those who left keep theirs, but the room is free for anyone
    for (const b of (await here('GET', '/api/bookings/active')).filter((b: { roomNo: string }) => b.roomNo === 'V-1')) await here('POST', `/api/bookings/${b.id}/check-out`);
    expect(await badgesIn('V-1')).toEqual([]);
    expect((await book({ ...general, guestName: 'Later Guest' })).status).toBe(201);
    await ok('owner', 'DELETE', `/api/events/${event.id}`, { name: 'Badges' });
  });

  it('counts beds by date, only where an event switched that on', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Dated', place: 'Surat', startDate: now, endDate: addDays(now, 30) });
    const day = (n: number) => addDays(now, n);
    const shown = (n: number) => day(n).split('-').reverse().join('/');
    const here = (method: string, path: string, body?: unknown) => ok('owner', method, path, body, event.id);
    const call = (method: string, path: string, body?: unknown, who: Who = 'owner') => api.call(who, method, path, body, event.id);
    const reserve = (from: number, to: number | null, over = {}) =>
      call('POST', '/api/bookings', guest({ bookingType: 'Reservation', roomNo: 'D-1', checkIn: '', estCheckIn: day(from), estCheckOut: to === null ? '' : day(to), ...over }));
    const room = async () => (await here('GET', '/api/rooms')).find((r: { number: string }) => r.number === 'D-1');
    const byDate = (value: boolean) => here('PUT', '/api/settings', { key: 'bedsByDate', value });
    for (const number of ['D-1', 'D-2']) await here('POST', '/api/rooms', { number, capacity: 1 });

    // Off, as every event starts: a reservation takes the bed right away
    expect((await here('GET', '/api/settings')).bedsByDate).toBe(false);
    const first = (await reserve(7, 9)).body;
    expect((await reserve(1, 3)).body).toMatchObject({ code: 'ROOM_FULL', error: 'Room D-1 is full (1 of 1 beds taken)' });
    expect(await room()).toMatchObject({ checkedIn: 0, reserved: 1 });
    expect((await room()).stays).toBeUndefined();
    expect((await here('GET', '/api/dashboard')).byDate).toBe(false);
    expect((await call('PUT', '/api/settings', { key: 'bedsByDate', value: true }, 'desk')).status).toBe(403);

    // On: only on the days of the booking, and not on the day someone leaves
    await byDate(true);
    expect((await here('GET', '/api/dashboard')).byDate).toBe(true);
    expect((await room()).stays).toEqual([{ from: day(7), to: day(9), status: 'Reserved', badge: '', n: 1 }]);
    const before = (await reserve(1, 7, { guestName: 'Comes Before' }));
    expect(before.status).toBe(201);
    expect((await reserve(9, 11, { guestName: 'Comes After' })).status).toBe(201);
    expect((await reserve(10, 12)).body).toMatchObject({ code: 'ROOM_FULL', error: `Room D-1 is full on ${shown(10)} (1 of 1 beds taken)` });
    expect((await reserve(8, null)).body.error).toContain(`full on ${shown(8)}`);
    expect((await reserve(14, 16, { people: [{ guestName: 'Second One', gender: 'Male' }] })).body.error).toBe(`Room D-1 has 1 free beds for 2 people on ${shown(14)}`);

    // Longer needs the extra days; shorter, or another change, needs nothing
    const edit = (id: string, body: object) => call('PUT', `/api/bookings/${id}`, body);
    expect((await edit(before.body.id, { estCheckOut: day(8) })).body).toMatchObject({ code: 'ROOM_FULL', error: `Room D-1 is full on ${shown(7)} (1 of 1 beds taken)` });
    expect((await edit(before.body.id, { estCheckOut: '' })).body.code).toBe('ROOM_FULL');
    expect((await edit(before.body.id, { estCheckOut: day(5), notes: 'Shorter' })).status).toBe(200);
    expect((await edit(before.body.id, { estCheckOut: day(7) })).status).toBe(200);
    expect((await edit(first.id, { roomNo: 'D-2' })).status).toBe(200);
    expect((await edit(first.id, { roomNo: 'D-1' })).status).toBe(200);

    // Coming in early takes the bed from today on
    const walk = (await call('POST', '/api/bookings', guest({ roomNo: 'D-1', guestName: 'Here Today', estCheckOut: day(1) }))).body;
    expect(walk.status).toBe('Checked In');
    expect((await call('POST', `/api/bookings/${before.body.id}/check-in`, {})).body).toMatchObject({ code: 'ROOM_FULL', error: `Room D-1 is full on ${shown(0)} (1 of 1 beds taken)` });
    expect((await call('POST', '/api/bookings/mass', { action: 'check_in', date: now, ids: [before.body.id] })).body.code).toBe('ROOM_FULL');
    await here('POST', `/api/bookings/${walk.id}/check-out`);
    expect((await call('POST', `/api/bookings/${before.body.id}/check-in`, {})).body.status).toBe('Checked In');
    // Without a leaving day someone stays until they check out
    expect((await call('POST', '/api/bookings', guest({ roomNo: 'D-2', guestName: 'Open End' }))).status).toBe(201);
    expect((await reserve(20, 22, { roomNo: 'D-2' })).body.code).toBe('ROOM_FULL');
    expect((await reserve(20, 22, { roomNo: 'D-2', force: true })).status).toBe(201);

    // An Excel file fills the beds day by day too
    const file = (arrive: number, leave: number) => ({ roomNo: 'D-1', guestName: 'From File', arrive: day(arrive), leave: day(leave) });
    expect((await here('POST', '/api/bookings/import', { rows: [file(13, 15), file(14, 16)] })).errors).toMatchObject([{ row: 3 }]);
    expect((await here('POST', '/api/bookings/import', { rows: [file(13, 15), file(15, 16)] })).saved).toBe(2);

    // Badges only matter to guests who are there on the same days
    await here('PUT', '/api/settings', { key: 'badges', add: 'VIP' });
    await here('POST', '/api/rooms', { number: 'D-3', capacity: 5 });
    expect((await reserve(1, 3, { roomNo: 'D-3', badge: 'VIP' })).status).toBe(201);
    expect((await reserve(3, 5, { roomNo: 'D-3' })).status).toBe(201);
    expect((await reserve(2, 4, { roomNo: 'D-3' })).body.code).toBe('ROOM_KEPT');

    // Off again: everything counts as before
    await byDate(false);
    expect((await room()).stays).toBeUndefined();
    expect((await reserve(25, 26)).body.error).toBe('Room D-1 is full (5 of 1 beds taken)');
    await ok('owner', 'DELETE', `/api/events/${event.id}`, { name: 'Dated' });
  });

  it('says when a backup is due', async () => {
    const event = await ok('owner', 'POST', '/api/events', { name: 'Kept', place: 'Surat', startDate: now, endDate: now });
    const state = async () => (await ok('owner', 'GET', '/api/dashboard', undefined, event.id)).backup;
    expect(await state()).toEqual({ last: '', due: false });
    await ok('owner', 'POST', '/api/rooms', { number: 'K-1', capacity: 2 }, event.id);
    await ok('owner', 'POST', '/api/bookings', guest({ roomNo: 'K-1' }), event.id);
    expect(await state()).toEqual({ last: '', due: true });
    const { version } = await ok('owner', 'GET', '/api/changes', undefined, event.id);
    await ok('owner', 'GET', `/api/events/${event.id}/backup`);
    expect(await state()).toEqual({ last: now, due: false });
    expect((await ok('owner', 'GET', '/api/changes', undefined, event.id)).version).not.toBe(version);
    await ok('owner', 'DELETE', `/api/events/${event.id}`, { name: 'Kept' });
  });

  it('adds bedding in lots', async () => {
    const { stock, lots } = await ok('desk', 'GET', '/api/bedding');
    const add = (body: object, who: Who = 'editor') => api.call(who, 'POST', '/api/bedding', body);
    for (const wrong of [{}, { items: { Mattress: 0 } }, { items: { Pillow: -1 } }, { items: { Pillow: 1.5 } }, { items: { Sofa: 1 } }, { items: { Pillow: 5 }, date: addDays(now, 1) }]) expect((await add(wrong)).status, JSON.stringify(wrong)).toBe(400);
    expect((await add({ items: { Pillow: 5 } }, 'desk')).status).toBe(403);
    const later = (await add({ items: { Mattress: 70 }, note: 'Third' })).body;
    const early = (await add({ items: { Mattress: 100, Pillow: 10 }, date: addDays(now, -9), note: 'First' })).body;
    const second = (await add({ items: { Mattress: 50 }, date: addDays(now, -5) })).body;
    expect(second).toMatchObject({ items: { Mattress: 50 }, note: '', createdBy: 'editor@example.org' });
    const after = await ok('desk', 'GET', '/api/bedding');
    expect(after.stock).toEqual({ ...stock, Mattress: stock.Mattress + 220, Pillow: stock.Pillow + 10 });
    expect(after.lots.map((l: { id: string }) => l.id)).toEqual([early.id, second.id, ...lots.map((l: { id: string }) => l.id), later.id]);
    expect(await ok('editor', 'PUT', `/api/bedding/${second.id}`, { items: { Mattress: 55 } })).toMatchObject({ items: { Mattress: 55 }, date: addDays(now, -5) });
    expect((await api.call('editor', 'PUT', `/api/bedding/${second.id}`, { items: { Mattress: 0 } })).status).toBe(400);
    expect((await api.call('desk', 'DELETE', `/api/bedding/${second.id}`)).status).toBe(403);
    for (const l of [later, early, second]) await ok('editor', 'DELETE', `/api/bedding/${l.id}`);
    expect((await api.call('editor', 'DELETE', `/api/bedding/${second.id}`)).status).toBe(404);
    expect((await ok('desk', 'GET', '/api/bedding')).stock).toEqual(stock);
    expect((await ok('owner', 'GET', '/api/audit-logs')).find((l: { action: string }) => l.action === 'add_bedding')).toMatchObject({ entity: 'bedding' });
  });

  it('copies rooms, lists and staff to another event, and no guests', async () => {
    const NEW = { name: 'Next year', place: 'Loyadham', startDate: addDays(now, 300), endDate: addDays(now, 305) };
    const rooms = await ok('owner', 'GET', '/api/rooms');
    const staff = await ok('owner', 'GET', '/api/staff');
    const first = await ok('owner', 'POST', '/api/events', { ...NEW, copyFrom: main, copyStaff: true });
    const copied = await ok('owner', 'GET', '/api/rooms', undefined, first.id);
    const plain = (list: { number: string; price: number; capacity: number; active: boolean }[]) => list.map(r => [r.number, r.price, r.capacity, r.active]);
    expect(plain(copied)).toEqual(plain(rooms));
    expect(copied.every((r: { checkedIn: number; reserved: number }) => r.checkedIn + r.reserved === 0)).toBe(true);
    expect(await ok('owner', 'GET', '/api/staff', undefined, first.id)).toHaveLength(staff.length);
    const [here, there] = [await ok('owner', 'GET', '/api/bedding'), await ok('owner', 'GET', '/api/bedding', undefined, first.id)];
    expect(there.stock).toEqual(here.stock);
    expect(there.lots).toHaveLength(1);
    expect((await ok('owner', 'GET', '/api/bookings', undefined, first.id)).total).toBe(0);

    // An event that is there already keeps its own rooms
    const second = await ok('owner', 'POST', '/api/events', { ...NEW, name: 'Copied later' });
    await ok('owner', 'POST', '/api/rooms', { number: rooms[0].number, capacity: 99 }, second.id);
    expect(await ok('owner', 'POST', `/api/events/${second.id}/copy`, { from: main })).toEqual({ rooms: rooms.length - 1, staff: 0 });
    expect((await ok('owner', 'GET', '/api/rooms', undefined, second.id)).find((r: { number: string }) => r.number === rooms[0].number).capacity).toBe(99);
    expect(await ok('owner', 'POST', `/api/events/${second.id}/copy`, { from: main })).toEqual({ rooms: 0, staff: 0 });
    expect((await api.call('owner', 'POST', `/api/events/${second.id}/copy`, { from: second.id })).status).toBe(400);
    expect((await api.call('editor', 'POST', `/api/events/${second.id}/copy`, { from: main })).status).toBe(403);
    for (const wrong of ['nope', crypto.randomUUID()]) expect((await api.call('owner', 'POST', '/api/events', { ...NEW, name: 'Broken', copyFrom: wrong })).status).toBeGreaterThanOrEqual(400);
    expect((await ok('owner', 'GET', '/api/events')).some((e: { name: string }) => e.name === 'Broken')).toBe(false);
    for (const e of [first, second]) await ok('owner', 'DELETE', `/api/events/${e.id}`, { name: e.name === NEW.name ? NEW.name : 'Copied later' });
  });

  describe('Excel files', () => {
    it('adds rooms from a file, all or none', async () => {
      const send = (rows: unknown, over = {}) => api.call('editor', 'POST', '/api/rooms/import', { rows, ...over });
      const faults = await send([{ row: 2, number: 'X-1', capacity: 3 }, { row: 3, number: 'X-2', capacity: 'many' }, { row: 4, number: '' }, { row: 5, number: 'X-1', capacity: 3 }]);
      expect(faults.body).toMatchObject({ saved: 0, errors: [{ row: 3 }, { row: 4 }, { row: 5 }] });
      expect((await ok('editor', 'GET', '/api/rooms')).some((r: { number: string }) => r.number === 'X-1')).toBe(false);
      expect((await send([{ number: 'X-1', capacity: 3, price: 200, type: 'VIP' }, { number: 'X-2', capacity: 4 }])).body).toMatchObject({ saved: 2, updated: 0, errors: [] });
      expect((await send([{ number: 'X-1', capacity: 8 }, { number: 'X-3', capacity: 1 }])).body).toMatchObject({ saved: 1, updated: 0, skipped: 1 });
      expect((await send([{ number: 'X-1', capacity: 8 }], { update: true })).body).toMatchObject({ saved: 0, updated: 1 });
      // Cells left empty keep what the room had
      expect((await ok('editor', 'GET', '/api/rooms')).find((r: { number: string }) => r.number === 'X-1')).toMatchObject({ capacity: 8, price: 200, type: 'VIP' });
      expect((await send([])).status).toBe(400);
      expect((await send(Array(1001).fill({ number: 'Y' }))).status).toBe(400);
      expect((await api.call('desk', 'POST', '/api/rooms/import', { rows: [{ number: 'X-9' }] })).status).toBe(403);
    });

    it('adds guests from a file, counting the beds', async () => {
      const send = (rows: unknown, kind = 'Reservation') => api.call('desk', 'POST', '/api/bookings/import', { rows, kind });
      const g = (row: number, over = {}) => ({ row, roomNo: 'x-2', guestName: `Filed ${'ABCDEFGHIJ'[row]}`, city: 'Filetown', arrive: now, leave: addDays(now, 2), ...over });
      const count = async () => (await ok('editor', 'GET', '/api/bookings?city=Filetown')).total;
      const beds = (await ok('editor', 'GET', '/api/rooms')).find((r: { number: string }) => r.number === 'X-2').capacity;
      const many = await send(Array.from({ length: beds + 1 }, (_, i) => g(i + 2)));
      expect(many.body).toMatchObject({ saved: 0, errors: [{ row: beds + 2 }] });
      expect((await send([g(2, { roomNo: 'Nowhere' }), g(3, { guestName: '' }), g(4, { amountPaid: 5 }), g(5, { gender: 'Robot' })])).body.errors).toHaveLength(4);
      expect(await count()).toBe(0);
      const done = await send([g(2, { roomNo: 'X-1', family: 'A', amountPaid: 150, paidVia: 'UPI' }), g(3, { roomNo: 'X-1', family: 'a' }), g(4)]);
      expect(done.body).toMatchObject({ saved: 3, errors: [] });
      const list = (await ok('editor', 'GET', '/api/bookings?city=Filetown')).data as { guestName: string; familyId: string; paid: boolean; amountPaid: number; price: number; status: string; roomNo: string }[];
      const [a, b, c] = ['Filed C', 'Filed D', 'Filed E'].map(n => list.find(x => x.guestName === n)!);
      expect(a).toMatchObject({ paid: false, amountPaid: 150, price: 200, status: 'Reserved' });
      expect(b).toMatchObject({ paid: false, familyId: a.familyId });
      expect(a.familyId).not.toBe('');
      expect(c).toMatchObject({ familyId: '', roomNo: 'X-2' });
      expect((await send([g(9, { arrive: addDays(now, -1) })], 'Walk-In')).body).toMatchObject({ saved: 1 });
    });
  });

  describe('requests from the public page', () => {
    let token = '';
    const day = (n: number) => addDays(now, n);
    const ask = (over = {}, at = token) => api.call(null, 'POST', `/api/public/${at}`, {
      people: [{ guestName: 'Web Visitor', gender: 'Female' }, { guestName: 'Web Child', gender: 'Male', ageCategory: 'Child', relation: 'Son' }], contact: '98765 43210', city: 'Webtown', arrive: day(1), leave: day(3), roomType: 'General', notes: 'Ground floor please', ...over,
    });
    const list = () => ok('desk', 'GET', '/api/requests');

    it('stays closed until an Owner opens it', async () => {
      expect(await list()).toEqual({ open: false, token: '', requests: [] });
      expect((await api.call('editor', 'PUT', '/api/requests/link', { open: true })).status).toBe(403);
      token = (await ok('owner', 'PUT', '/api/requests/link', { open: true })).token;
      expect(token.length).toBeGreaterThanOrEqual(12);
      const page = await api.call(null, 'GET', `/api/public/${token}`);
      expect(page.status).toBe(200);
      expect(page.body).toMatchObject({ name: 'Mahotsav 2026', place: 'Loyadham' });
      // Nothing about the people or the rooms
      expect(Object.keys(page.body).sort()).toEqual(['endDate', 'form', 'name', 'place', 'startDate']);
      expect((await api.call(null, 'GET', '/api/public/wrong-token')).status).toBe(404);
      await ok('owner', 'PUT', '/api/requests/link', { open: false });
      expect((await api.call(null, 'GET', `/api/public/${token}`)).status).toBe(404);
      expect((await ask()).status).toBe(404);
      expect((await ok('owner', 'PUT', '/api/requests/link', { open: true })).token).toBe(token);
    });

    it('checks what people send and keeps floods out', async () => {
      for (const wrong of [{ people: [] }, { people: [{ guestName: ' ' }] }, { people: [{ guestName: 'No Gender' }] }, { people: [{ guestName: 'One', gender: 'Male' }, { guestName: 'Not Related', gender: 'Male' }] }, { people: [{ guestName: 'One', gender: 'Male' }, { guestName: 'Badly Related', gender: 'Male', relation: 'Boss' }] }, { contact: '123' }, { arrive: '' }, { arrive: day(-1) }, { arrive: day(100) }, { leave: day(0) }]) {
        expect((await ask(wrong)).status, JSON.stringify(wrong)).toBe(400);
      }
      const before = (await ok('viewer', 'GET', '/api/changes')).version;
      for (let i = 0; i < 3; i++) expect((await ask()).status).toBeLessThan(300);
      expect((await ok('viewer', 'GET', '/api/changes')).version).not.toBe(before);
      expect((await ask()).status).toBe(429);
      const { requests } = await list();
      expect(requests).toHaveLength(3);
      expect(requests[0]).toMatchObject({ status: 'New', contact: '9876543210', arrive: day(1), roomType: '' });
      expect((await api.call('viewer', 'GET', '/api/requests')).status).toBe(403);
    });

    it('asks what the Owner chose, and nothing else', async () => {
      const form = (value: object) => ({ key: 'form', value: { note: '', city: 'optional', leave: 'optional', notes: 'optional', ages: true, family: true, questions: [], ...value } });
      for (const who of ['editor', 'desk'] as const) expect((await api.call(who, 'PUT', '/api/settings', form({ city: 'off' }))).status).toBe(403);
      expect((await api.call('owner', 'PUT', '/api/settings', form({ city: 'sometimes' }))).status).toBe(400);
      const one = { people: [{ guestName: 'Form Visitor', gender: 'Female' }], contact: '91234 56780' };
      const newest = async () => (await list()).requests.find((r: { people: { guestName: string }[] }) => r.people[0].guestName === 'Form Visitor');

      await ok('owner', 'PUT', '/api/settings', form({ note: 'Bring your ID.\nFood starts at 7.', city: 'must', leave: 'must', notes: 'must' }));
      expect((await api.call(null, 'GET', `/api/public/${token}`)).body.form).toEqual(form({ note: 'Bring your ID.\nFood starts at 7.', city: 'must', leave: 'must', notes: 'must' }).value);
      for (const missing of [{ city: '' }, { leave: '' }, { notes: ' ' }]) expect((await ask({ ...one, ...missing })).status, JSON.stringify(missing)).toBe(400);

      // Hidden questions are left out, even when someone sends an answer
      await ok('owner', 'PUT', '/api/settings', form({ city: 'off', leave: 'off', notes: 'off', ages: false, family: false }));
      expect((await ask({ contact: '91234 56780' })).status).toBe(400); // two people
      expect((await ask({ ...one, people: [{ ...one.people[0], ageCategory: 'Child', leave: day(2) }] })).status).toBeLessThan(300);
      const r = await newest();
      expect(r).toMatchObject({ city: '', leave: '', notes: '', people: [{ ageCategory: 'Adult', leave: '' }] });
      await ok('desk', 'POST', `/api/requests/${r.id}/refuse`);
      await ok('owner', 'PUT', '/api/settings', form({}));
      expect((await ok('owner', 'GET', '/api/settings')).form.city).toBe('optional');
    });

    it('is a page of its own, for those who were given it', async () => {
      const id = await idOf('viewer');
      const rights = (...on: Permission[]) => ok('owner', 'PUT', `/api/users/${id}`, { role: 'Viewer', permissions: permissionSet(on) });
      await rights('bookings');
      expect((await api.call('viewer', 'GET', '/api/requests')).status).toBe(403);
      expect((await api.call('viewer', 'POST', `/api/requests/${crypto.randomUUID()}/refuse`)).status).toBe(403);
      await rights('requests');
      expect((await api.call('viewer', 'GET', '/api/requests')).status).toBe(200);
      expect((await api.call('viewer', 'GET', '/api/bookings/active')).status).toBe(403);
      await rights('occupancy', 'reports');
    });

    it('turns an approved request into a family’s reservation, once', async () => {
      await ok('editor', 'POST', '/api/rooms', { number: 'W-1', capacity: 2, price: 100 });
      await ok('editor', 'POST', '/api/rooms', { number: 'W-2', capacity: 1 });
      const [one, two] = (await list()).requests.filter((r: { status: string }) => r.status === 'New');
      expect((await api.call('desk', 'POST', `/api/requests/${one.id}/approve`, { roomNo: 'W-2' })).status).toBe(409);
      expect((await list()).requests.filter((r: { status: string }) => r.status === 'New')).toHaveLength(3);
      const b = await ok('desk', 'POST', `/api/requests/${one.id}/approve`, { roomNo: 'W-1', paid: true, amountPaid: 200, paidVia: 'UPI' });
      expect(b).toMatchObject({ guestName: 'Web Visitor', status: 'Reserved', roomNo: 'W-1', estCheckIn: day(1), estCheckOut: day(3), notes: 'Ground floor please', amountPaid: 100 });
      const both = await ok('editor', 'GET', '/api/bookings?city=Webtown');
      expect(both.total).toBe(2);
      expect(both.data.find((x: { guestName: string }) => x.guestName === 'Web Child').notes).toBe('Son of Web Visitor');
      expect((await api.call('desk', 'POST', `/api/requests/${one.id}/approve`, { roomNo: 'W-1', force: true })).status).toBe(409);
      await ok('desk', 'POST', `/api/requests/${two.id}/refuse`);
      expect((await api.call('desk', 'POST', `/api/requests/${two.id}/refuse`)).status).toBe(409);
      const after = (await list()).requests;
      expect(after.map((r: { status: string }) => r.status).sort()).toEqual(['Approved', 'New', 'Refused', 'Refused']);
      expect(after.find((r: { status: string }) => r.status === 'Approved')).toMatchObject({ handledBy: 'desk@example.org', roomNo: 'W-1' });
    });

    it('asks the Owner’s own questions, and keeps the answers with the booking', async () => {
      const set = (questions: unknown) => api.call('owner', 'PUT', '/api/settings', { key: 'form', value: { questions } });
      for (const wrong of [[{ text: ' ' }], [{ text: 'Bus?', choices: ['Yes'] }], [{ text: 'Bus?' }, { text: 'bus?' }], Array.from({ length: 9 }, (_, i) => ({ text: `Question ${i}` }))]) expect((await set(wrong)).status, JSON.stringify(wrong)).toBe(400);
      const { value } = (await set([{ id: 'a', text: ' How will  you come? ', must: true, choices: ['Car', 'Bus', 'Bus', ''] }, { id: 'a', text: 'Train number?' }])).body;
      expect(value.questions).toMatchObject([{ id: 'a', text: 'How will you come?', must: true, choices: ['Car', 'Bus'] }, { text: 'Train number?', must: false, choices: [] }]);
      const second = value.questions[1].id;
      expect(second).not.toBe('a');
      expect((await api.call(null, 'GET', `/api/public/${token}`)).body.form.questions).toEqual(value.questions);

      const asked = { people: [{ guestName: 'Rail Rider', gender: 'Male' }], contact: '98250 77001', notes: 'Late' };
      expect((await ask(asked)).body.error).toBe('Please answer this question: How will you come?');
      expect((await ask({ ...asked, answers: { a: 'Plane' } })).body.error).toContain('one of the answers');
      expect((await ask({ ...asked, answers: { a: 'Bus', [second]: ' 12901 ', other: 'x' } })).status).toBeLessThan(300);
      await set([]);
      const { requests } = await ok('desk', 'GET', '/api/requests');
      const r = requests.find((x: { people: { guestName: string }[] }) => x.people[0].guestName === 'Rail Rider');
      // The questions left the form since, but not what was answered
      expect(r.answers).toEqual([{ question: 'How will you come?', answer: 'Bus' }, { question: 'Train number?', answer: '12901' }]);
      await ok('owner', 'POST', '/api/rooms', { number: 'Q-1', capacity: 1 });
      const b = await ok('desk', 'POST', `/api/requests/${r.id}/approve`, { roomNo: 'Q-1' });
      expect(b.notes).toBe('Late\nHow will you come? Bus\nTrain number? 12901');
      await ok('desk', 'POST', `/api/bookings/${b.id}/cancel`);
      await ok('owner', 'PUT', '/api/settings', { key: 'form', value: { city: 'optional', leave: 'optional', notes: 'optional' } });
    });
  });

  describe('rooms for men and for women', () => {
    const man = { guestName: 'Ravi Man', gender: 'Male' };
    const woman = { guestName: 'Rekha Woman', gender: 'Female' };
    const day = (n: number) => addDays(now, n);
    const book = (roomNo: string, over = {}) => api.call('desk', 'POST', '/api/bookings', guest({ roomNo, city: 'Septown', ...over }));
    const room = async (number: string) => (await ok('editor', 'GET', '/api/rooms')).find((r: { number: string }) => r.number === number);

    it('sets who a room is for', async () => {
      expect(await ok('editor', 'POST', '/api/rooms', { number: 'MEN-1', capacity: 4, price: 100, forGender: 'Male' })).toMatchObject({ forGender: 'Male' });
      expect(await ok('editor', 'POST', '/api/rooms', { number: 'WOM-1', capacity: 2, price: 200, forGender: 'Female' })).toMatchObject({ forGender: 'Female' });
      expect(await ok('editor', 'POST', '/api/rooms', { number: 'ANY-1', capacity: 9 })).toMatchObject({ forGender: '' });
      expect((await api.call('editor', 'POST', '/api/rooms', { number: 'BAD-1', capacity: 9, forGender: 'Cats' })).status).toBe(400);
    });

    it('keeps men and women apart, with children beside either', async () => {
      expect(await book('MEN-1', woman)).toMatchObject({ status: 409, body: { error: 'Room MEN-1 is only for men, so it can’t take Rekha Woman' } });
      expect((await book('MEN-1', { ...woman, force: true })).status).toBe(409);
      expect((await book('WOM-1', man)).status).toBe(409);
      const [a, b] = [await book('MEN-1', man), await book('MEN-1', { ...woman, guestName: 'Little Girl', ageCategory: 'Child' })];
      expect([a.status, b.status]).toEqual([201, 201]);
      // An edit goes by the same rule
      expect((await api.call('editor', 'PUT', `/api/bookings/${a.body.id}`, { gender: 'Female' })).status).toBe(409);
      expect((await api.call('editor', 'PUT', `/api/bookings/${a.body.id}`, { roomNo: 'WOM-1' })).status).toBe(409);
      expect((await api.call('editor', 'PUT', `/api/bookings/${b.body.id}`, { ageCategory: 'Adult' })).status).toBe(409);
      await ok('editor', 'PUT', `/api/bookings/${a.body.id}`, { city: 'Septown' });
      for (const x of [a, b]) await ok('desk', 'POST', `/api/bookings/${x.body.id}/check-out`);
    });

    it('changes a room only when its guests fit', async () => {
      const inside = (await book('ANY-1', woman)).body;
      const { id } = await room('ANY-1');
      expect(await api.call('editor', 'PUT', `/api/rooms/${id}`, { forGender: 'Male' })).toMatchObject({ status: 409, body: { error: 'Room ANY-1 can’t be only for men yet. Move Rekha Woman first.' } });
      expect((await ok('editor', 'POST', '/api/rooms/import', { rows: [{ number: 'ANY-1', forGender: 'Male' }], update: true })).errors).toHaveLength(1);
      await ok('editor', 'PUT', `/api/rooms/${id}`, { forGender: 'Female' });
      await ok('desk', 'POST', `/api/bookings/${inside.id}/check-out`);
      await ok('editor', 'POST', '/api/rooms/import', { rows: [{ number: 'ANY-1', forGender: 'Anyone' }], update: true });
      expect((await room('ANY-1')).forGender).toBe('');
      expect((await ok('desk', 'POST', '/api/bookings/import', { rows: [{ roomNo: 'WOM-1', guestName: 'Filed Man', gender: 'Male', arrive: now }] })).errors[0].message).toContain('only for women');
    });

    it('gives a family separate rooms and days on one form, with one payment', async () => {
      const lead = await ok('desk', 'POST', '/api/bookings', guest({
        ...man, roomNo: 'MEN-1', city: 'Aparttown', bookingType: 'Reservation', estCheckIn: now, estCheckOut: day(4), paid: true, amountPaid: 500,
        people: [{ ...woman, roomNo: 'WOM-1' }, { guestName: 'Late Daughter', gender: 'Female', roomNo: 'WOM-1', estCheckIn: day(2), estCheckOut: '' }],
      }));
      const all = async () => (await ok('editor', 'GET', '/api/bookings?city=Aparttown')).data as { id: string; guestName: string; status: string }[];
      const get = async (n: string) => (await all()).find(b => b.guestName === n)!;
      expect(await get('Ravi Man')).toMatchObject({ roomNo: 'MEN-1', price: 100, amountPaid: 100, estCheckIn: now, estCheckOut: day(4) });
      expect(await get('Rekha Woman')).toMatchObject({ roomNo: 'WOM-1', price: 200, amountPaid: 200, estCheckIn: now, estCheckOut: day(4) });
      expect(await get('Late Daughter')).toMatchObject({ roomNo: 'WOM-1', estCheckIn: day(2), estCheckOut: '' });
      // Only those who are here come in
      await ok('desk', 'POST', `/api/bookings/${lead.id}/check-in`, { family: [(await get('Rekha Woman')).id, 'nonsense'] });
      expect((await all()).map(b => [b.guestName, b.status]).sort()).toEqual([['Late Daughter', 'Reserved'], ['Ravi Man', 'Checked In'], ['Rekha Woman', 'Checked In']]);
      // One question for every room that is too full, and nobody is saved before the answer
      const again = await api.call('desk', 'POST', '/api/bookings', guest({ ...man, roomNo: 'MEN-1', city: 'Aparttown', people: [...Array(3).fill({ ...man, guestName: 'More Men' }), { ...woman, roomNo: 'WOM-1' }] }));
      expect(again).toMatchObject({ status: 409, body: { code: 'ROOM_FULL' } });
      expect(again.body.error).toMatch(/MEN-1.*WOM-1/);
      expect((await api.call('desk', 'POST', '/api/bookings', guest({ ...man, roomNo: 'MEN-1', city: 'Aparttown', people: [woman] }))).status).toBe(409);
      expect(await all()).toHaveLength(3);
    });

    it('approves a request with a room and days for each person', async () => {
      const { token } = await ok('owner', 'PUT', '/api/requests/link', { open: true });
      const ask = (all: object[]) => api.call(null, 'POST', `/api/public/${token}`, { people: all.map((p, i) => (i ? { relation: 'Sister', ...p } : p)), contact: '90000 11111', city: 'Asktown', arrive: day(1), leave: day(3) });
      expect((await ask([man, { ...woman, arrive: day(2), leave: day(1) }])).body.error).toBe('Rekha Woman: The departure date is before the arrival date');
      expect((await ask([man, { ...woman, arrive: day(99) }])).status).toBe(400);
      expect((await ask([man, { ...woman, contact: '55' }])).status).toBe(400);
      expect((await ask([man, { ...woman, contact: '90000 22222', arrive: day(2), leave: day(5) }])).status).toBeLessThan(300);
      const mine = async () => (await ok('desk', 'GET', '/api/requests')).requests.find((x: { contact: string }) => x.contact === '9000011111');
      const r = await mine();
      expect(r).toMatchObject({ arrive: day(1), leave: day(5), people: [{ contact: '9000011111', arrive: day(1), leave: day(3) }, { contact: '9000022222', arrive: day(2), leave: day(5) }] });
      await ok('editor', 'POST', '/api/rooms', { number: 'WOM-2', capacity: 2, forGender: 'Female' });
      expect((await api.call('desk', 'POST', `/api/requests/${r.id}/approve`, { roomNo: 'MEN-1' })).status).toBe(409);
      await ok('desk', 'POST', `/api/requests/${r.id}/approve`, { roomNos: ['MEN-1', 'WOM-2'] });
      const list = (await ok('editor', 'GET', '/api/bookings?city=Asktown')).data;
      expect(list.find((b: { gender: string }) => b.gender === 'Male')).toMatchObject({ roomNo: 'MEN-1', contact: '9000011111', estCheckIn: day(1), estCheckOut: day(3) });
      expect(list.find((b: { gender: string }) => b.gender === 'Female')).toMatchObject({ roomNo: 'WOM-2', contact: '9000022222', estCheckIn: day(2), estCheckOut: day(5) });
      expect(await mine()).toMatchObject({ status: 'Approved', roomNo: 'MEN-1, WOM-2' });
    });

    it('takes the rule along to a copied event', async () => {
      const e = await ok('owner', 'POST', '/api/events', { name: 'Rule copy', place: 'X', startDate: now, endDate: now, copyFrom: main });
      expect((await ok('owner', 'GET', '/api/rooms', undefined, e.id)).find((r: { number: string }) => r.number === 'WOM-1').forGender).toBe('Female');
      await ok('owner', 'DELETE', `/api/events/${e.id}`, { name: 'Rule copy' });
    });
  });

  if (name === 'real server') {
    it('has no way to wipe or fill the database over the web', async () => {
      for (const method of ['GET', 'POST']) expect((await api.call(null, method, '/api/seed')).status).toBe(404);
    });

    it('lets only one of two desks take the last bed', async () => {
      await ok('editor', 'POST', '/api/rooms', { number: 'R-1', capacity: 1 });
      const both = await Promise.all([1, 2, 3, 4].map(() => api.call('desk', 'POST', '/api/bookings', guest({ roomNo: 'R-1' }))));
      expect(both.map(r => r.status).sort()).toEqual([201, 409, 409, 409]);
    });

    it('answers other sites, bad requests and unknown addresses safely', async () => {
      const { handle } = await import('../server/app.js');
      process.env.ALLOWED_ORIGINS = 'https://someone.github.io/';
      const ask = (method: string, origin: string, body?: string) =>
        handle(new Request('http://server.test/api/auth/login', { method, headers: { Origin: origin }, body }));
      const before = await ask('OPTIONS', 'https://Someone.github.io');
      expect(before.status).toBe(204);
      expect(before.headers.get('access-control-allow-origin')).toBe('https://Someone.github.io');
      expect(before.headers.get('access-control-allow-headers')).toContain('Authorization');
      expect((await ask('OPTIONS', 'https://elsewhere.example')).headers.get('access-control-allow-origin')).toBeNull();
      expect((await ask('POST', 'https://someone.github.io', '{broken')).status).toBe(400);
      expect((await ask('POST', 'https://someone.github.io', '[1]')).status).toBe(400);
      expect((await ask('POST', 'https://someone.github.io', JSON.stringify({ email: 'x'.repeat(200_000) }))).status).toBe(413);
      expect((await send('GET', '/api/nothing')).status).toBe(404);
      expect((await send('GET', '/api/health')).body).toEqual({ status: 'ok' });
      expect((await send('PUT', '/api/rooms/not-an-id', { number: 'x' }, (await send('POST', '/api/auth/login', { email: 'owner@example.org', password: PASSWORD })).body.token, main)).status).toBe(404);
    });

    it('keeps other database roles away from the tables', async () => {
      const db = await import('../server/db.js');
      await ok('owner', 'POST', '/api/rooms', { number: 'LOCK-1', capacity: 1 });
      const client = await db.getPool().connect();
      try {
        // The rights Neon's Data API gives its visitors, taken back at the end
        await client.query(`BEGIN; CREATE ROLE utara_visitor; GRANT USAGE ON SCHEMA public TO utara_visitor;
          GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO utara_visitor; SET LOCAL ROLE utara_visitor`);
        for (const table of ['users', 'rooms', 'bookings', 'staff', 'audit_logs', 'requests']) {
          expect((await client.query(`SELECT * FROM ${table}`)).rows, table).toEqual([]);
        }
        expect((await client.query(`UPDATE users SET role = 'Owner'`)).rowCount).toBe(0);
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
      expect((await ok('owner', 'GET', '/api/rooms')).some((r: { number: string }) => r.number === 'LOCK-1')).toBe(true);
    });

    it('sends a list once, small, and then only says that it is the same', async () => {
      const { handle } = await import('../server/app.js');
      const { gunzipSync } = await import('node:zlib');
      const token = (await api.call(null, 'POST', '/api/auth/login', { email: 'editor@example.org', password: PASSWORD })).body.token;
      const get = (more = {}) => handle(new Request('http://server.test/api/rooms', { headers: { Authorization: `Bearer ${token}`, 'X-Event': main, ...more } }));
      const plain = await get();
      const list = await plain.text();
      expect(plain.headers.get('content-encoding')).toBeNull();
      const packed = await get({ 'Accept-Encoding': 'gzip, deflate, br' });
      expect(packed.headers.get('content-encoding')).toBe('gzip');
      const bytes = Buffer.from(await packed.arrayBuffer());
      expect(gunzipSync(bytes).toString()).toBe(list);
      expect(bytes.length).toBeLessThan(list.length / 3);
      const tag = packed.headers.get('etag')!;
      for (const known of [tag, `W/${tag}`]) {
        const same = await get({ 'If-None-Match': known });
        expect(same.status).toBe(304);
        expect(await same.text()).toBe('');
      }
      const room = await ok('editor', 'POST', '/api/rooms', { number: 'TAG-1', capacity: 1 });
      expect((await get({ 'If-None-Match': tag })).status).toBe(200);
      await ok('editor', 'DELETE', `/api/rooms/${room.id}`);
    });

    it('locks an account after five wrong passwords, and signs other devices out on a new one', async () => {
      const u = { email: 'lock@example.org', name: 'Lock', password: 'first password', role: 'Viewer', permissions: { reports: true } };
      const { id } = await ok('owner', 'POST', '/api/users', u);
      const login = (password: string) => api.call(null, 'POST', '/api/auth/login', { email: u.email, password });
      const as = (token: string, method: 'get' | 'post', path: string, body = {}) => send(method, path, body, token, main);

      const first = (await login(u.password)).body;
      expect((await as(first.token, 'get', '/api/reports')).body.code).toBe('CHANGE_PASSWORD');
      expect((await as(first.token, 'post', '/api/auth/change-password', { oldPassword: 'wrong', newPassword: 'second password' })).status).toBe(400);
      const changed = await as(first.token, 'post', '/api/auth/change-password', { oldPassword: u.password, newPassword: 'second password' });
      expect(changed.status).toBe(200);
      expect((await as(first.token, 'get', '/api/reports')).status).toBe(401);
      expect((await as(changed.body.token, 'get', '/api/reports')).status).toBe(200);

      for (let i = 0; i < 5; i++) expect((await login('nope')).status).toBe(401);
      expect((await login('second password')).status).toBe(423);
      await ok('owner', 'PUT', `/api/users/${id}`, { password: 'third password' });
      expect((await login('third password')).body.user.forceChangePw).toBe(false);
      await ok('owner', 'DELETE', `/api/users/${id}`);
      expect((await as(changed.body.token, 'get', '/api/reports')).status).toBe(401);
    }, 30_000);
  }
});
