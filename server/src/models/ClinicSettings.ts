import { Schema, model, type Types } from 'mongoose';
import { env } from '../config/env.js';

/** Colour themes of the site; the shades live in client/src/index.css. */
export const BRAND_COLORS = ['teal', 'blue', 'indigo', 'violet', 'rose', 'green'] as const;
export type BrandColor = (typeof BRAND_COLORS)[number];

/** Main shade of each theme (white text on it passes WCAG AA), for emails. */
export const BRAND_HEX: Record<BrandColor, string> = {
  teal: '#0f766e',
  blue: '#1d4ed8',
  indigo: '#4338ca',
  violet: '#6d28d9',
  rose: '#be123c',
  green: '#15803d',
};

export interface IClinicSettings {
  key: 'clinic';
  timezone: string;
  /** Length of a session, used for slots without their own duration. */
  sessionDurationMinutes: number;
  /** Patients per slot, unless a rule or exception says otherwise. */
  defaultCapacity: number;
  /** How far ahead patients can request appointments. */
  bookingWindowDays: number;
  /** Minimum time between a request and the appointment. */
  minBookingNoticeHours: number;
  /** Patients cannot cancel themselves later than this before the appointment. */
  minCancelNoticeHours: number;
  /** Open (future, not yet decided) requests a patient may have at once. */
  maxPendingRequestsPerPatient: number;
  /** Default price of a session in millimes (35 TND = 35000). */
  defaultSessionPrice: number;
  /** Shown on the site, bills and messages. */
  clinicName: string;
  /** Name used when the visitor reads Arabic; the main name otherwise. */
  clinicNameAr?: string;
  /** An image of the media library. */
  logo?: Types.ObjectId;
  brandColor: BrandColor;
  /** Visitors can open a patient account themselves and request appointments. */
  allowSignup: boolean;
  /** Set by the demo seed only: this database holds made-up data with public passwords. */
  isDemo?: boolean;
  /** When the demo seed finished. Missing on a demo whose seed was interrupted. */
  demoSeededAt?: Date;
  clinicAddress?: string;
  clinicPhone?: string;
  clinicEmail?: string;
  /** Matricule fiscal. */
  taxId?: string;
  updatedAt: Date;
}

const clinicSettingsSchema = new Schema<IClinicSettings>(
  {
    key: { type: String, enum: ['clinic'], default: 'clinic', unique: true },
    timezone: { type: String, default: () => env.CLINIC_TIMEZONE },
    sessionDurationMinutes: { type: Number, default: 60, min: 10, max: 240 },
    defaultCapacity: { type: Number, default: 3, min: 1, max: 20 },
    bookingWindowDays: { type: Number, default: 60, min: 1, max: 365 },
    minBookingNoticeHours: { type: Number, default: 2, min: 0, max: 168 },
    minCancelNoticeHours: { type: Number, default: 24, min: 0, max: 168 },
    maxPendingRequestsPerPatient: { type: Number, default: 3, min: 1, max: 20 },
    defaultSessionPrice: { type: Number, default: 0, min: 0, max: 10_000_000 },
    clinicName: { type: String, default: 'Cabinet de kinésithérapie', trim: true, maxlength: 150 },
    clinicNameAr: { type: String, trim: true, maxlength: 150 },
    logo: { type: Schema.Types.ObjectId, ref: 'Media' },
    brandColor: { type: String, enum: BRAND_COLORS, default: 'teal' },
    allowSignup: { type: Boolean, default: true },
    isDemo: { type: Boolean },
    demoSeededAt: { type: Date },
    clinicAddress: { type: String, trim: true, maxlength: 300 },
    clinicPhone: { type: String, trim: true, maxlength: 30 },
    clinicEmail: { type: String, trim: true, maxlength: 254 },
    taxId: { type: String, trim: true, maxlength: 50 },
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret._id;
        delete ret.__v;
        delete ret.key;
        delete ret.isDemo;
        delete ret.demoSeededAt;
        return ret;
      },
    },
  },
);

export const ClinicSettings = model<IClinicSettings>('ClinicSettings', clinicSettingsSchema);

/** The clinic's name for someone reading `lang`. */
export function clinicNameIn(lang: string, s: Pick<IClinicSettings, 'clinicName' | 'clinicNameAr'>): string {
  return (lang === 'ar' && s.clinicNameAr) || s.clinicName;
}

/** Returns the single settings document, creating it with defaults on first use. */
export async function getClinicSettings() {
  return ClinicSettings.findOneAndUpdate(
    { key: 'clinic' },
    { $setOnInsert: { key: 'clinic' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).orFail();
}
