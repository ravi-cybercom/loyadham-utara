// Excel files, in and out. The two libraries load only when someone uses them.
import { gujarati, t } from '../i18n';
import { isDate, today } from '../../shared/dates';
import { PERMISSIONS } from '../../shared/access';
import type { Asking, Backup, BeddingLot, Booking, GuestRequest, Page, Report, Room, RoomWithCounts, RoomWithGuests, StaffMember, Ticket } from '../../shared/types';
import { amountDue, beddingText, stayDays, withOwn } from '../../shared/rules';
import { api, HttpError } from './api';
import type { Who } from './who';

type Value = string | number | Date | undefined;
/** `[heading, width, value]` */
export type Column<T> = [string, number, (x: T) => Value];
export interface Sheet { name: string; headings: string[]; widths: number[]; rows: Value[][] }

/** A real date in the sheet, so that Excel can sort it. */
const day = (d: string) => (d ? new Date(`${d}T00:00:00Z`) : undefined);

export function sheet<T>(name: string, columns: Column<T>[], list: T[]): Sheet {
  return {
    name: t(name), headings: columns.map(c => t(c[0])), widths: columns.map(c => c[1]), rows: list.map(x => columns.map(c => c[2](x))),
  };
}

export async function saveExcel(file: string, sheets: Sheet[]) {
  const { default: write } = await import('write-excel-file/browser');
  const cell = (v: Value) => (v === undefined || v === '' ? null
    : v instanceof Date ? { value: v, type: Date, format: 'dd/mm/yyyy' }
    : typeof v === 'number' ? { value: v, type: Number } : { value: v, type: String });
  await write(sheets.map(s => ({
    sheet: s.name.slice(0, 31), stickyRowsCount: 1, columns: s.widths.map(width => ({ width })),
    data: [s.headings.map(value => ({ value, type: String, fontWeight: 'bold' as const })), ...s.rows.map(row => row.map(cell))],
  }))).toFile(`${file.replace(/[\\/:*?"<>|]+/g, ' ').trim()}, ${today()}.xlsx`);
}

/** Every page of a long list. */
export async function allPages<T>(path: (page: number) => string): Promise<T[]> {
  const list: T[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const answer = await api<Page<T>>('GET', path(page));
    list.push(...answer.data);
    pages = answer.pages;
  }
  return list;
}

// ── What each list holds ──────────────────────────────────────────────────────
export const ROOM_COLUMNS: Column<Room>[] = [
  ['Room number', 14, r => r.number], ['Building', 22, r => r.dormName], ['Type', 14, r => r.type], ['Floor', 8, r => r.floor], ['Beds', 8, r => r.capacity],
  ['For', 10, r => t(r.forGender === 'Male' ? 'Men' : r.forGender === 'Female' ? 'Women' : 'Anyone')], ['Price per guest', 15, r => r.price], ['Open', 8, r => t(r.active ? 'Yes' : 'No')], ['Notes', 30, r => r.description],
];
const ROOM_COUNTS: Column<RoomWithCounts>[] = [['Guests staying', 15, r => r.checkedIn], ['Reserved', 11, r => r.reserved]];

/** Only where someone has one */
const badgeColumn = <T,>(list: T[], of: (x: T) => string): Column<T>[] => (list.some(of) ? [['Badge', 14, of]] : []);
const bookingColumns = (who: Who, kinds: string[], list: Booking[]): Column<Booking>[] => [
  ['Booking', 10, b => b.bookingId], ['Guest name', 26, b => b.guestName], ...badgeColumn(list, b => b.badge), ['Gender', 10, b => t(b.gender)], ['Age group', 11, b => t(b.ageCategory)], ['City', 16, b => b.city], ['Phone', 16, b => b.contact],
  ['Room number', 14, b => b.roomNo], ['Status', 13, b => t(b.status)], ['Kind', 13, b => t(b.bookingType === 'Walk-In' ? 'Walk-in' : b.bookingType)],
  ['Arrives on', 13, b => day(b.estCheckIn)], ['Checked in', 13, b => day(b.checkIn)], ['Leaves on', 13, b => day(b.estCheckOut)], ['Checked out', 13, b => day(b.checkOut)], ['Days', 8, b => stayDays(b) ?? undefined],
  ['Price', 10, b => b.price], ['Amount paid', 13, b => (b.receipts.length ? b.amountPaid : undefined)], ['Still to pay', 13, b => amountDue(b)], ['Paid by', 10, b => b.paidVia], ['Paid on', 13, b => day(b.paidAt)], ['Taken by', 24, b => b.paidBy && who(b.paidBy)],
  ...kinds.map((k): Column<Booking> => [k, 10, b => b.bedding[k] ?? 0]), ['Notes', 30, b => b.notes],
];

export const roomSheet = (rooms: RoomWithCounts[]) => sheet<RoomWithCounts>('Rooms', [...ROOM_COLUMNS, ...ROOM_COUNTS], rooms);
export const bookingSheet = (list: Booking[], who: Who, kinds: string[]) => sheet('Bookings', bookingColumns(who, withOwn(kinds, ...list.map(b => b.bedding)), list), list);
export const staffSheet = (list: StaffMember[]) => sheet<StaffMember>('Staff', [
  ['Name', 26, s => s.name], ['Job', 20, s => s.role], ['Department', 18, s => s.department], ['Phone', 16, s => s.phone], ['Email', 28, s => s.email],
  ['Shift', 10, s => t(s.shift)], ['Status', 11, s => t(s.status)], ['Joined on', 13, s => day(s.joinDate)],
], list);
/** One person on a request */
export interface Asked { r: GuestRequest; p: Asking }
const asked = (r: GuestRequest) => today(new Date(r.createdAt));
export const requestSheet = (list: Asked[], who: Who) => sheet<Asked>('Requests', [
  ['Guest name', 26, x => x.p.guestName], ['Relation', 16, x => t(x.p.relation || (x.p === x.r.people[0] ? 'Main guest' : ''))], ['Main guest', 26, x => x.r.people[0].guestName], ['Gender', 10, x => t(x.p.gender)], ['Age group', 11, x => t(x.p.ageCategory)],
  ['City', 16, x => x.r.city], ['Phone', 16, x => x.p.contact || x.r.contact], ['Arrives on', 13, x => day(x.p.arrive)], ['Leaves on', 13, x => day(x.p.leave)], ['Status', 13, x => t(x.r.status)],
  ['Room number', 14, x => x.r.roomNo], ['Asked on', 13, x => day(asked(x.r))], ['Handled by', 24, x => x.r.handledBy && who(x.r.handledBy)], ['Notes', 30, x => x.r.notes], ['Answers', 40, x => x.r.answers.map(a => `${a.question} ${a.answer}`).join('\n')],
], list);
/** The same with what fits on paper: a family stays together, so its main guest stands above it */
export const requestPaper = (list: Asked[]) => sheet<Asked>('Requests', [
  ['Guest name', 24, x => x.p.guestName], ['Relation', 22, x => (x.p === x.r.people[0] ? t('Main guest') : `${t(x.p.relation || 'Family member')} (${x.r.people[0].guestName})`)], ['Gender', 9, x => t(x.p.gender)], ['Age group', 11, x => t(x.p.ageCategory)],
  ['City', 14, x => x.r.city], ['Phone', 14, x => x.p.contact || x.r.contact], ['Arrives on', 12, x => day(x.p.arrive)], ['Leaves on', 12, x => day(x.p.leave)], ['Status', 11, x => t(x.r.status)], ['Room number', 13, x => x.r.roomNo],
], list);

/** `show` leaves out what the page doesn't show */
export const roomGuestSheet = (rooms: RoomWithGuests[], show: { badge: boolean; payment: boolean }) => {
  const list = rooms.flatMap(r => r.guests.map(g => ({ r, g })));
  return sheet<{ r: RoomWithGuests; g: Booking }>('Guests by room', [
  ['Building', 22, x => x.r.dormName], ['Room number', 14, x => x.r.number], ['Type', 14, x => x.r.type], ['Guest name', 26, x => x.g.guestName], ...(show.badge ? badgeColumn(list, x => x.g.badge) : []), ['Gender', 10, x => t(x.g.gender)], ['City', 16, x => x.g.city],
  ['Phone', 16, x => x.g.contact], ['Status', 13, x => t(x.g.status)], ['Arrival', 13, x => day(x.g.checkIn || x.g.estCheckIn)], ['Leaves on', 13, x => day(x.g.estCheckOut)],
  ...(show.payment ? [
    ['Price', 10, x => x.g.price], ['Amount paid', 13, x => (x.g.receipts.length ? x.g.amountPaid : undefined)], ['Still to pay', 13, x => amountDue(x.g)],
  ] satisfies Column<{ r: RoomWithGuests; g: Booking }>[] : []),
], list);
};

export function reportSheets(r: Report): Sheet[] {
  type City = Report['cities'][number];
  type Building = Report['money']['buildings'][number];
  return [
    sheet<Report['daily'][number]>('Day by day', [
      ['Date', 13, d => day(d.date)], ['Checked in', 12, d => d.checkIns], ['Checked out', 12, d => d.checkOuts], ['Received', 12, d => d.collected], ['Cash', 12, d => d.cash], ['UPI', 12, d => d.upi],
    ], r.daily),
    sheet<Building>('Payments', [
      ['Building', 24, b => b.name], ['Guests paid', 13, b => b.payments], ['Total paid', 12, b => b.collected], ['Cash', 12, b => b.cash], ['UPI', 12, b => b.upi],
      ['Discount', 12, b => b.discount], ['Guests who owe', 16, b => b.unpaid], ['Still to receive', 16, b => b.due],
    ], [...r.money.buildings, { ...r.money, name: t('Total') }]),
    sheet<Report['money']['coming'][number]>('Still to receive', [
      ['Guests', 14, c => t(c.status)], ['Number', 10, c => c.guests], ['Paid a part', 12, c => c.part], ['Price', 12, c => c.price], ['Paid so far', 12, c => c.paid], ['Still to receive', 16, c => c.due],
    ], r.money.coming),
    sheet<City>('By city', [
      ['City', 20, c => c.city],
      ...(['checkIns', 'checkOuts'] as const).flatMap(k => (['male', 'female', 'other', 'total'] as const).map((g): Column<City> =>
        [`${k === 'checkIns' ? 'In' : 'Out'}: ${g}`, 12, c => c[k][g]])),
    ], r.cities),
    sheet<Report['pending'][number]>('Still to arrive', [['City', 20, c => c.city], ['Male', 10, c => c.male], ['Female', 10, c => c.female], ['Other', 10, c => c.other], ['Total', 10, c => c.total]], r.pending),
  ];
}

/** Everything in an event. The lists with nothing in them are left out. */
export function backupSheets(b: Backup): Sheet[] {
  const { event, settings: s } = b;
  const who: Who = email => b.names[email] ?? email;
  const kinds = withOwn(s.beddingKinds, ...b.bookings.map(x => x.bedding));
  const families = [...new Set(b.bookings.map(x => x.familyId).filter(Boolean))];
  const paid = b.bookings.flatMap(x => x.receipts.map(r => ({ x, r }))).sort((x, y) => x.r.date.localeCompare(y.r.date));
  const due = b.bookings.reduce((n, x) => n + amountDue(x), 0);
  const about: [string, Value][] = [
    ['Event name', event.name], ['Place', event.place], ['First day', day(event.startDate)], ['Last day', day(event.endDate)], ['Notes', event.notes],
    ['Saved on', day(today())], ['Rooms', b.rooms.length], ['Bookings', b.bookings.length],
    ['Received', paid.reduce((n, x) => n + x.r.amount, 0)], ['Still to receive', due],
    ['Room types', s.roomTypes.join(', ')], ['Service kinds', s.maintCategories.join(', ')], ['Bedding', s.beddingKinds.join(', ')], ['Guest badges', s.badges.join(', ')],
    ['Note at the top of the form', s.form.note], ['UPI ID', s.upi.id], ['Name on the account', s.upi.name],
  ];
  const lists = [
    sheet('Rooms', ROOM_COLUMNS, b.rooms),
    sheet<Booking>('Guests', [...bookingColumns(who, kinds, b.bookings), ['Family', 12, x => (x.familyId ? families.indexOf(x.familyId) + 1 : undefined)],
      ['Not returned', 20, x => beddingText(x.owes, kinds)], ['Added on', 13, x => day(x.createdAt.slice(0, 10))], ['Added by', 24, x => who(x.createdBy)]], b.bookings),
    sheet<(typeof paid)[number]>('Payments', [['Date', 13, x => day(x.r.date)], ['Booking', 10, x => x.x.bookingId], ['Guest name', 26, x => x.x.guestName], ['Room number', 14, x => x.x.roomNo],
      ['Amount paid', 13, x => x.r.amount], ['Paid by', 10, x => x.r.via], ['Taken by', 24, x => x.r.by && who(x.r.by)]], paid),
    requestSheet(b.requests.flatMap(r => r.people.map(p => ({ r, p }))), who),
    sheet<Ticket>('Services', [['Reported on', 13, x => day(x.dateReported)], ['Room number', 14, x => x.roomNo], ['Kind', 16, x => x.category], ['What’s wrong?', 36, x => x.description], ['Priority', 10, x => t(x.priority)], ['Status', 13, x => t(x.status)],
      ['Reported by', 22, x => x.reportedBy], ['Assigned to', 22, x => x.assignedTo], ['Work started', 13, x => day(x.startDate)], ['Work finished', 13, x => day(x.endDate)], ['Comments', 30, x => x.comments]], b.tickets),
    sheet<BeddingLot>('Bedding', [['Date', 13, x => day(x.date)], ...withOwn(s.beddingKinds, ...b.lots.map(x => x.items)).map((k): Column<BeddingLot> => [k, 12, x => x.items[k] ?? 0]), ['Notes', 30, x => x.note], ['Added by', 24, x => who(x.createdBy)]], b.lots),
    staffSheet(b.staff),
    sheet<Backup['users'][number]>('Users', [['Name', 26, x => x.name], ['Email', 28, x => x.email], ['Role', 10, x => t(x.role)],
      ['Pages', 60, x => PERMISSIONS.filter(p => x.permissions[p.key]).map(p => t(p.label)).join(', ')]], b.users),
  ];
  return [sheet<(typeof about)[number]>('Event', [['Event', 24, x => t(x[0])], ['Details', 60, x => x[1]]], about.filter(x => x[1] !== undefined && x[1] !== '')), ...lists.filter(x => x.rows.length)];
}

// ── Reading a file ────────────────────────────────────────────────────────────
/** A column people may fill in: its field, its headings (the first is in the example file) and an example. */
export interface Input { field: string; heads: string[]; example: string | number; width?: number; read?: (text: string, value: unknown) => unknown }

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** 25/12/2026, 25-12-26, 2026-12-25 or a real Excel date */
export function readDay(text: string, value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(text);
  const iso = m ? `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : text;
  return isDate(iso) ? iso : text; // the server says what is wrong with it
}

const word = (choices: Record<string, string>) => (text: string) => (text ? choices[plain(text)] ?? text : '');
const yesNo = (text: string) => (text ? !['no', 'n', 'false', '0', 'closed', 'ના'].includes(plain(text)) : '');
const number = (text: string) => { const t = text.replace(/[₹,\s]/g, ''); return t && !Number.isNaN(Number(t)) ? Number(t) : text; };

export const ROOM_INPUTS: Input[] = [
  { field: 'number', heads: ['Room number', 'Room', 'Room no', 'Number'], example: 'A-101', width: 14 },
  { field: 'dormName', heads: ['Building', 'Dorm'], example: 'Bhavan A', width: 20 },
  { field: 'type', heads: ['Type', 'Room type'], example: 'General', width: 14 },
  { field: 'floor', heads: ['Floor'], example: 1, read: number },
  { field: 'capacity', heads: ['Beds', 'Capacity'], example: 4, read: number },
  { field: 'forGender', heads: ['For', 'Men or women', 'Only for'], example: 'Anyone', read: word({
    men: 'Male', man: 'Male', male: 'Male', gents: 'Male', women: 'Female', woman: 'Female', female: 'Female', ladies: 'Female', anyone: 'Anyone', all: 'Anyone', પુરુષો: 'Male', સ્ત્રીઓ: 'Female', મહિલાઓ: 'Female', બધા: 'Anyone',
  }) },
  { field: 'price', heads: ['Price per guest', 'Price'], example: 500, width: 15, read: number },
  { field: 'active', heads: ['Open'], example: 'Yes', read: yesNo },
  { field: 'description', heads: ['Notes'], example: '', width: 26 },
];

/** Bedding has a column for each kind that the event has: `bedding.Pillow` */
const BEDDING = 'bedding.';
export const guestInputs = (kinds: string[], badges: string[]): Input[] => [
  { field: 'roomNo', heads: ['Room number', 'Room', 'Room no'], example: 'A-101', width: 14 },
  { field: 'guestName', heads: ['Guest name', 'Name', 'Guest'], example: 'Asha Patel', width: 24 },
  { field: 'gender', heads: ['Gender'], example: 'Female', read: word({ m: 'Male', male: 'Male', f: 'Female', female: 'Female', o: 'Other', other: 'Other', પુરુષ: 'Male', સ્ત્રી: 'Female', અન્ય: 'Other' }) },
  { field: 'ageCategory', heads: ['Age group', 'Age'], example: 'Adult', width: 12, read: word({ adult: 'Adult', child: 'Child', પુખ્ત: 'Adult', બાળક: 'Child' }) },
  { field: 'city', heads: ['City'], example: 'Surat', width: 14 },
  { field: 'contact', heads: ['Phone', 'Mobile', 'Contact'], example: '9876543210', width: 15 },
  { field: 'arrive', heads: ['Arrives on', 'Arrival', 'Check in', 'Checked in'], example: 'today', width: 13, read: readDay },
  { field: 'leave', heads: ['Leaves on', 'Departure', 'Check out'], example: '', width: 13, read: readDay },
  { field: 'family', heads: ['Family'], example: 'Patel 1', width: 12 },
  ...(badges.length ? [{ field: 'badge', heads: ['Badge'], example: badges[0], width: 14 }] : []),
  ...kinds.map((k): Input => ({ field: BEDDING + k, heads: [k, `${k}s`, `${k}es`], example: 1, width: 10, read: number })),
  { field: 'amountPaid', heads: ['Amount paid', 'Paid'], example: '', width: 13, read: number },
  { field: 'paidVia', heads: ['Paid by'], example: '', read: word({ cash: 'Cash', upi: 'UPI', રોકડ: 'Cash' }) },
  { field: 'notes', heads: ['Notes'], example: '', width: 26 },
];

/** The bedding of a row together, as a booking holds it */
export const withBedding = (row: Record<string, unknown>) => {
  const [bedding, rest]: Record<string, unknown>[] = [{}, {}];
  for (const [k, v] of Object.entries(row)) if (k.startsWith(BEDDING)) bedding[k.slice(BEDDING.length)] = v; else rest[k] = v;
  return { ...rest, bedding };
};

export const saveExample = (file: string, inputs: Input[]) => saveExcel(file, [{
  name: 'Sheet1', headings: inputs.map(i => t(i.heads[0])), widths: inputs.map(i => i.width ?? 10),
  rows: [inputs.map(i => (i.example === 'today' ? day(today()) : i.example))],
}]);

/** The filled rows of the first sheet, each with its row number in Excel. */
export async function readExcel(file: File, inputs: Input[]): Promise<Record<string, unknown>[]> {
  if (!/\.xlsx$/i.test(file.name)) throw new HttpError(0, 'Please choose an Excel file that ends in .xlsx. In Excel, use Save as to change an older file.');
  const { readSheet } = await import('read-excel-file/browser');
  let data: unknown[][];
  try {
    data = await readSheet(file) as unknown[][];
  } catch {
    throw new HttpError(0, 'That file couldn’t be read. Please save it again in Excel and try once more.');
  }
  const [head = [], ...rows] = data;
  const at = inputs.map(input => head.findIndex(h => typeof h === 'string' && [...input.heads, gujarati(input.heads[0])].some(x => plain(x) === plain(h))));
  if (at[0] < 0) throw new HttpError(0, `The first row needs a column called “${t(inputs[0].heads[0])}”. The example file shows them all.`);
  return rows.map((cells, i): Record<string, unknown> => ({
    row: i + 2,
    ...Object.fromEntries(inputs.flatMap((input, n) => {
      if (at[n] < 0) return [];
      const value = cells[at[n]];
      const text = value === null || value === undefined ? '' : String(value).trim();
      return [[input.field, input.read ? input.read(text, value) : text]];
    })),
  })).filter(row => Object.entries(row).some(([k, v]) => k !== 'row' && v !== ''));
}
