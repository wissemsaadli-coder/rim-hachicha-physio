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

export interface ClinicSettings {
  timezone: string;
  sessionDurationMinutes: number;
  defaultCapacity: number;
  bookingWindowDays: number;
  minBookingNoticeHours: number;
  minCancelNoticeHours: number;
  maxPendingRequestsPerPatient: number;
}

export interface AvailabilityRule {
  id: string;
  weekdays: number[];
  startTime: string;
  endTime?: string;
  durationMinutes?: number;
  capacity?: number;
  validFrom?: string;
  validUntil?: string;
  label?: string;
  isActive: boolean;
}

export type ExceptionKind = 'closed' | 'capacity' | 'extra';

export interface ScheduleException {
  id: string;
  kind: ExceptionKind;
  dateFrom: string;
  dateTo: string;
  startTime?: string;
  capacity?: number;
  durationMinutes?: number;
  reason?: string;
}

export interface Slot {
  start: string;
  end: string;
  date: string;
  time: string;
  capacity: number;
  booked: number;
  available: number;
  mine?: { id: string; status: AppointmentStatus };
}

export type AppointmentStatus = 'requested' | 'confirmed' | 'declined' | 'cancelled' | 'completed' | 'no_show';

export interface PatientRef {
  id?: string;
  _id?: string;
  firstName: string;
  lastName: string;
  phone?: string;
  email?: string;
}

export interface Appointment {
  id: string;
  patient: string | PatientRef;
  start: string;
  end: string;
  status: AppointmentStatus;
  source: 'patient_request' | 'staff';
  outsideSchedule?: boolean;
  patientNote?: string;
  staffNote?: string;
  decisionReason?: string;
  cancelledByPatient?: boolean;
  createdAt: string;
}

export type NotificationType =
  | 'appointment.requested'
  | 'appointment.approved'
  | 'appointment.declined'
  | 'appointment.cancelled_by_patient'
  | 'appointment.cancelled_by_clinic'
  | 'appointment.booked';

export interface AppNotification {
  id: string;
  type: NotificationType;
  appointment?: string;
  data: { patientName?: string; start?: string; reason?: string };
  readAt?: string;
  createdAt: string;
}
