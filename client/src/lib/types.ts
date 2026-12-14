export type Role = 'admin' | 'staff' | 'client';
export type Language = 'fr' | 'ar' | 'en';

export const PERMISSIONS = [
  'patients.read',
  'patients.write',
  'schedule.read',
  'schedule.write',
  'appointments.read',
  'appointments.write',
  'sessions.read',
  'sessions.write',
  'billing.read',
  'billing.write',
  'content.write',
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export interface User {
  id: string;
  role: Role;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  preferredLanguage: Language;
  permissions: Permission[];
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: string;
  dateOfBirth?: string;
  gender?: 'female' | 'male';
  createdAt: string;
  updatedAt: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}
