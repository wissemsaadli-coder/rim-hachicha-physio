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
  notificationSettings?: NotificationSettings;
  /** Opened the account on the website. */
  selfRegistered?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationSettings {
  sound: boolean;
  desktop: boolean;
  mutedTypes: NotificationType[];
  /** Messages by email, when the clinic has email switched on. */
  email?: boolean;
  /** Messages on WhatsApp, when the clinic has WhatsApp switched on. */
  whatsapp?: boolean;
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
  /** Millimes. */
  defaultSessionPrice: number;
  clinicName: string;
  clinicNameAr?: string;
  /** Id of an image in the media library. */
  logo?: string;
  brandColor: BrandColor;
  allowSignup: boolean;
  clinicAddress?: string;
  clinicPhone?: string;
  clinicEmail?: string;
  taxId?: string;
  /** Which outside channels the clinic currently sends on. */
  messaging?: { email: boolean; whatsapp: boolean };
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

export type PlanStatus = 'active' | 'paused' | 'completed' | 'cancelled';
export type PhaseStatus = 'upcoming' | 'in_progress' | 'done';

export interface PlanPhase {
  id: string;
  title: string;
  description?: string;
  status: PhaseStatus;
  plannedSessions?: number;
}

export interface TreatmentPlan {
  id: string;
  patient: string;
  title: string;
  condition?: string;
  injuryKey?: string;
  goals?: string;
  status: PlanStatus;
  startDate: string;
  endDate?: string;
  plannedSessions?: number;
  phases: PlanPhase[];
  nextStep?: string;
  /** Staff only. */
  privateNotes?: string;
  sessionsDone: number;
  updatedAt: string;
}

export interface TreatmentSession {
  id: string;
  patient: string;
  plan?: string;
  appointment?: string;
  date: string;
  durationMinutes: number;
  therapist?: { id?: string; _id?: string; firstName: string; lastName: string };
  summary?: string;
  homeExercises?: string;
  painBefore?: number;
  painAfter?: number;
  /** Staff only. */
  privateNotes?: string;
  invoice?: string;
}

export type InvoiceStatus = 'unpaid' | 'partially_paid' | 'paid' | 'cancelled';
export type PaymentMethod = 'cash' | 'card' | 'cheque' | 'transfer' | 'other';

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  /** Millimes. */
  unitPrice: number;
  session?: string;
}

export interface Payment {
  id: string;
  amount: number;
  date: string;
  method: PaymentMethod;
  reference?: string;
  recordedBy?: string | { firstName: string; lastName: string };
}

export interface Invoice {
  id: string;
  number: string;
  patient: string | PatientRef;
  issueDate: string;
  dueDate?: string;
  currency: 'TND';
  items: InvoiceItem[];
  payments: Payment[];
  total: number;
  paid: number;
  balance: number;
  status: InvoiceStatus;
  notes?: string;
  cancelledAt?: string;
  cancelReason?: string;
  createdAt: string;
}

export interface Issuer {
  name: string;
  nameAr?: string;
  address?: string;
  phone?: string;
  email?: string;
  taxId?: string;
}

export interface LocalizedText {
  fr?: string;
  ar?: string;
  en?: string;
}

export interface MediaItem {
  id: string;
  url: string;
  kind: 'image' | 'video';
  mimeType: string;
  size?: number;
  filename?: string;
  alt?: LocalizedText;
  createdAt?: string;
}

export type PageKind = 'condition' | 'service';

export interface PageText {
  title: string;
  summary?: string;
  body?: string;
}

export interface PageVideo {
  id: string;
  provider: 'upload' | 'youtube' | 'vimeo';
  externalId?: string;
  media?: MediaItem;
  title?: LocalizedText;
}

export interface ContentPage {
  id: string;
  kind: PageKind;
  slug: string;
  text: { fr: PageText; ar?: PageText; en?: PageText };
  icon?: string;
  coverImage?: MediaItem;
  gallery?: { id: string; media: MediaItem; caption?: LocalizedText }[];
  videos?: PageVideo[];
  published?: boolean;
  order: number;
  updatedAt: string;
}

export type BrandColor = 'teal' | 'blue' | 'indigo' | 'violet' | 'rose' | 'green';

export interface ClinicInfo {
  name: string;
  nameAr?: string;
  logoUrl?: string;
  brandColor: BrandColor;
  /** Visitors can open a patient account. */
  allowSignup: boolean;
  /** A demo installation, with shared accounts. */
  demo: boolean;
  address?: string;
  phone?: string;
  email?: string;
}
