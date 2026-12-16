import type { Types } from 'mongoose';
import { logger } from '../../config/logger.js';
import { Notification, type NotificationType } from '../../models/Notification.js';
import { User } from '../../models/User.js';
import { realtime } from '../../realtime/realtime.js';
import { enqueueEvent } from '../messaging/messaging.service.js';

/** Active admins and staff who manage appointments. */
export async function appointmentManagers(): Promise<Types.ObjectId[]> {
  const users = await User.find({
    isActive: true,
    $or: [{ role: 'admin' }, { role: 'staff', permissions: 'appointments.write' }],
  })
    .select('_id')
    
    .lean();
  return users.map((u) => u._id);
}

/** Creates notifications. Never throws: a failed notification must not undo the action. */
export async function notify(
  recipients: Types.ObjectId[],
  type: NotificationType,
  appointmentId: Types.ObjectId | undefined,
  data: Record<string, unknown>,
): Promise<void> {
  if (recipients.length === 0) return;
  try {
    // People who turned this kind of notification off get nothing.
    const muted = await User.find({ _id: { $in: recipients }, 'notificationSettings.mutedTypes': type }).select('_id').lean();
    const mutedIds = new Set(muted.map((u) => String(u._id)));
    const wanted = recipients.filter((r) => !mutedIds.has(String(r)));
    if (wanted.length === 0) return;
    const docs = await Notification.insertMany(wanted.map((recipient) => ({ recipient, type, appointment: appointmentId, data })));
    for (const doc of docs) realtime.toUser(doc.recipient, 'notification:new', { notification: doc.toJSON() });
    // The same news by email and WhatsApp, for those who want it and when the clinic has set it up.
    if (data.start instanceof Date) {
      await enqueueEvent({
        event: type,
        recipients: wanted,
        appointmentId,
        start: data.start,
        patientName: typeof data.patientName === 'string' ? data.patientName : undefined,
        reason: typeof data.reason === 'string' ? data.reason : undefined,
      });
    }
  } catch (err) {
    logger.error({ err, type }, 'Failed to create notifications');
  }
}
