export type Role = 'Owner' | 'Editor' | 'Viewer';
export type Permission = 'occupancy' | 'bookings' | 'services' | 'rooms' | 'history' | 'reports' | 'details';
export type Permissions = Record<Permission, boolean>;

export type BookingStatus = 'Checked In' | 'Reserved' | 'Checked Out' | 'Cancelled';
export type BookingType = 'Walk-In' | 'Reservation';
export type Gender = 'Male' | 'Female' | 'Other';
export type AgeCategory = 'Adult' | 'Child';
export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TicketStatus = 'Reported' | 'In Process' | 'Completed';
export type OccupancyStatus = 'Vacant' | 'Partial' | 'Full' | 'Overbooked';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  permissions: Permissions;
  forceChangePw: boolean;
  createdAt: string;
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
}

export interface RoomWithCounts extends Room {
  checkedIn: number;
  reserved: number;
  /** an open High or Critical ticket exists for this room */
  needsRepair: boolean;
}

export interface Booking {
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
  pillow: number;
  blanket: number;
  mattress: number;
  notes: string;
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
}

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

export interface GuestSummary {
  name: string;
  contact: string;
  city: string;
  gender: Gender;
  stays: number;
  lastStatus: BookingStatus;
  lastRoom: string;
  lastDate: string;
}

export interface Page<T> {
  data: T[];
  total: number;
  page: number;
  pages: number;
}

export interface Settings {
  roomTypes: string[];
  maintCategories: string[];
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

export interface Report {
  from: string;
  to: string;
  cities: { city: string; checkIns: GenderCount; checkOuts: GenderCount }[];
  pending: ({ city: string } & GenderCount)[];
  daily: { date: string; checkIns: number; checkOuts: number }[];
  totals: { checkIns: number; checkOuts: number; pending: number };
}
