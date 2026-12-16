import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

/**
 * A treatment session that took place. `summary` and `homeExercises` are
 * shared with the patient; `privateNotes` stays with the clinic.
 */
export interface ITreatmentSession {
  _id: Types.ObjectId;
  patient: Types.ObjectId;
  plan?: Types.ObjectId;
  appointment?: Types.ObjectId;
  date: Date;
  durationMinutes: number;
  therapist?: Types.ObjectId;
  summary?: string;
  homeExercises?: string;
  painBefore?: number;
  painAfter?: number;
  privateNotes?: string;
  /** Set once the session appears on a bill. */
  invoice?: Types.ObjectId;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type TreatmentSessionDocument = HydratedDocument<ITreatmentSession>;

const treatmentSessionSchema = new Schema<ITreatmentSession>(
  {
    patient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    plan: { type: Schema.Types.ObjectId, ref: 'TreatmentPlan' },
    appointment: { type: Schema.Types.ObjectId, ref: 'Appointment' },
    date: { type: Date, required: true },
    durationMinutes: { type: Number, required: true, min: 5, max: 480 },
    therapist: { type: Schema.Types.ObjectId, ref: 'User' },
    summary: { type: String, trim: true, maxlength: 3000 },
    homeExercises: { type: String, trim: true, maxlength: 3000 },
    painBefore: { type: Number, min: 0, max: 10 },
    painAfter: { type: Number, min: 0, max: 10 },
    privateNotes: { type: String, trim: true, maxlength: 5000 },
    invoice: { type: Schema.Types.ObjectId, ref: 'Invoice' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

treatmentSessionSchema.index({ patient: 1, date: -1 });
// Dashboard counts sessions per month across all patients.
treatmentSessionSchema.index({ date: -1 });
treatmentSessionSchema.index({ plan: 1, date: 1 });
// One session record per appointment.
treatmentSessionSchema.index({ appointment: 1 }, { unique: true, partialFilterExpression: { appointment: { $type: 'objectId' } } });

export const TreatmentSession = model<ITreatmentSession>('TreatmentSession', treatmentSessionSchema);
