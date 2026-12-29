// The test version: the same routes and rules as the real server, but the data
// lives in this browser only. It runs when the site is built without VITE_API_URL.
import { can, permissionSet, ROUTES, type RouteKey, type Rule } from '../../shared/access';
import { addDays, today } from '../../shared/dates';
import {
  addUp, amountDue, askOnce, backupState, badgeQuestion, badgesOf, beddingCount, beddingText, bookingFilters, buildDashboard, buildReport, byRoom, checkEdit, checkEmail, checkEvent, checkFits, checkLot, checkMass, checkNotOver, checkPassword, checkPayment, checkPlaces,
  checkRequest, checkRoom, changeList, checkRoomChange, checkSetting, checkUnused, checkStaff, checkTicket, checkUser, DEFAULT_SETTINGS, earlyQuestions, editBooking, familyBookings, groupStays, HttpError, guestChoices, isOneSetting, inRoomFor, joinLists, massChanges, massQuestions, moveAll, needsBed, noPass, noUses, renameKind, roomQuestions, paymentOf,
  needsRepair, nothingSaved, paging, planGuests, planRooms, reportRange, requestBooking, requestPage, sortEvents, sortRooms, sortTickets, splitPayment, stockOf,
  takesBed, tidyCities, unpaid, type BookingFields, type InRoom, type ListKey, type Place, type Step, type UsedBy, type Uses,
} from '../../shared/rules';
import { SAMPLE_EVENT, sampleData } from '../../shared/sample';
import type {
  Account, AuditEntry, Backup, BeddingLot, BeddingState, Booking, EventDetails, EventInfo, GuestRequest, ImportResult, Me, Page, Payment, Permissions, Role, Room, RoomWithCounts,
  Requests, Settings, StaffMember, Ticket, User,
} from '../../shared/types';

const KEY = 'utara-test-data-v14';

interface Member { role: Role; permissions: Permissions }
/** One event with everything that belongs to it. */
interface Data extends EventInfo {
  members: Record<string, Member>;
  rooms: Room[];
  bookings: Booking[];
  tickets: Ticket[];
  staff: StaffMember[];
  settings: Settings;
  lots: BeddingLot[];
  requests: GuestRequest[];
  requestOpen: boolean;
  requestToken: string;
  audit: AuditEntry[];
  /** when an Owner last saved a backup; empty for never */
  backupAt?: string;
}
interface Person { id: string; email: string; name: string; owner: boolean; forceChangePw: boolean; createdAt: string }
interface Store {
  people: Person[];
  events: Data[];
  /** what concerns no single event, such as a deleted one */
  audit: AuditEntry[];
  nextBookingId: number;
}

const newId = () => crypto.randomUUID();
// Fixed, so that fresh data doesn't sign the test user out
const fixedId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const emptyEvent = (id: string, info: Omit<EventInfo, 'id'>): Data =>
  ({ id, ...info, members: {}, rooms: [], bookings: [], tickets: [], staff: [], settings: structuredClone(DEFAULT_SETTINGS), lots: [], requests: [], requestOpen: false, requestToken: '', audit: [] });

function fresh(): Store {
  const now = new Date().toISOString();
  const sample = sampleData();
  const people = [['owner', 'Test Owner'], ['editor', 'Test Editor'], ['desk', 'Test Front Desk'], ['viewer', 'Test Viewer']].map(([key, name], i): Person =>
    ({ id: fixedId(i + 1), email: `${key}@example.org`, name, owner: key === 'owner', forceChangePw: false, createdAt: now }));
  const [, editor, desk, viewer] = people;

  const main: Data = {
    ...emptyEvent(fixedId(101), SAMPLE_EVENT()),
    members: {
      [editor.id]: { role: 'Editor', permissions: permissionSet('all') },
      [desk.id]: { role: 'Viewer', permissions: permissionSet(['occupancy', 'bookings', 'requests', 'services']) },
      [viewer.id]: { role: 'Viewer', permissions: permissionSet(['occupancy', 'reports']) },
    },
    rooms: sample.rooms.map(r => ({ id: newId(), ...r })),
    bookings: sample.bookings.map((b, i) => ({
      id: newId(), bookingId: 10001 + i, familyId: '', owes: {}, ...b, createdBy: 'test data', updatedBy: '', createdAt: now, updatedAt: now,
    })),
    tickets: sample.tickets.map(t => ({ id: newId(), ...t })),
    staff: sample.staff.map(s => ({ id: newId(), ...s })),
    settings: { ...structuredClone(DEFAULT_SETTINGS), beddingKinds: sample.beddingKinds, badges: sample.badges },
    lots: sample.lots.map(l => ({ id: newId(), createdBy: 'test data', ...l })),
  };
  const next: Data = {
    ...emptyEvent(fixedId(102), { name: 'Youth shibir', place: 'Surat', startDate: addDays(today(), 40), endDate: addDays(today(), 45), notes: '' }),
    members: { [editor.id]: { role: 'Viewer', permissions: permissionSet(['occupancy', 'rooms', 'events']) } },
    rooms: ['1', '2', '3'].map(n => ({ id: newId(), number: `Hall ${n}`, dormName: 'School building', type: 'General', floor: 0, capacity: 20, active: true, description: '', price: 0, forGender: '' as const })),
  };
  return { people, events: [main, next], audit: [], nextBookingId: 10001 + sample.bookings.length };
}

let memory: Store | undefined;

function load(): Store {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) return JSON.parse(stored) as Store;
  } catch { /* storage is blocked: keep it in memory */ }
  if (!memory) save((memory = fresh()));
  return structuredClone(memory);
}

function save(data: Store) {
  memory = data;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* storage is full or blocked: keep it in memory */ }
}

export const resetDemo = () => save(fresh());

/** The people to choose from at sign-in. */
export const demoUsers = () => {
  const store = load();
  return store.people.map(p => ({ id: p.id, email: p.email, name: p.name, me: me(store, p) }));
};
export const demoToken = (userId: string) => `test:${userId}`;

const info = ({ id, name, place, startDate, endDate, notes }: Data): EventInfo => ({ id, name, place, startDate, endDate, notes });
const OWNER: Member = { role: 'Owner', permissions: permissionSet('all') };
const NOBODY: Member = { role: 'Viewer', permissions: permissionSet([]) };
const memberIn = (p: Person, event: Data): Member | undefined => (p.owner ? OWNER : event.members[p.id]);
const asUser = (p: Person, member: Member): User =>
  ({ id: p.id, email: p.email, name: p.name, forceChangePw: p.forceChangePw, createdAt: p.createdAt, ...member });

const me = (store: Store, p: Person): Me => ({
  user: asUser(p, p.owner ? OWNER : NOBODY),
  events: sortEvents(store.events.filter(e => memberIn(p, e)).map(e => ({ ...info(e), ...memberIn(p, e)! }))),
});

/** Puts someone in exactly these events. */
function setPlaces(store: Store, id: string, places: Place[]) {
  if (places.some(p => !store.events.some(e => e.id === p.id))) throw new HttpError(409, 'That event no longer exists', 'NO_EVENT');
  for (const e of store.events) {
    const place = places.find(p => p.id === e.id);
    if (place) e.members[id] = { role: place.role, permissions: place.permissions };
    else delete e.members[id];
  }
}

const account = (store: Store, p: Person): Account => ({
  id: p.id, email: p.email, name: p.name, owner: p.owner, forceChangePw: p.forceChangePw,
  events: p.owner ? [] : store.events.filter(e => e.members[p.id]).map(e => ({ id: e.id, name: e.name, ...e.members[p.id] })),
});

/** `data` is the open event. Global routes get the first one and must use `store`. */
interface Call { store: Store; data: Data; person: Person; user: User; id: string; body: Record<string, unknown>; query: Record<string, string> }
type Handler = (call: Call) => unknown;

const missing = (what: string) => new HttpError(404, `That ${what} no longer exists`);
const sortLots = (lots: BeddingLot[]) => lots.map((l, i) => ({ l, i })).sort((a, b) => a.l.date.localeCompare(b.l.date) || a.i - b.i).map(x => x.l);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const has = (value: string, part: string) => value.toLowerCase().includes(part.toLowerCase());

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const item = list.find(x => x.id === id);
  if (!item) throw missing(what);
  return item;
}

function log({ data, user }: Pick<Call, 'user'> & { data: { audit: AuditEntry[] } }, action: string, entity: string, entityId: string, label = '') {
  data.audit.unshift({ id: newId(), timestamp: new Date().toISOString(), userEmail: user.email, action, entity, entityId, label });
  data.audit.length = Math.min(data.audit.length, 200);
}

function remove<T extends { id: string }>(list: T[], id: string, what: string): T {
  const item = find(list, id, what);
  list.splice(list.indexOf(item), 1);
  return item;
}

const counted = (data: Data): RoomWithCounts[] => data.rooms.map(r => {
  const here = data.bookings.filter(b => b.roomNo === r.number);
  return {
    ...r,
    checkedIn: here.filter(b => b.status === 'Checked In').length,
    reserved: here.filter(b => b.status === 'Reserved').length,
    badges: badgesOf(here.filter(b => takesBed(b.status))),
    needsRepair: data.tickets.some(t => t.roomNo === r.number && needsRepair(t)),
    ...(data.settings.bedsByDate ? { stays: groupStays(here.filter(b => takesBed(b.status))) } : {}),
  };
});

const active = (data: Data) => data.bookings.filter(b => takesBed(b.status));

function claimBed(data: Data, roomNo: string, who: (InRoom & Pick<Booking, 'gender' | 'ageCategory'>)[], except?: string) {
  const room = data.rooms.find(r => r.number === roomNo) ?? null;
  if (room) checkFits(room, who);
  const questions = roomQuestions(room, active(data).filter(b => b.roomNo === roomNo && b.id !== except), who, data.settings.bedsByDate);
  return { room: room!, questions };
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const firstDay = (b: Booking) => b.checkIn || b.estCheckIn;

function paged<T>(rows: T[], query: Record<string, string>): Page<T> {
  const { page, pageSize, offset } = paging(query);
  return { data: rows.slice(offset, offset + pageSize), total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / pageSize)) };
}

function change(call: Call, b: Booking, action: string, changes: Partial<Booking>) {
  Object.assign(b, changes, { updatedBy: call.user.email, updatedAt: new Date().toISOString() });
  log(call, action, 'bookings', b.id, b.guestName);
  return b;
}

const move = (step: Step) => (call: Call) => {
  const { data, body, user } = call;
  const lead = find(data.bookings, call.id, 'booking');
  const ids = Array.isArray(body.family) ? body.family : null;
  const others = (ids || body.family === true) && lead.familyId
    ? data.bookings.filter(b => b.familyId === lead.familyId && b !== lead && b.status === lead.status && (!ids || ids.includes(b.id))) : [];
  const all = [lead, ...others];
  const changes = moveAll(step, all, body, user.email, data.settings.beddingKinds);
  if (step === 'check_in' && data.settings.bedsByDate && body.force !== true) {
    askOnce(earlyQuestions(all, all.map((b, i) => ({ ...b, ...changes[i] })), active(data), data.rooms));
  }
  all.forEach((b, i) => change(call, b, step, changes[i]));
  return lead;
};

function add(call: Call, fields: BookingFields, payment: Payment, familyId: string): Booking {
  const now = new Date().toISOString();
  const b: Booking = {
    id: newId(), bookingId: call.store.nextBookingId++, ...fields, ...payment, familyId, owes: {},
    createdBy: call.user.email, updatedBy: call.user.email, createdAt: now, updatedAt: now,
  };
  call.data.bookings.push(b);
  log(call, b.status === 'Reserved' ? 'reserve' : 'check_in', 'bookings', b.id, b.guestName);
  return b;
}

function cities(data: Data): string[] {
  const uses = new Map<string, number>();
  for (const b of data.bookings) if (b.city) uses.set(b.city, (uses.get(b.city) ?? 0) + 1);
  return [...uses].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
}

function book(call: Call, body: Call['body']): Booking[] {
  const all = tidyCities(familyBookings(body, call.data.settings), cities(call.data));
  const rooms = new Map<string, Room>();
  const questions = [];
  for (const [roomNo, who] of byRoom(all)) {
    const claim = claimBed(call.data, roomNo, who);
    rooms.set(roomNo, claim.room);
    questions.push(...claim.questions);
  }
  if (body.force !== true) askOnce(questions);
  const payments = splitPayment(all.map(b => unpaid(rooms.get(b.roomNo)!.price)), body, call.user.email);
  const family = all.length > 1 ? newId() : '';
  return all.map((b, i) => add(call, b, payments[i], family));
}

function copyInto(store: Store, user: User, to: Data, from: unknown, staff: boolean, isNew = false) {
  const source = store.events.find(e => e.id === from && e !== to);
  if (!source) throw new HttpError(400, 'Please choose another event to copy from');
  const rooms = source.rooms.filter(r => !to.rooms.some(x => x.number === r.number)).map(r => ({ ...r, id: newId() }));
  to.rooms.push(...rooms);
  if (isNew) to.settings = structuredClone(source.settings);
  else Object.assign(to.settings, joinLists(to.settings, source.settings), { upi: to.settings.upi.id ? to.settings.upi : { ...source.settings.upi } });
  // Without the kinds that left its list
  const stock = Object.fromEntries(Object.entries(stockOf(source.lots)).filter(([kind]) => source.settings.beddingKinds.includes(kind)));
  if (beddingCount(stock) && !to.lots.length) to.lots = [{ id: newId(), date: today(), note: '', createdBy: user.email, items: stock }];
  const people = staff ? source.staff.filter(p => !to.staff.some(x => x.name.toLowerCase() === p.name.toLowerCase())).map(p => ({ ...p, id: newId() })) : [];
  to.staff.push(...people);
  log({ data: to, user }, 'copy_event', 'events', to.id, source.name);
  return { rooms: rooms.length, staff: people.length };
}

function reprice(data: Data, room: Room) {
  for (const b of active(data)) if (b.roomNo === room.number && !b.paid && !b.amountPaid) b.price = room.price;
}

function newRequest(data: Data, id: string) {
  const r = find(data.requests, id, 'request');
  if (r.status !== 'New') throw new HttpError(409, `This request is already ${r.status.toLowerCase()}`);
  return r;
}

function usesOf(data: Data): Uses {
  const found = noUses();
  const count = (list: ListKey, name: string, by: UsedBy) => { const u = (found[list][name] ??= {}); u[by] = (u[by] ?? 0) + 1; };
  for (const r of data.rooms) count('roomTypes', r.type, 'room');
  for (const t of data.tickets) count('maintCategories', t.category, 'ticket');
  for (const b of data.bookings) {
    if (b.badge) count('badges', b.badge, 'booking');
    for (const kind of new Set([...Object.keys(b.bedding), ...Object.keys(b.owes)])) count('beddingKinds', kind, 'booking');
  }
  for (const l of data.lots) for (const kind of Object.keys(l.items)) count('beddingKinds', kind, 'lot');
  return found;
}

function rename(data: Data, { key, name, to }: { key: ListKey; name: string; to: string }) {
  if (key === 'roomTypes') {
    for (const r of data.rooms) if (r.type === name) r.type = to;
    for (const r of data.requests) if (r.roomType === name) r.roomType = to;
  } else if (key === 'maintCategories') {
    for (const t of data.tickets) if (t.category === name) t.category = to;
  } else if (key === 'badges') {
    for (const b of data.bookings) if (b.badge === name) b.badge = to;
  } else {
    for (const b of data.bookings) [b.bedding, b.owes] = [renameKind(b.bedding, name, to), renameKind(b.owes, name, to)];
    for (const l of data.lots) l.items = renameKind(l.items, name, to);
  }
}

const handlers: Record<RouteKey, Handler> = {
  'GET /api/auth/me': ({ store, person }) => me(store, person),
  'POST /api/auth/change-password': ({ store, person, body }) => {
    checkPassword(body.newPassword); // checked but never stored: test users have no password
    person.forceChangePw = false;
    return { token: demoToken(person.id), ...me(store, person) };
  },

  'GET /api/events': ({ store, person }): EventDetails[] => {
    const mine = store.events.filter(e => memberIn(person, e));
    if (!mine.some(e => memberIn(person, e)!.permissions.events) && !person.owner) throw new HttpError(403, 'You don’t have permission to do that');
    return sortEvents(mine.map(e => ({
      ...info(e), rooms: e.rooms.length, bookings: e.bookings.length,
      staying: e.bookings.filter(b => b.status === 'Checked In').length,
      people: store.people.filter(p => !p.owner && e.members[p.id]).length,
      collected: person.owner ? sum(e.bookings.map(b => b.amountPaid)) : 0,
      due: person.owner ? sum(e.bookings.map(amountDue)) : 0,
    })));
  },
  'POST /api/events': ({ store, user, body }) => {
    const event = emptyEvent(newId(), checkEvent(body));
    store.events.push(event);
    log({ data: event, user }, 'create_event', 'events', event.id, event.name);
    if (body.copyFrom) copyInto(store, user, event, body.copyFrom, body.copyStaff === true, true);
    return info(event);
  },
  'PUT /api/events/:id': ({ store, user, id, body }) => {
    const event = find(store.events, id, 'event');
    Object.assign(event, checkEvent(body, info(event)));
    log({ data: event, user }, 'update_event', 'events', id, event.name);
    return info(event);
  },
  'POST /api/events/:id/copy': ({ store, user, id, body }) => {
    const event = find(store.events, id, 'event');
    checkNotOver(event);
    return copyInto(store, user, event, body.from, body.staff === true);
  },
  'GET /api/events/:id/backup': ({ store, user, id }): Backup => {
    const e = find(store.events, id, 'event');
    log({ data: e, user }, 'backup_event', 'events', id, e.name);
    e.backupAt = e.audit[0].timestamp;
    return {
      event: info(e), rooms: sortRooms(e.rooms), bookings: [...e.bookings].sort((a, b) => a.bookingId - b.bookingId), tickets: sortTickets(e.tickets), lots: sortLots(e.lots),
      staff: [...e.staff].sort((a, b) => a.name.localeCompare(b.name)), requests: [...e.requests].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), settings: e.settings,
      users: store.people.filter(p => !p.owner && e.members[p.id]).map(p => ({ name: p.name, email: p.email, ...e.members[p.id] })).sort((a, b) => a.name.localeCompare(b.name)),
      names: Object.fromEntries(store.people.filter(p => p.name).map(p => [p.email, p.name])),
    };
  },
  'DELETE /api/events/:id': ({ store, user, id, body }) => {
    const event = find(store.events, id, 'event');
    if (body.name !== event.name) throw new HttpError(400, 'Type the event’s name exactly to delete it');
    remove(store.events, id, 'event');
    log({ data: store, user }, 'delete_event', 'events', id, event.name);
    return { success: true };
  },

  'GET /api/changes': ({ data }) => ({ version: `${data.audit[0]?.id ?? ''} ${data.requests.length} ${today()}` }),
  'GET /api/dashboard': ({ data }) => {
    const came = data.bookings.flatMap(b => b.receipts).filter(x => x.date === today());
    return buildDashboard(counted(data), active(data), {
      byDate: data.settings.bedsByDate, backup: backupState(data.backupAt ?? '', data.audit.find(a => a.action !== 'backup_event')?.timestamp ?? '', data.bookings.length > 0),
      collected: sum(came.map(x => x.amount)), collectedUpi: sum(came.filter(x => x.via === 'UPI').map(x => x.amount)),
    });
  },
  'GET /api/reports': ({ data, query }) =>
    buildReport(data.bookings, new Map(data.rooms.map(r => [r.number, r.dormName])), reportRange(query)),

  'GET /api/bookings/active': ({ data }) => [...active(data)].reverse(),
  'GET /api/bookings': ({ data, query }) => {
    const f = bookingFilters(query);
    return paged(data.bookings.filter(b =>
      (!f.room || same(b.roomNo, f.room)) && (!f.roomType || data.rooms.some(r => r.number === b.roomNo && r.type === f.roomType)) && (!f.q || has(b.guestName, f.q) || has(b.contact, f.q) || has(b.city, f.q)) && (!f.city || same(b.city, f.city))
      && (!f.status || b.status === f.status)
      && (!f.payment || (f.payment === 'paid' ? b.paid : amountDue(b) > 0 && (f.payment === 'due' || b.amountPaid > 0)))
      && (!f.gender || b.gender === f.gender) && (!f.badge || b.badge === f.badge) && (!f.bookingType || b.bookingType === f.bookingType)
      && (!f.from || firstDay(b) >= f.from) && (!f.to || (firstDay(b) !== '' && firstDay(b) <= f.to)),
    ).sort((a, b) => firstDay(b).localeCompare(firstDay(a)) || b.bookingId - a.bookingId), query);
  },
  'GET /api/bookings/choices': ({ data }) => guestChoices(data.bookings.map(b => b.city), data.bookings.map(b => b.roomNo)),
  'GET /api/bookings/:id/pass': ({ data, id }) => {
    const b = data.bookings.find(x => x.id === id);
    if (!b) throw noPass();
    return [b, ...data.bookings.filter(x => x !== b && x.familyId && x.familyId === b.familyId).sort((x, y) => x.bookingId - y.bookingId)];
  },
  'POST /api/bookings': call => book(call, call.body)[0],
  'POST /api/bookings/import': (call): ImportResult => {
    const { bookings, errors } = planGuests(call.body.rows, call.body.kind, call.data.rooms, active(call.data), call.user.email, call.data.settings);
    if (errors.length) return nothingSaved(errors);
    const families = new Map<string, string>();
    for (const { family, ...b } of tidyCities(bookings, cities(call.data))) {
      if (family && !families.has(family)) families.set(family, newId());
      add(call, b, paymentOf(b), families.get(family) ?? '');
    }
    return { ...nothingSaved([]), saved: bookings.length };
  },
  'POST /api/bookings/mass': call => {
    const { data, body } = call;
    const m = checkMass(body, data.settings.badges);
    const before = data.bookings.filter(b => m.ids.includes(b.id));
    const after = massChanges(m, before);
    if (m.action === 'badge' && body.force !== true) askOnce(massQuestions(before, after, active(data), data.settings.bedsByDate));
    if (m.action === 'check_in' && data.settings.bedsByDate && body.force !== true) askOnce(earlyQuestions(before, after, active(data), data.rooms));
    for (const b of after) change(call, find(data.bookings, b.id, 'booking'), m.action === 'badge' ? 'update_booking' : m.action, b);
    return { saved: after.length, skipped: m.ids.length - after.length };
  },
  'POST /api/bookings/:id/check-in': move('check_in'),
  'POST /api/bookings/:id/check-out': move('check_out'),
  'POST /api/bookings/:id/cancel': move('cancel'),
  'POST /api/bookings/:id/payment': move('take_payment'),
  'POST /api/bookings/:id/bedding-back': call => move('bedding_back')({ ...call, body: {} }),
  'GET /api/bedding': ({ data }): BeddingState => ({
    lots: sortLots(data.lots), stock: stockOf(data.lots),
    out: addUp(data.bookings.filter(b => b.status === 'Checked In').map(b => b.bedding)),
    missing: addUp(data.bookings.map(b => b.owes)),
    guests: data.bookings.filter(b => beddingCount(b.owes) > 0).sort((a, b) => b.checkOut.localeCompare(a.checkOut) || a.bookingId - b.bookingId),
  }),
  'POST /api/bedding': call => {
    const lot = { id: newId(), createdBy: call.user.email, ...checkLot(call.body, call.data.settings.beddingKinds) };
    call.data.lots.push(lot);
    log(call, 'add_bedding', 'bedding', lot.id, beddingText(lot.items, call.data.settings.beddingKinds));
    return lot;
  },
  'PUT /api/bedding/:id': call => {
    const lot = find(call.data.lots, call.id, 'stock');
    Object.assign(lot, checkLot(call.body, call.data.settings.beddingKinds, lot));
    log(call, 'update_bedding', 'bedding', lot.id, beddingText(lot.items, call.data.settings.beddingKinds));
    return lot;
  },
  'DELETE /api/bedding/:id': call => {
    const lot = remove(call.data.lots, call.id, 'stock');
    log(call, 'delete_bedding', 'bedding', lot.id, beddingText(lot.items, call.data.settings.beddingKinds));
    return { success: true };
  },
  'PUT /api/bookings/:id': call => {
    const { data, body, id } = call;
    const before = find(data.bookings, id, 'booking');
    checkEdit(body.updatedAt, before.updatedAt);
    const edited = editBooking(before, body, data.settings);
    const b = edited.city.toLowerCase() === before.city.toLowerCase() ? edited : tidyCities([edited], cities(data))[0];
    const movesIn = takesBed(b.status) && (b.roomNo !== before.roomNo || !takesBed(before.status));
    const who = [{ ...b, familyId: before.familyId }];
    const claim = movesIn ? claimBed(data, b.roomNo, who, id) : null;
    const here = data.rooms.find(r => r.number === b.roomNo);
    if (body.force !== true) {
      const byDate = data.settings.bedsByDate;
      const longer = needsBed(before, b, byDate);
      const others = longer || (takesBed(b.status) && !b.badge !== !before.badge) ? active(data).filter(x => x.roomNo === b.roomNo && x.id !== id) : [];
      askOnce(claim ? claim.questions : longer && here ? roomQuestions({ ...here, active: true }, others, who, true) : badgeQuestion(b.roomNo, others, who, byDate));
    }
    const room = claim?.room;
    if (!movesIn && here && takesBed(b.status) && (b.gender !== before.gender || b.ageCategory !== before.ageCategory)) checkFits(here, [b]);
    return change(call, before, 'update_booking', { ...b, ...checkPayment(room ? inRoomFor(paymentOf(before), room.price) : paymentOf(before), body, call.user.email) });
  },
  'DELETE /api/bookings/:id': call => {
    const b = remove(call.data.bookings, call.id, 'booking');
    log(call, 'delete_booking', 'bookings', b.id, b.guestName);
    return { success: true };
  },

  'GET /api/rooms': ({ data }) => sortRooms(counted(data)),
  'POST /api/rooms': call => {
    const room = { id: newId(), ...checkRoom(call.body, call.data.settings.roomTypes) };
    if (call.data.rooms.some(r => r.number === room.number)) throw new HttpError(409, 'A room with that number already exists');
    call.data.rooms.push(room);
    log(call, 'create_room', 'rooms', room.id, room.number);
    return room;
  },
  'POST /api/rooms/import': (call): ImportResult => {
    const plan = planRooms(call.body.rows, call.data.rooms, call.body.update === true, active(call.data), call.data.settings.roomTypes);
    if (plan.errors.length) return nothingSaved(plan.errors);
    for (const r of plan.add) {
      const room = { id: newId(), ...r };
      call.data.rooms.push(room);
      log(call, 'create_room', 'rooms', room.id, room.number);
    }
    for (const r of plan.change) {
      Object.assign(find(call.data.rooms, r.id, 'room'), r);
      reprice(call.data, r);
      log(call, 'update_room', 'rooms', r.id, r.number);
    }
    return { saved: plan.add.length, updated: plan.change.length, skipped: plan.skipped, errors: [] };
  },
  'PUT /api/rooms/:id': call => {
    const room = find(call.data.rooms, call.id, 'room');
    const next = checkRoom(call.body, call.data.settings.roomTypes, room);
    if (next.forGender !== room.forGender) checkRoomChange(next, active(call.data).filter(b => b.roomNo === room.number));
    Object.assign(room, next);
    reprice(call.data, room);
    log(call, 'update_room', 'rooms', room.id, room.number);
    return room;
  },
  'DELETE /api/rooms/:id': call => {
    const room = find(call.data.rooms, call.id, 'room');
    if (active(call.data).some(b => b.roomNo === room.number)) throw new HttpError(409, 'This room still has guests or reservations');
    remove(call.data.rooms, call.id, 'room');
    log(call, 'delete_room', 'rooms', room.id, room.number);
    return { success: true };
  },

  'GET /api/requests': ({ data }): Requests => ({
    open: data.requestOpen, token: data.requestToken,
    requests: [...data.requests].sort((a, b) => Number(a.status !== 'New') - Number(b.status !== 'New') || b.createdAt.localeCompare(a.createdAt)),
  }),
  'PUT /api/requests/link': call => {
    const { data, body } = call;
    data.requestOpen = body.open === true;
    data.requestToken ||= newId().slice(0, 12);
    log(call, data.requestOpen ? 'open_requests' : 'close_requests', 'events', data.id);
    return { open: data.requestOpen, token: data.requestToken };
  },
  'POST /api/requests/:id/approve': call => {
    const r = newRequest(call.data, call.id);
    const all = book(call, requestBooking(r, call.body));
    Object.assign(r, { status: 'Approved', handledBy: call.user.email, roomNo: [...new Set(all.map(b => b.roomNo))].join(', ') });
    log(call, 'approve_request', 'requests', r.id, r.people[0].guestName);
    return all[0];
  },
  'POST /api/requests/:id/refuse': call => {
    const r = newRequest(call.data, call.id);
    Object.assign(r, { status: 'Refused', handledBy: call.user.email });
    log(call, 'refuse_request', 'requests', r.id, r.people[0].guestName);
    return { success: true };
  },

  'GET /api/maintenance': ({ data }) => sortTickets(data.tickets),
  'POST /api/maintenance': call => {
    const ticket = { id: newId(), ...checkTicket(call.body, call.user.name || call.user.email, call.data.settings.maintCategories) };
    call.data.tickets.push(ticket);
    log(call, 'create_ticket', 'maintenance', ticket.id, ticket.roomNo);
    return ticket;
  },
  'PUT /api/maintenance/:id': call => {
    const ticket = find(call.data.tickets, call.id, 'ticket');
    Object.assign(ticket, checkTicket(call.body, call.user.name || call.user.email, call.data.settings.maintCategories, ticket));
    log(call, 'update_ticket', 'maintenance', ticket.id, ticket.roomNo);
    return ticket;
  },
  'DELETE /api/maintenance/:id': call => {
    const ticket = remove(call.data.tickets, call.id, 'ticket');
    log(call, 'delete_ticket', 'maintenance', ticket.id, ticket.roomNo);
    return { success: true };
  },

  'GET /api/staff': ({ data }) => [...data.staff].sort((a, b) => a.name.localeCompare(b.name)),
  'POST /api/staff': call => {
    const member = { id: newId(), ...checkStaff(call.body) };
    call.data.staff.push(member);
    log(call, 'create_staff', 'staff', member.id, member.name);
    return member;
  },
  'PUT /api/staff/:id': call => {
    const member = find(call.data.staff, call.id, 'staff member');
    Object.assign(member, checkStaff(call.body, member));
    log(call, 'update_staff', 'staff', member.id, member.name);
    return member;
  },
  'DELETE /api/staff/:id': call => {
    const member = remove(call.data.staff, call.id, 'staff member');
    log(call, 'delete_staff', 'staff', member.id, member.name);
    return { success: true };
  },

  'GET /api/users': ({ store }) => [...store.people]
    .sort((a, b) => Number(b.owner) - Number(a.owner) || a.name.localeCompare(b.name)).map(p => account(store, p)),
  'POST /api/users': call => {
    const { store, data, body } = call;
    const email = checkEmail(body.email);
    const u = checkUser(body);
    const places = checkPlaces(body.events) ?? [{ id: data.id, role: u.role as Place['role'], permissions: u.permissions }];
    checkPassword(body.password);
    if (store.people.some(p => p.email === email)) throw new HttpError(409, 'That email address already has an account');
    const person: Person = { id: newId(), email, name: u.name, owner: u.role === 'Owner', forceChangePw: u.forceChangePw, createdAt: new Date().toISOString() };
    store.people.push(person);
    if (!person.owner) setPlaces(store, person.id, places);
    log(call, 'create_user', 'users', person.id, person.name);
    return account(store, person);
  },
  'PUT /api/users/:id': call => {
    const { store, data, body, id } = call;
    const target = find(store.people, id, 'user');
    if (body.password) checkPassword(body.password);
    const places = checkPlaces(body.events);
    const place = memberIn(target, data);
    const u = checkUser(body, { name: target.name, forceChangePw: target.forceChangePw, ...(place ?? NOBODY) });
    if (id === call.person.id && u.role !== 'Owner') throw new HttpError(400, 'You can’t take the Owner role away from yourself');
    Object.assign(target, { name: u.name, owner: u.role === 'Owner', forceChangePw: u.forceChangePw });
    if (!target.owner && places) setPlaces(store, id, places);
    else if (!target.owner) data.members[id] = { role: u.role, permissions: u.permissions };
    log(call, places || place ? 'update_user' : 'add_user', 'users', id, target.name);
    return account(store, target);
  },
  'DELETE /api/users/:id': call => {
    const target = find(call.store.people, call.id, 'user');
    if (target.owner) throw new HttpError(400, 'Owners have every event. Change their role first.');
    if (!call.data.members[call.id]) throw new HttpError(404, 'That user isn’t in this event');
    delete call.data.members[call.id];
    log(call, 'remove_user', 'users', call.id, target.name);
    return { success: true };
  },
  'DELETE /api/accounts/:id': ({ store, user, id }) => {
    if (id === user.id) throw new HttpError(400, 'You can’t delete your own account');
    const gone = remove(store.people, id, 'user');
    for (const e of store.events) delete e.members[id];
    log({ data: store, user }, 'delete_user', 'users', id, gone.name);
    return { success: true };
  },

  'GET /api/settings': ({ data }) => data.settings,
  'GET /api/settings/uses': ({ data }) => usesOf(data),
  'PUT /api/settings': call => {
    const { data, body } = call;
    if (isOneSetting(body.key)) {
      const { key, value } = checkSetting(body, call.user.role);
      Object.assign(data.settings, { [key]: value });
      log(call, 'update_settings', 'settings', key);
      return { key, value };
    }
    const change = changeList(body, data.settings);
    checkUnused(change, usesOf(data));
    if (change.step === 'rename') rename(data, change);
    data.settings[change.key] = change.list;
    log(call, `${change.step}_option`, 'settings', change.key, change.step === 'rename' ? `${change.name} → ${change.to}` : change.name);
    return { key: change.key, value: change.list };
  },
  'GET /api/names': ({ store, data }) => Object.fromEntries(store.people.filter(p => p.name && memberIn(p, data)).map(p => [p.email, p.name])),
  'GET /api/audit-logs': ({ store, data }) => [...data.audit, ...store.audit].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 200),
  'POST /api/errorlogs': () => ({ success: true }),
  'GET /api/errorlogs': () => [],
};

const table = (Object.keys(ROUTES) as RouteKey[]).map(key => {
  const [method, path] = key.split(' ');
  return { key, method, pattern: new RegExp(`^${path.replace(':id', '([^/]+)')}$`) };
});

/** The page where guests ask for a room, without signing in. */
function publicRequest(store: Store, method: string, token: string, body: Record<string, unknown>) {
  const event = store.events.find(e => e.requestToken === token && e.requestOpen && e.endDate >= today());
  if (!event) throw new HttpError(404, 'This event isn’t taking requests now');
  if (method === 'GET') return requestPage(info(event), event.settings.form);
  const r = checkRequest(body, event, event.settings.form);
  const phone = (value: string) => value.replace(/\D/g, '');
  if (event.requests.filter(x => x.status === 'New' && phone(x.contact) === phone(r.contact)).length >= 3) {
    throw new HttpError(429, 'We already have your request. Please wait for an answer.');
  }
  event.requests.push({ id: newId(), createdAt: new Date().toISOString(), ...r, status: 'New', handledBy: '', roomNo: '' });
  save(store);
  return { success: true };
}

export async function demoRequest(method: string, url: string, body: unknown, token: string | null, eventId: string | null): Promise<unknown> {
  await new Promise(resolve => setTimeout(resolve, 0));
  const { pathname, searchParams } = new URL(url, 'http://test');
  const store = load();
  const link = /^\/api\/public\/([^/]+)$/.exec(pathname)?.[1];
  if (link) return publicRequest(store, method, link, (body ?? {}) as Record<string, unknown>);
  for (const { key, method: m, pattern } of table) {
    const match = m === method ? pattern.exec(pathname) : null;
    if (!match) continue;
    const person = store.people.find(p => token === demoToken(p.id));
    if (!person) throw new HttpError(401, 'Please sign in again', 'SIGNED_OUT');
    if (person.forceChangePw && !pathname.startsWith('/api/auth/')) throw new HttpError(403, 'Please change your password first', 'CHANGE_PASSWORD');

    const rule: Rule = ROUTES[key];
    const event = store.events.find(e => e.id === eventId);
    const member = rule.global ? (person.owner ? OWNER : NOBODY) : event && memberIn(person, event);
    if (!member) throw new HttpError(403, 'You don’t have access to that event', 'NO_EVENT');
    const user = asUser(person, member);
    if (!can(user, rule)) throw new HttpError(403, 'You don’t have permission to do that');
    if (!rule.global && method !== 'GET' && !rule.past) checkNotOver(event!);
    const result = handlers[key]({
      store, data: event ?? store.events[0], person, user, id: match[1] ?? '',
      body: (body ?? {}) as Record<string, unknown>, query: Object.fromEntries(searchParams),
    });
    // Copy first, so a page can't change stored data by accident
    const copy = structuredClone(result);
    // A backup is the one thing to read that leaves a note
    if (method !== 'GET' || pathname.endsWith('/backup')) save(store);
    return copy;
  }
  throw new HttpError(404, 'Not found');
}
