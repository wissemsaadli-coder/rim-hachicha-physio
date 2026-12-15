import { Schema, model } from 'mongoose';
import { env } from '../config/env.js';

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
  /** Shown on bills. */
  clinicName: string;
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
    clinicName: { type: String, default: 'Cabinet de kinésithérapie Rim Hachicha', trim: true, maxlength: 150 },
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
        return ret;
      },
    },
  },
);

export const ClinicSettings = model<IClinicSettings>('ClinicSettings', clinicSettingsSchema);

/** Returns the single settings document, creating it with defaults on first use. */
export async function getClinicSettings() {
  return ClinicSettings.findOneAndUpdate(
    { key: 'clinic' },
    { $setOnInsert: { key: 'clinic' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).orFail();
}
