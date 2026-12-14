/**
 * Roles:
 * - admin:  the practice owner. Has every permission, manages staff.
 * - staff:  team members. Get a configurable subset of permissions.
 * - client: patients. Only ever see their own data, enforced per route.
 */
export const ROLES = ['admin', 'staff', 'client'] as const;
export type Role = (typeof ROLES)[number];

/** Permissions that the admin can grant to staff members. */
export const PERMISSIONS = [
  'patients.read', // view client accounts and files
  'patients.write', // create and edit client accounts, reset their passwords
  'schedule.read',
  'schedule.write', // weekly availability, closures
  'appointments.read', // full calendar with names and details
  'appointments.write', // approve/decline requests, book, cancel
  'sessions.read', // treatment sessions and notes
  'sessions.write',
  'billing.read',
  'billing.write',
  'content.write', // public website: services, injury pages, media
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Granted to a new staff member unless the admin chooses otherwise. */
export const DEFAULT_STAFF_PERMISSIONS: Permission[] = [
  'patients.read',
  'patients.write',
  'schedule.read',
  'schedule.write',
  'appointments.read',
  'appointments.write',
  'sessions.read',
  'sessions.write',
  'billing.read',
];

export interface PermissionHolder {
  role: Role;
  permissions?: readonly string[];
}

export function hasPermission(user: PermissionHolder, permission: Permission): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'staff') return (user.permissions ?? []).includes(permission);
  return false;
}

export function effectivePermissions(user: PermissionHolder): Permission[] {
  if (user.role === 'admin') return [...PERMISSIONS];
  if (user.role === 'staff') return PERMISSIONS.filter((p) => user.permissions?.includes(p));
  return [];
}
