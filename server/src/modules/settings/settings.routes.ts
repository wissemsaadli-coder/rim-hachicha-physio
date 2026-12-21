import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { authenticate, requirePermission, requireRole } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { BRAND_COLORS, ClinicSettings, getClinicSettings } from '../../models/ClinicSettings.js';
import { Media } from '../../models/Media.js';
import { AppError } from '../../utils/AppError.js';
import { objectId } from '../../utils/validation.js';
import { audit } from '../../utils/audit.js';
import { realtime } from '../../realtime/realtime.js';
import { getMessagingSettings } from '../../models/MessagingSettings.js';
import { readyChannels } from '../messaging/messaging.service.js';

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

const updateClinicSchema = z
  .object({
    defaultSessionPrice: z.number().int().min(0).max(10_000_000).optional(),
    clinicName: z.string().trim().min(1).max(150).optional(),
    clinicAddress: z.string().trim().max(300).optional(),
    clinicPhone: z.string().trim().max(30).optional(),
    clinicEmail: z.union([z.literal(''), z.string().trim().email('INVALID_EMAIL').max(254)]).optional(),
    taxId: z.string().trim().max(50).optional(),
  })
  .strict();

/** What makes the platform this clinic's own. An empty text removes it. */
const updateIdentitySchema = updateClinicSchema
  .omit({ defaultSessionPrice: true, taxId: true })
  .extend({
    clinicNameAr: z.string().trim().max(150).optional(),
    brandColor: z.enum(BRAND_COLORS).optional(),
    logoId: objectId.nullable().optional(),
    allowSignup: z.boolean().optional(),
  })
  .strict();

settingsRouter.get('/', authenticate, async (_req, res) => {
  const [settings, messaging] = await Promise.all([getClinicSettings(), getMessagingSettings(true)]);
  // Which outside channels work, so the account page offers only those. Nothing else about them.
  res.json({ settings, messaging: readyChannels(messaging) });
});

settingsRouter.put(
  '/',
  authenticate,
  requirePermission('schedule.write'),
  validate({ body: updateSettingsSchema }),
  async (req, res) => {
    const { body } = getValidated<{ body: typeof updateSettingsSchema }>(req);
    await getClinicSettings();
    const settings = await ClinicSettings.findOneAndUpdate({ key: 'clinic' }, { $set: body }, { returnDocument: 'after', runValidators: true }).orFail();
    await audit(req, { action: 'settings.updated', metadata: body });
    realtime.settingsChanged();
    res.json({ settings });
  },
);

/** Practice details printed on bills, and the default session price. */
settingsRouter.put(
  '/clinic',
  authenticate,
  requirePermission('billing.write'),
  validate({ body: updateClinicSchema }),
  async (req, res) => {
    const { body } = getValidated<{ body: typeof updateClinicSchema }>(req);
    await getClinicSettings();
    const settings = await ClinicSettings.findOneAndUpdate({ key: 'clinic' }, { $set: body }, { returnDocument: 'after', runValidators: true }).orFail();
    await audit(req, { action: 'settings.clinic_updated', metadata: { fields: Object.keys(body) } });
    realtime.settingsChanged();
    res.json({ settings });
  },
);

/** Name, contact details, logo and colour of the clinic, and whether visitors can sign up. */
settingsRouter.put('/identity', authenticate, requireRole('admin'), validate({ body: updateIdentitySchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof updateIdentitySchema }>(req);
  const { logoId, ...fields } = body;
  if (logoId && !(await Media.exists({ _id: logoId, kind: 'image' }))) {
    throw AppError.badRequest('VALIDATION_ERROR', [{ path: 'logoId', code: 'IMAGE_REQUIRED' }]);
  }
  const settings = await getClinicSettings();
  settings.set(fields);
  if (logoId !== undefined) settings.set('logo', logoId ?? undefined);
  await settings.save();
  await audit(req, { action: 'settings.identity_updated', metadata: { fields: Object.keys(body) } });
  realtime.settingsChanged();
  res.json({ settings });
});
