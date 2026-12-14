import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export const PLAN_STATUSES = ['active', 'paused', 'completed', 'cancelled'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export const PHASE_STATUSES = ['upcoming', 'in_progress', 'done'] as const;
export type PhaseStatus = (typeof PHASE_STATUSES)[number];

export interface IPhase {
  _id: Types.ObjectId;
  title: string;
  description?: string;
  status: PhaseStatus;
  /** Sessions planned for this phase, for the progress display. */
  plannedSessions?: number;
}

/**
 * A course of treatment ("episode of care"), e.g. ACL reconstruction rehab.
 * Everything except `privateNotes` is shown to the patient.
 */
export interface ITreatmentPlan {
  _id: Types.ObjectId;
  patient: Types.ObjectId;
  title: string;
  condition?: string;
  /** Free key to link to a public injury page later (e.g. "acl"). */
  injuryKey?: string;
  goals?: string;
  status: PlanStatus;
  startDate: Date;
  endDate?: Date;
  plannedSessions?: number;
  phases: IPhase[];
  /** What the patient should know or do next, shown prominently in their space. */
  nextStep?: string;
  privateNotes?: string;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type TreatmentPlanDocument = HydratedDocument<ITreatmentPlan>;

const phaseSchema = new Schema<IPhase>(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000 },
    status: { type: String, enum: PHASE_STATUSES, default: 'upcoming' },
    plannedSessions: { type: Number, min: 0, max: 200 },
  },
  {
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        return ret;
      },
    },
  },
);

const treatmentPlanSchema = new Schema<ITreatmentPlan>(
  {
    patient: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    condition: { type: String, trim: true, maxlength: 500 },
    injuryKey: { type: String, trim: true, maxlength: 60 },
    goals: { type: String, trim: true, maxlength: 2000 },
    status: { type: String, enum: PLAN_STATUSES, default: 'active' },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    plannedSessions: { type: Number, min: 0, max: 500 },
    phases: { type: [phaseSchema], default: [] },
    nextStep: { type: String, trim: true, maxlength: 1000 },
    privateNotes: { type: String, trim: true, maxlength: 5000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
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

treatmentPlanSchema.index({ patient: 1, startDate: -1 });

export const TreatmentPlan = model<ITreatmentPlan>('TreatmentPlan', treatmentPlanSchema);
