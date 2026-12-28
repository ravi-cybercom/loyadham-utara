import type { Permission, Permissions, Role, User } from './types.js';

export const PERMISSIONS: { key: Permission; label: string }[] = [
  { key: 'occupancy', label: 'Occupancy' },
  { key: 'bookings', label: 'Bookings' },
  { key: 'requests', label: 'Requests' },
  { key: 'services', label: 'Services' },
  { key: 'rooms', label: 'Rooms' },
  { key: 'history', label: 'Guests' },
  { key: 'reports', label: 'Reports' },
  { key: 'details', label: 'Room details' },
  { key: 'staff', label: 'Staff' },
  { key: 'events', label: 'Events' },
];

export const ROLES: Role[] = ['Owner', 'Editor', 'Viewer'];

export function permissionSet(on: Permission[] | 'all'): Permissions {
  return Object.fromEntries(
    PERMISSIONS.map(({ key }) => [key, on === 'all' || on.includes(key)]),
  ) as Permissions;
}

export interface Rule {
  /** the user needs one of these roles */
  roles?: Role[];
  /** the user needs at least one of these permissions (Owners have them all) */
  any?: Permission[];
  /** works without an open event */
  global?: true;
  /** still works once the event's last day has passed; reading always does */
  past?: true;
}

const EDITORS: Role[] = ['Owner', 'Editor'];
const OWNER: Role[] = ['Owner'];

/**
 * Who may call what. The real server and the browser-only test version both
 * read this table, and a route that isn't listed here can't be registered.
 */
export const ROUTES = {
  'GET /api/auth/me': { global: true },
  'POST /api/auth/change-password': { global: true },

  // Owners get them all; others only their own, and only with the Events page
  'GET /api/events': { global: true },
  'POST /api/events': { roles: OWNER, global: true },
  'PUT /api/events/:id': { roles: OWNER, global: true },
  'DELETE /api/events/:id': { roles: OWNER, global: true },

  'POST /api/events/:id/copy': { roles: OWNER, global: true },
  // Everything in it, for one Excel file
  'GET /api/events/:id/backup': { roles: OWNER, global: true },

  // A mark that differs once anything in the event has changed
  'GET /api/changes': {},

  // Who the email addresses on bookings and payments belong to
  'GET /api/names': {},

  'GET /api/dashboard': { any: ['occupancy', 'details'] },

  'GET /api/rooms': {},
  'POST /api/rooms': { any: ['rooms'], roles: EDITORS },
  'POST /api/rooms/import': { any: ['rooms'], roles: EDITORS },
  'PUT /api/rooms/:id': { any: ['rooms'], roles: EDITORS },
  'DELETE /api/rooms/:id': { any: ['rooms'], roles: EDITORS },

  'GET /api/bookings/active': { any: ['bookings'] },
  'GET /api/bookings': { any: ['history'] },
  'GET /api/bookings/choices': { any: ['bookings', 'history'] },
  // Everyone in the booking of a guest's pass
  'GET /api/bookings/:id/pass': { any: ['bookings'] },
  'POST /api/bookings': { any: ['bookings'] },
  'POST /api/bookings/import': { any: ['bookings'] },
  // One change for many guests at once
  'POST /api/bookings/mass': { roles: OWNER },
  'POST /api/bookings/:id/check-in': { any: ['bookings'] },
  'POST /api/bookings/:id/check-out': { any: ['bookings'] },
  'POST /api/bookings/:id/cancel': { any: ['bookings'] },
  'POST /api/bookings/:id/payment': { any: ['bookings'] },
  'POST /api/bookings/:id/bedding-back': { any: ['bookings', 'services'] },
  'GET /api/bedding': { any: ['bookings', 'services'] },
  'POST /api/bedding': { any: ['bookings', 'services'], roles: EDITORS },
  'PUT /api/bedding/:id': { any: ['bookings', 'services'], roles: EDITORS },
  'DELETE /api/bedding/:id': { any: ['bookings', 'services'], roles: EDITORS },
  'PUT /api/bookings/:id': { any: ['history'], roles: EDITORS },
  'DELETE /api/bookings/:id': { any: ['history'], roles: EDITORS },

  // What guests ask for on the public page
  'GET /api/requests': { any: ['requests'] },
  'PUT /api/requests/link': { roles: OWNER },
  'POST /api/requests/:id/approve': { any: ['requests'] },
  'POST /api/requests/:id/refuse': { any: ['requests'] },

  'GET /api/reports': { any: ['reports'] },

  'GET /api/maintenance': { any: ['services'] },
  'POST /api/maintenance': { any: ['services'] },
  'PUT /api/maintenance/:id': { any: ['services'] },
  'DELETE /api/maintenance/:id': { any: ['services'], roles: EDITORS },

  'GET /api/settings': {},
  'GET /api/settings/uses': { roles: EDITORS },
  'PUT /api/settings': { roles: EDITORS },

  'GET /api/staff': { any: ['staff'] },
  'POST /api/staff': { any: ['staff'], roles: EDITORS },
  'PUT /api/staff/:id': { any: ['staff'], roles: EDITORS },
  'DELETE /api/staff/:id': { any: ['staff'], roles: EDITORS },

  // Everyone who can sign in. The next three change their place in the open event.
  'GET /api/users': { roles: OWNER, global: true },
  'POST /api/users': { roles: OWNER, past: true },
  'PUT /api/users/:id': { roles: OWNER, past: true },
  'DELETE /api/users/:id': { roles: OWNER, past: true },
  'DELETE /api/accounts/:id': { roles: OWNER, global: true },

  'GET /api/audit-logs': { roles: OWNER },
  'POST /api/errorlogs': { global: true },
  'GET /api/errorlogs': { roles: OWNER, global: true },
} satisfies Record<string, Rule>;

export type RouteKey = keyof typeof ROUTES;

export function can(user: Pick<User, 'role' | 'permissions'> | null, rule: Rule): boolean {
  if (!user) return false;
  if (rule.roles && !rule.roles.includes(user.role)) return false;
  if (rule.any && user.role !== 'Owner' && !rule.any.some(p => user.permissions?.[p])) return false;
  return true;
}
