import {
  BarChart3, BedDouble, CalendarCheck, CalendarRange, ClipboardList, Contact, History, LayoutGrid, Settings, Sun, UserCog, Users, Wrench,
} from 'lucide-react';
import { can, ROUTES, type Rule } from '../shared/access';
import type { User } from '../shared/types';

export interface NavItem { to: string; label: string; icon: typeof Sun; rule: Rule; group: string }

// Each page opens for whoever may call the route it reads from
export const NAV: NavItem[] = [
  { to: '/', label: 'Today', icon: Sun, rule: { any: ['occupancy'] }, group: 'Front desk' },
  { to: '/occupancy', label: 'Occupancy', icon: LayoutGrid, rule: { any: ['occupancy'] }, group: 'Front desk' },
  { to: '/bookings', label: 'Bookings', icon: CalendarCheck, rule: ROUTES['GET /api/bookings/active'], group: 'Front desk' },
  { to: '/services', label: 'Services', icon: Wrench, rule: ROUTES['GET /api/maintenance'], group: 'Front desk' },
  { to: '/history', label: 'History', icon: History, rule: ROUTES['GET /api/bookings'], group: 'Records' },
  { to: '/guests', label: 'Guests', icon: Users, rule: ROUTES['GET /api/guests'], group: 'Records' },
  { to: '/reports', label: 'Reports', icon: BarChart3, rule: ROUTES['GET /api/reports'], group: 'Records' },
  { to: '/room-details', label: 'Room details', icon: ClipboardList, rule: { any: ['details'] }, group: 'Records' },
  { to: '/rooms', label: 'Rooms', icon: BedDouble, rule: { any: ['rooms'] }, group: 'Set up' },
  { to: '/staff', label: 'Staff', icon: Contact, rule: ROUTES['GET /api/staff'], group: 'Set up' },
  { to: '/users', label: 'Users', icon: UserCog, rule: ROUTES['GET /api/users'], group: 'Set up' },
  { to: '/settings', label: 'Settings', icon: Settings, rule: {}, group: 'Set up' },
  { to: '/events', label: 'Events', icon: CalendarRange, rule: ROUTES['GET /api/events'], group: 'All events' },
];

export const pagesFor = (user: User) => NAV.filter(item => can(user, item.rule));
export const firstPage = (user: User) => pagesFor(user)[0].to;
