import { Schema, model, type Types } from 'mongoose';

export const NOTIFICATION_TYPES = [
  'appointment.requested',
  'appointment.approved',
  'appointment.declined',
  'appointment.cancelled_by_patient',
  'appointment.cancelled_by_clinic',
  'appointment.booked',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface INotification {
  _id: Types.ObjectId;
  recipient: Types.ObjectId;
  type: NotificationType;
  appointment?: Types.ObjectId;
  /** Values the client needs to render the message (already safe to show to the recipient). */
  data: Record<string, unknown>;
  readAt?: Date;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    appointment: { type: Schema.Types.ObjectId, ref: 'Appointment' },
    data: { type: Schema.Types.Mixed, default: {} },
    readAt: { type: Date },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.recipient;
        return ret;
      },
    },
  },
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, readAt: 1 });
// Old notifications are removed after 180 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });

export const Notification = model<INotification>('Notification', notificationSchema);
