import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export const APPOINTMENT_STATUSES = ['requested', 'confirmed', 'declined', 'cancelled', 'completed', 'no_show'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Statuses that hold a seat in the slot. */
export const SEAT_HOLDING_STATUSES: AppointmentStatus[] = ['requested', 'confirmed'];

export interface IAppointment {
  _id: Types.ObjectId;
  patient: Types.ObjectId;
  start: Date;
  end: Date;
  status: AppointmentStatus;
  /** Derived: true while the appointment holds a seat. */
  holdsSeat: boolean;
  source: 'patient_request' | 'staff';
  /** Booked by staff at a time that is not part of the schedule. */
  outsideSchedule: boolean;
  patientNote?: string;
  /** Internal note, never shown to the patient. */
  staffNote?: string;
  decisionReason?: string;
  decidedBy?: Types.ObjectId;
  decidedAt?: Date;
  cancelledBy?: Types.ObjectId;
  cancelledAt?: Date;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type AppointmentDocument = HydratedDocument<IAppointment>;

const appointmentSchema = new Schema<IAppointment>(
  {
    patient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    status: { type: String, enum: APPOINTMENT_STATUSES, required: true },
    holdsSeat: { type: Boolean, required: true, default: true },
    source: { type: String, enum: ['patient_request', 'staff'], required: true },
    outsideSchedule: { type: Boolean, default: false },
    patientNote: { type: String, trim: true, maxlength: 500 },
    staffNote: { type: String, trim: true, maxlength: 1000 },
    decisionReason: { type: String, trim: true, maxlength: 300 },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.holdsSeat;
        return ret;
      },
    },
  },
);

appointmentSchema.pre('validate', function (next) {
  this.holdsSeat = SEAT_HOLDING_STATUSES.includes(this.status);
  if (this.end <= this.start) this.invalidate('end', 'END_BEFORE_START');
  next();
});

appointmentSchema.index({ start: 1, holdsSeat: 1 });
appointmentSchema.index({ patient: 1, start: -1 });
appointmentSchema.index({ status: 1, start: 1 });
// A patient cannot hold two seats in the same slot.
appointmentSchema.index({ patient: 1, start: 1 }, { unique: true, partialFilterExpression: { holdsSeat: true } });

export const Appointment = model<IAppointment>('Appointment', appointmentSchema);
