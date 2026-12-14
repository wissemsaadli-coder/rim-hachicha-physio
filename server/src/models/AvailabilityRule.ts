import { Schema, model, type Types } from 'mongoose';

/**
 * A weekly recurring opening, in clinic local time.
 * Examples:
 *  - Mon, Wed and Sun at 14:00            -> weekdays [1,3,7], startTime "14:00"
 *  - Every weekday from 09:00 to 12:00    -> weekdays [1..5], startTime "09:00", endTime "12:00"
 *    (one slot per session duration: 09:00, 10:00, 11:00)
 */
export interface IAvailabilityRule {
  _id: Types.ObjectId;
  /** ISO weekdays: 1 = Monday ... 7 = Sunday. */
  weekdays: number[];
  startTime: string;
  endTime?: string;
  durationMinutes?: number;
  capacity?: number;
  validFrom?: string;
  validUntil?: string;
  label?: string;
  isActive: boolean;
  createdBy?: Types.ObjectId;
}

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const availabilityRuleSchema = new Schema<IAvailabilityRule>(
  {
    weekdays: {
      type: [{ type: Number, min: 1, max: 7 }],
      validate: { validator: (v: number[]) => v.length > 0, message: 'WEEKDAYS_REQUIRED' },
    },
    startTime: { type: String, required: true, match: TIME_RE },
    endTime: { type: String, match: TIME_RE },
    durationMinutes: { type: Number, min: 10, max: 240 },
    capacity: { type: Number, min: 1, max: 20 },
    validFrom: { type: String, match: DATE_RE },
    validUntil: { type: String, match: DATE_RE },
    label: { type: String, trim: true, maxlength: 100 },
    isActive: { type: Boolean, default: true },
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

export const AvailabilityRule = model<IAvailabilityRule>('AvailabilityRule', availabilityRuleSchema);
