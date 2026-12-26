// Made-up rooms and guests, for trying the site out. No real people.
import { addDays, today } from './dates.js';
import { newBooking, unpaid, type BookingFields } from './rules.js';
import type { Bedding, BeddingLot, EventInfo, Payment, Room, StaffMember, Ticket } from './types.js';

/** Small seeded random generator, so every reset gives the same test data. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MALE = ['Ramesh', 'Suresh', 'Jayesh', 'Manish', 'Paresh', 'Dinesh', 'Nilesh', 'Hitesh', 'Arvind', 'Kiran', 'Bhavesh', 'Mukesh', 'રમેશભાઈ', 'જયેશભાઈ'];
const FEMALE = ['Priya', 'Neha', 'Bharti', 'Kavita', 'Gita', 'Varsha', 'Hansa', 'Jyoti', 'Meena', 'Rekha', 'Daksha', 'Asha', 'ગીતાબેન', 'મીનાબેન'];
const SURNAME = ['Patel', 'Shah', 'Mehta', 'Desai', 'Trivedi', 'Joshi', 'Pandya', 'Rathod', 'Modi', 'Dave', 'Parmar', 'Solanki'];
const SURNAME_GU = ['પટેલ', 'શાહ', 'મહેતા', 'દેસાઈ'];
const CITIES = ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Bhavnagar', 'Gandhinagar', 'Anand', 'Mumbai'];

const ROOMS: [dorm: string, prefix: string, type: string, beds: number, perFloor: number][] = [
  ['Akshar Bhavan', 'A', 'General', 6, 5],
  ['Gopal Bhavan', 'G', 'VIP', 2, 3],
  ['Mukta Bhavan', 'M', 'Guest', 4, 4],
  ['Seva Nivas', 'S', 'Volunteer', 8, 2],
];

export interface Sample {
  rooms: Omit<Room, 'id'>[];
  bookings: (BookingFields & Payment & { owes?: Bedding })[];
  beddingKinds: string[];
  badges: string[];
  lots: Omit<BeddingLot, 'id' | 'createdBy'>[];
  tickets: Omit<Ticket, 'id'>[];
  staff: Omit<StaffMember, 'id'>[];
}

/** The event that holds the sample data: it began a month ago and ends next week. */
export const SAMPLE_EVENT = (now = today()): Omit<EventInfo, 'id'> =>
  ({ name: 'Test event', place: 'Loyadham', startDate: addDays(now, -32), endDate: addDays(now, 8), notes: '' });

const KINDS = ['Mattress', 'Pillow', 'Blanket'];
const BADGES = ['VIP', 'Speaker'];
const LISTS = { beddingKinds: KINDS, badges: BADGES };

export function sampleData(now = today()): Sample {
  const next = random(108);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const between = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));

  const rooms: Sample['rooms'] = ROOMS.flatMap(([dormName, prefix, type, capacity, perFloor]) =>
    [1, 2].flatMap(floor => Array.from({ length: perFloor }, (_, i) => ({
      number: `${prefix}-${floor}0${i + 1}`,
      dormName,
      type: prefix === 'G' && floor === 2 ? 'NRI' : type,
      floor,
      capacity,
      active: true,
      description: '',
      price: prefix !== 'G' ? 0 : floor === 2 ? 1000 : 500,
      // One building with a floor for men and a floor for women
      forGender: prefix !== 'S' ? '' as const : floor === 1 ? 'Male' as const : 'Female' as const,
    }))));
  const closed = rooms.find(r => r.number === 'A-205')!;
  closed.active = false;
  closed.description = 'Closed while the bathroom pipe is repaired.';

  const person = (room?: Sample['rooms'][number]) => {
    const any = next() < 0.48;
    const female = room?.forGender ? room.forGender === 'Female' : any;
    const first = pick(female ? FEMALE : MALE);
    const gujarati = /[^\p{ASCII}]/u.test(first);
    return {
      guestName: `${first} ${pick(gujarati ? SURNAME_GU : SURNAME)}`,
      gender: female ? 'Female' : 'Male',
      ageCategory: next() < 0.14 ? 'Child' : 'Adult',
      // 00000 can't start a real Indian mobile number
      contact: `00000${String(between(10000, 99999))}`,
      city: pick(CITIES),
    };
  };

  const bookings: BookingFields[] = [];
  // Past stays, spread over the last month
  for (let i = 0; i < 70; i++) {
    const checkOut = addDays(now, -between(0, 28));
    const checkIn = addDays(checkOut, -between(1, 4));
    const room = pick(rooms.filter(r => r.active));
    bookings.push({
      ...newBooking({ ...person(room), roomNo: room.number, checkIn, bookingType: 'Walk-In', bedding: { Pillow: 1, Blanket: 1 } }, LISTS, now),
      status: 'Checked Out', checkOut, estCheckOut: checkOut, daysStay: Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000),
    });
  }
  // Tonight: some rooms empty, most part full, a few full, one over
  for (const room of rooms.filter(r => r.active)) {
    const taken = room.number === 'M-101' ? room.capacity + 1
      : ['A-101', 'G-102', 'M-203'].includes(room.number) ? room.capacity
        : next() < 0.25 ? 0 : between(1, Math.max(1, room.capacity - 1));
    for (let i = 0; i < taken; i++) {
      const reserved = i > 0 && next() < 0.2;
      const base = { ...person(room), roomNo: room.number };
      bookings.push(reserved
        ? newBooking({ ...base, bookingType: 'Reservation', estCheckIn: addDays(now, between(0, 4)), estCheckOut: addDays(now, between(5, 8)) }, LISTS, now)
        : newBooking({
          ...base, bookingType: 'Walk-In', checkIn: addDays(now, -between(0, 3)), estCheckOut: addDays(now, between(1, 5)),
          bedding: { Mattress: next() < 0.3 ? 1 : 0, Pillow: 1, Blanket: next() < 0.8 ? 1 : 0 },
        }, LISTS, now));
    }
  }
  // Something for each alert
  const inHouse = bookings.filter(b => b.status === 'Checked In');
  for (const b of inHouse.slice(2, 6)) b.estCheckOut = now;
  for (const b of inHouse.slice(9, 11)) {
    b.checkIn = addDays(now, -4);
    b.estCheckOut = addDays(now, -1);
  }
  const reserved = bookings.filter(b => b.status === 'Reserved');
  if (reserved[0]) reserved[0].estCheckIn = addDays(now, -1);
  if (reserved[1]) reserved[1].estCheckIn = now;
  bookings.push({ ...newBooking({ ...person(), roomNo: 'M-104', bookingType: 'Reservation', estCheckIn: addDays(now, -3) }, LISTS, now), status: 'Cancelled' });

  // Important guests: a whole room of them, and one in another
  const staying = (roomNo: string) => bookings.filter(b => b.roomNo === roomNo && (b.status === 'Checked In' || b.status === 'Reserved'));
  for (const b of staying('M-204')) b.badge = 'VIP';
  for (const b of staying('G-202').slice(0, 1)) b.badge = 'Speaker';

  // VIP and NRI rooms cost money: most have paid, some with a discount, some not yet
  const prices = new Map(rooms.map(r => [r.number, r.price]));
  let nth = 0;
  const paying = bookings.map((b): BookingFields & Payment => {
    const price = prices.get(b.roomNo) ?? 0;
    const turn = price ? nth++ % 4 : -1;
    const paidVia = nth % 3 ? 'Cash' as const : 'UPI' as const;
    const settled = b.status === 'Checked Out' || turn === 0 || turn === 1;
    if (!price || !settled) return { ...b, ...unpaid(price) };
    const receipt = { date: b.checkIn || now, amount: turn === 1 ? price - 100 : price, via: paidVia, by: 'test data' };
    return { ...b, price, paid: true, amountPaid: receipt.amount, receipts: [receipt], paidAt: receipt.date, paidBy: receipt.by, paidVia };
  });

  const ticket = (roomNo: string, category: string, description: string, priority: Ticket['priority'], status: Ticket['status'], ago: number, assignedTo = '') => ({
    roomNo, category, description, priority, status, assignedTo,
    dateReported: addDays(now, -ago), reportedBy: 'Front desk', comments: '',
    startDate: status === 'Reported' ? '' : addDays(now, -ago + 1),
    endDate: status === 'Completed' ? addDays(now, -ago + 2) : '',
  });

  return {
    rooms,
    bookings: [{ ...paying[0], owes: { Pillow: 1, Blanket: 1 } }, ...paying.slice(1)],
    beddingKinds: KINDS,
    badges: BADGES,
    lots: [
      { date: addDays(now, -30), items: { Mattress: 40, Pillow: 60, Blanket: 50 }, note: '' },
      { date: addDays(now, -12), items: { Mattress: 20, Pillow: 20, Blanket: 30 }, note: 'From Surat' },
      { date: addDays(now, -3), items: { Pillow: 10 }, note: '' },
    ],
    tickets: [
      ticket('A-205', 'Plumbing', 'Water leaking from the bathroom pipe', 'High', 'In Process', 2, 'Maintenance team'),
      ticket('G-101', 'Electrical', 'Ceiling fan not working', 'Medium', 'Reported', 1),
      ticket('S-201', 'Furniture', 'Two chairs broken', 'Low', 'Reported', 4),
      ticket('M-102', 'Electrical', 'Sparks from the switch near the door', 'Critical', 'Reported', 0),
      ticket('A-101', 'Cleaning', 'Deep clean needed after checkout', 'Medium', 'Completed', 6, 'Housekeeping'),
    ],
    staff: [
      { name: 'Harish Vyas', role: 'Utara coordinator', department: 'Management', email: '', phone: '0000011111', shift: 'Morning', status: 'Active', joinDate: addDays(now, -400) },
      { name: 'Smita Raval', role: 'Front desk', department: 'Front Office', email: '', phone: '0000022222', shift: 'Morning', status: 'Active', joinDate: addDays(now, -200) },
      { name: 'Ketan Bhatt', role: 'Front desk', department: 'Front Office', email: '', phone: '0000033333', shift: 'Evening', status: 'Active', joinDate: addDays(now, -90) },
      { name: 'Lata Chauhan', role: 'Bedding store', department: 'Housekeeping', email: '', phone: '0000044444', shift: 'Morning', status: 'On Leave', joinDate: addDays(now, -120) },
      { name: 'Yash Gohil', role: 'Electrician', department: 'Engineering', email: '', phone: '0000055555', shift: 'Night', status: 'Active', joinDate: addDays(now, -30) },
    ],
  };
}
