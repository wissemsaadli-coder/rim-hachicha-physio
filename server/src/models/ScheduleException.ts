import { Schema, model, type Types } from 'mongoose';
import { DATE_RE, TIME_RE } from './AvailabilityRule.js';

/**
 * One-off changes to the weekly schedule, in clinic local time.
 *  - closed:   no slots from dateFrom to dateTo (or only the slot at startTime on those days)
 *  - capacity: a different number of patients for the slot at date + startTime
 *  - extra:    an additional slot at date + startTime
 */
export const EXCEPTION_KINDS = ['closed', 'capacity', 'extra'] as const;
export type ExceptionKind = (typeof EXCEPTION_KINDS)[number];

export interface IScheduleException {
  _id: Types.ObjectId;
  kind: ExceptionKind;
  dateFrom: string;
  dateTo: string;
  startTime?: string;
  capacity?: number;
  durationMinutes?: number;
  reason?: string;
  createdBy?: Types.ObjectId;
}

const scheduleExceptionSchema = new Schema<IScheduleException>(
  {
    kind: { type: String, enum: EXCEPTION_KINDS, required: true },
    dateFrom: { type: String, required: true, match: DATE_RE },
    dateTo: { type: String, required: true, match: DATE_RE },
    startTime: { type: String, match: TIME_RE },
    capacity: { type: Number, min: 1, max: 20 },
    durationMinutes: { type: Number, min: 10, max: 240 },
    reason: { type: String, trim: true, maxlength: 200 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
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

scheduleExceptionSchema.index({ dateFrom: 1, dateTo: 1 });

export const ScheduleException = model<IScheduleException>('ScheduleException', scheduleExceptionSchema);
