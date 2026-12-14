import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { ClinicSettings, getClinicSettings } from '../../models/ClinicSettings.js';
import { audit } from '../../utils/audit.js';

export const settingsRouter = Router();

const updateSettingsSchema = z
  .object({
    timezone: z
      .string()
      .max(64)
      .refine((tz) => DateTime.local().setZone(tz).isValid, 'INVALID_TIMEZONE')
      .optional(),
    sessionDurationMinutes: z.number().int().min(10).max(240).optional(),
    defaultCapacity: z.number().int().min(1).max(20).optional(),
    bookingWindowDays: z.number().int().min(1).max(365).optional(),
    minBookingNoticeHours: z.number().int().min(0).max(168).optional(),
    minCancelNoticeHours: z.number().int().min(0).max(168).optional(),
    maxPendingRequestsPerPatient: z.number().int().min(1).max(20).optional(),
  })
  .strict();

settingsRouter.get('/', authenticate, async (_req, res) => {
  res.json({ settings: await getClinicSettings() });
});

settingsRouter.put(
  '/',
  authenticate,
  requirePermission('schedule.write'),
  validate({ body: updateSettingsSchema }),
  async (req, res) => {
    const { body } = getValidated<{ body: typeof updateSettingsSchema }>(req);
    await getClinicSettings();
    const settings = await ClinicSettings.findOneAndUpdate({ key: 'clinic' }, { $set: body }, { new: true, runValidators: true }).orFail();
    await audit(req, { action: 'settings.updated', metadata: body });
    res.json({ settings });
  },
);
