import type { Request } from 'express';
import type { Types } from 'mongoose';
import { logger } from '../config/logger.js';
import { AuditLog } from '../models/AuditLog.js';

interface AuditEntry {
  action: string;
  actor?: Types.ObjectId | string;
  targetType?: string;
  targetId?: Types.ObjectId | string;
  patient?: Types.ObjectId | string;
  metadata?: Record<string, unknown>;
}

/** Records security-relevant events. Never throws: auditing must not break the request. */
export async function audit(req: Request | undefined, entry: AuditEntry): Promise<void> {
  try {
    await AuditLog.create({ ...entry, actor: entry.actor ?? req?.user?._id, ip: req?.ip });
  } catch (err) {
    logger.error({ err, action: entry.action }, 'Failed to write audit log');
  }
}
