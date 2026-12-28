export type Role = 'Owner' | 'Editor' | 'Viewer';
export type Permission = 'occupancy' | 'bookings' | 'requests' | 'services' | 'rooms' | 'history' | 'reports' | 'details' | 'staff' | 'events';
export type Permissions = Record<Permission, boolean>;

export type BookingStatus = 'Checked In' | 'Reserved' | 'Checked Out' | 'Cancelled';
export type BookingType = 'Walk-In' | 'Reservation';
export type Gender = 'Male' | 'Female' | 'Other';
export type AgeCategory = 'Adult' | 'Child';
export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TicketStatus = 'Reported' | 'In Process' | 'Completed';
export type OccupancyStatus = 'Vacant' | 'Partial' | 'Full' | 'Overbooked';

/** The person signed in, with their role and rights in the event that is open. */
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  permissions: Permissions;
  forceChangePw: boolean;
  createdAt: string;
}

/** One Mahotsav, shibir or other gathering. Rooms, people and bookings belong to one event. */
export interface EventInfo {
  id: string;
  name: string;
  place: string;
  startDate: string;
  endDate: string;
  notes: string;
}

/** An event with what the person signed in may do there. */
export interface MyEvent extends EventInfo {
  role: Role;
  permissions: Permissions;
}

/** An event as the Events page lists it. */
export interface EventDetails extends EventInfo {
  rooms: number;
  bookings: number;
  staying: number;
  people: number;
  /** money, for Owners only */
  collected: number;
  due: number;
}

/** All that belongs to one event, to keep in a file. */
export interface Backup {
  event: EventInfo;
  rooms: Room[];
  /** all of them, also those who left or cancelled */
  bookings: Booking[];
  tickets: Ticket[];
  lots: BeddingLot[];
  staff: StaffMember[];
  requests: GuestRequest[];
  /** Owners aren't here: they have every event */
  users: { name: string; email: string; role: Role; permissions: Permissions }[];
  settings: Settings;
  /** who the emails on the records belong to */
  names: Record<string, string>;
}

/** What the site learns at sign-in. */
export interface Me { user: User; events: MyEvent[] }

/** Someone who can sign in. Owners have every event; others have a role in each of theirs. */
export interface Account {
  id: string;
  email: string;
  name: string;
  owner: boolean;
  forceChangePw: boolean;
  events: { id: string; name: string; role: Role; permissions: Permissions }[];
}

export interface Room {
  id: string;
  number: string;
  dormName: string;
  type: string;
  floor: number;
  capacity: number;
  /** false = closed, so it can't take new guests */
  active: boolean;
  description: string;
  /** what each guest pays for their stay, in rupees; 0 = no charge */
  price: number;
  /** only men or only women sleep here; empty = anyone. Children may stay with either. */
  forGender: '' | 'Male' | 'Female';
}

export interface RoomWithCounts extends Room {
  checkedIn: number;
  reserved: number;
  /** an open High or Critical ticket exists for this room */
  needsRepair: boolean;
  /** the badges of the guests who have a bed here now */
  badges: string[];
  /** who has a bed on which days, where the event counts beds by date */
  stays?: Stays[];
}

/** The days someone has a bed: from the first up to the day before `to`. Without `to`, until they check out. */
export interface Nights { from: string; to: string }
/** Several guests with the same days */
export interface Stays extends Nights { status: BookingStatus; badge: string; n: number }

/** What one guest owes for their stay, and what was received. In whole rupees. */
export interface Payment {
  /** the room's price when they booked; 0 = no charge */
  price: number;
  /** settled: nothing more to pay. Someone who paid a part isn't. */
  paid: boolean;
  /** all they paid so far. Less than the price is a discount once settled, and still owed before. */
  amountPaid: number;
  /** each time money came in, so that every day and every way of paying adds up */
  receipts: Receipt[];
  /** the last of them */
  paidAt: string;
  paidBy: string;
  /** empty where nobody noted it */
  paidVia: PaidVia | '';
}
export type PaidVia = 'Cash' | 'UPI';
export interface Receipt { date: string; amount: number; via: PaidVia | ''; by: string }

/** How many of each kind, by the name it has in Settings. A kind with none is left out. */
export type Bedding = Record<string, number>;

export interface Booking extends Payment {
  id: string;
  bookingId: number;
  roomNo: string;
  guestName: string;
  gender: Gender;
  ageCategory: AgeCategory;
  contact: string;
  city: string;
  checkIn: string;
  checkOut: string;
  estCheckIn: string;
  estCheckOut: string;
  daysStay: number;
  status: BookingStatus;
  bookingType: BookingType;
  /** marks an important guest, by a name from Settings; empty for everyone else */
  badge: string;
  /** what they were given */
  bedding: Bedding;
  notes: string;
  /** the same for everyone who booked together; empty for one person */
  familyId: string;
  /** bedding they left without giving back */
  owes: Bedding;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoomWithGuests extends RoomWithCounts {
  guests: Booking[];
}

export interface Dashboard {
  today: string;
  rooms: RoomWithGuests[];
  /** the event counts beds by date */
  byDate: boolean;
  /** the day of the last backup, and whether it's time for a new one */
  backup: { last: string; due: boolean };
  /** money received today */
  collected: number;
  collectedUpi: number;
}

/** Bedding that came in on one day. All of them together are the event's stock. */
export interface BeddingLot { id: string; date: string; items: Bedding; note: string; createdBy: string }

/** Where the event's bedding is. */
export interface BeddingState {
  /** the first one first */
  lots: BeddingLot[];
  /** how many the event has; empty until someone fills it in */
  stock: Bedding;
  /** with guests who are staying */
  out: Bedding;
  /** not given back by guests who left */
  missing: Bedding;
  guests: Booking[];
}

export interface Person { guestName: string; gender: Gender; ageCategory: AgeCategory }
/** Someone on a request, with their own days and phone. The phone may be empty. */
export interface Asking extends Person { contact: string; arrive: string; leave: string; /** to the first person, who has none */ relation: string }

/** What someone asked for on the public page. The first person is the one who wrote. */
export interface GuestRequest {
  id: string;
  createdAt: string;
  people: Asking[];
  contact: string;
  city: string;
  /** the first day someone comes and the last day someone leaves */
  arrive: string;
  leave: string;
  roomType: string;
  notes: string;
  /** to the Owner's own questions, in the words they had then */
  answers: Answer[];
  status: 'New' | 'Approved' | 'Refused';
  handledBy: string;
  /** where they got a bed, one or more rooms */
  roomNo: string;
}
export interface Requests { open: boolean; token: string; requests: GuestRequest[] }
/** What the public page shows. */
export interface RequestPage { name: string; place: string; startDate: string; endDate: string; form: RequestForm }
export interface Answer { question: string; answer: string }
/** A question of the Owner's own. With `choices` guests pick one of them; without, they write. */
export interface Question { id: string; text: string; must: boolean; choices: string[] }
/** Whether the form asks for something, and whether it may be left empty */
export type Ask = 'off' | 'optional' | 'must';
/** What an Owner chose for the public form. Names, genders, a phone and the arrival day are always asked: a booking needs them. */
export interface RequestForm {
  /** shown above the questions; empty for none */
  note: string;
  city: Ask;
  leave: Ask;
  notes: Ask;
  /** adult or child; without it everyone counts as an adult */
  ages: boolean;
  /** whether someone can ask for others too */
  family: boolean;
  questions: Question[];
}

export interface ImportResult { saved: number; updated: number; skipped: number; errors: { row: number; message: string }[] }

export interface Ticket {
  id: string;
  dateReported: string;
  roomNo: string;
  category: string;
  description: string;
  priority: TicketPriority;
  reportedBy: string;
  assignedTo: string;
  status: TicketStatus;
  startDate: string;
  endDate: string;
  comments: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  department: string;
  email: string;
  phone: string;
  shift: 'Morning' | 'Evening' | 'Night';
  status: 'Active' | 'On Leave' | 'Off Duty';
  joinDate: string;
}

export interface GuestChoices { cities: string[]; rooms: string[] }

export interface Page<T> {
  data: T[];
  total: number;
  page: number;
  pages: number;
}

export interface Settings {
  roomTypes: string[];
  maintCategories: string[];
  /** the kinds of bedding that guests can get; none hides bedding in this event */
  beddingKinds: string[];
  /** marks for important guests; none hides badges in this event */
  badges: string[];
  /** where guests pay by UPI; an empty id shows no QR code */
  upi: { id: string; name: string };
  /** the public page where guests ask for a room */
  form: RequestForm;
  /** counts a bed only on the days someone has it; off: every guest and reservation takes one right away */
  bedsByDate: boolean;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  userEmail: string;
  action: string;
  entity: string;
  entityId: string;
  label: string;
}

export interface GenderCount { male: number; female: number; other: number; total: number }

export interface Money { payments: number; collected: number; cash: number; upi: number; discount: number; unpaid: number; due: number }

/** Money still to come, by where the guests are: staying ones pay at check-out */
export interface Coming { status: 'Checked In' | 'Reserved' | 'Checked Out'; guests: number; /** how many of them paid a part */ part: number; price: number; paid: number; due: number }

export interface Report {
  from: string;
  to: string;
  cities: { city: string; checkIns: GenderCount; checkOuts: GenderCount }[];
  pending: ({ city: string } & GenderCount)[];
  daily: { date: string; checkIns: number; checkOuts: number; collected: number; cash: number; upi: number }[];
  /** payments: received in these dates, and still to come from any date */
  money: Money & { buildings: ({ name: string } & Money)[]; coming: Coming[] };
  totals: { checkIns: number; checkOuts: number; pending: number };
}
