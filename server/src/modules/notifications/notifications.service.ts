import type { Types } from 'mongoose';
import { logger } from '../../config/logger.js';
import { Notification, type NotificationType } from '../../models/Notification.js';
import { User } from '../../models/User.js';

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
    await Notification.insertMany(recipients.map((recipient) => ({ recipient, type, appointment: appointmentId, data })));
  } catch (err) {
    logger.error({ err, type }, 'Failed to create notifications');
  }
}
