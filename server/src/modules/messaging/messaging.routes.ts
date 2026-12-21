import { Router } from 'express';
import type { QueryFilter } from 'mongoose';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { getMessagingSettings, MESSAGE_EVENTS, PATIENT_EVENTS, type IMessagingSettings } from '../../models/MessagingSettings.js';
import { CHANNELS, OUTBOUND_STATUSES, OutboundMessage, type IOutboundMessage } from '../../models/OutboundMessage.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { sealSecret } from '../../utils/secretBox.js';
import { emailSchema, objectId, paginationSchema } from '../../utils/validation.js';
import { blockedInDemo } from '../demo/demo.service.js';
import { SUGGESTED_TEMPLATES } from './content.js';
import { MAX_ATTEMPTS, appBaseUrl, readyChannels, sendTest } from './messaging.service.js';
import { SendError } from './providers.js';
import { realtime } from '../../realtime/realtime.js';

/**
 * Email (Gmail) and WhatsApp settings, and the delivery log. Admin only: the
 * credentials send messages in the clinic's name.
 */
export const messagingRouter = Router();
messagingRouter.use(authenticate, requireRole('admin'));

/** Settings as the admin page sees them: secrets are never sent back, only whether they are set. */
function publicSettings(s: IMessagingSettings) {
  return {
    email: {
      enabled: s.email.enabled,
      gmailAddress: s.email.gmailAddress ?? '',
      senderName: s.email.senderName ?? '',
      appPasswordSet: Boolean(s.email.appPasswordSealed),
    },
    whatsapp: {
      enabled: s.whatsapp.enabled,
      phoneNumberId: s.whatsapp.phoneNumberId ?? '',
      accessTokenSet: Boolean(s.whatsapp.accessTokenSealed),
      apiVersion: s.whatsapp.apiVersion,
      defaultCountryCode: s.whatsapp.defaultCountryCode,
      templates: s.whatsapp.templates ?? {},
      languages: s.whatsapp.languages,
    },
    reminders: s.reminders,
    events: s.events,
    ready: readyChannels(s),
  };
}

messagingRouter.get('/settings', async (_req, res) => {
  const s = await getMessagingSettings(true);
  res.set('Cache-Control', 'no-store');
  res.json({ settings: publicSettings(s), suggestedTemplates: SUGGESTED_TEMPLATES, patientEvents: PATIENT_EVENTS, appUrl: appBaseUrl() });
});

const templateName = z
  .string()
  .trim()
  .max(512)
  .regex(/^[a-z0-9_]*$/, 'INVALID_TEMPLATE_NAME');
const langCode = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(_[A-Z]{2})?$/, 'INVALID_LANGUAGE_CODE');
/** A new secret, null to remove it, or left out to keep the saved one. */
const secret = z.string().trim().min(1).max(1000).nullable().optional();

const updateSchema = z
  .object({
    email: z
      .object({
        enabled: z.boolean().optional(),
        gmailAddress: z.union([emailSchema, z.literal('')]).optional(),
        senderName: z.string().trim().max(100).optional(),
        appPassword: secret,
      })
      .strict()
      .optional(),
    whatsapp: z
      .object({
        enabled: z.boolean().optional(),
        phoneNumberId: z
          .string()
          .trim()
          .regex(/^\d{0,30}$/, 'INVALID_PHONE_NUMBER_ID')
          .optional(),
        accessToken: secret,
        apiVersion: z
          .string()
          .trim()
          .regex(/^v\d{2,3}\.\d$/, 'INVALID_API_VERSION')
          .optional(),
        defaultCountryCode: z
          .string()
          .trim()
          .regex(/^\d{1,4}$/, 'INVALID_COUNTRY_CODE')
          .optional(),
        templates: z.partialRecord(z.enum(PATIENT_EVENTS as [string, ...string[]]), templateName).optional(),
        languages: z.object({ fr: langCode, ar: langCode, en: langCode }).strict().optional(),
      })
      .strict()
      .optional(),
    reminders: z.object({ enabled: z.boolean(), hoursBefore: z.number().int().min(1).max(168) }).strict().optional(),
    events: z.array(z.enum(MESSAGE_EVENTS)).max(MESSAGE_EVENTS.length).optional(),
  })
  .strict();

messagingRouter.put('/settings', blockedInDemo, validate({ body: updateSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof updateSchema }>(req);
  const s = await getMessagingSettings(true);
  const changed: string[] = [];

  if (body.email) {
    const { appPassword, ...rest } = body.email;
    for (const [k, v] of Object.entries(rest)) {
      s.set(`email.${k}`, v);
      changed.push(`email.${k}`);
    }
    if (appPassword !== undefined) {
      s.set('email.appPasswordSealed', appPassword === null ? undefined : sealSecret(appPassword.replace(/\s+/g, '')));
      changed.push('email.appPassword');
    }
  }
  if (body.whatsapp) {
    const { accessToken, templates, ...rest } = body.whatsapp;
    for (const [k, v] of Object.entries(rest)) {
      s.set(`whatsapp.${k}`, v);
      changed.push(`whatsapp.${k}`);
    }
    if (templates) {
      // Empty names remove the template for that event.
      const clean = Object.fromEntries(Object.entries(templates).filter(([, v]) => v));
      s.set('whatsapp.templates', clean);
      s.markModified('whatsapp.templates');
      changed.push('whatsapp.templates');
    }
    if (accessToken !== undefined) {
      s.set('whatsapp.accessTokenSealed', accessToken === null ? undefined : sealSecret(accessToken));
      changed.push('whatsapp.accessToken');
    }
  }
  if (body.reminders) {
    s.set('reminders', body.reminders);
    changed.push('reminders');
  }
  if (body.events) {
    s.set('events', [...new Set(body.events)]);
    changed.push('events');
  }

  // A channel cannot be switched on without what it needs to send.
  const ready = readyChannels(s);
  if (s.email.enabled && !ready.email) throw AppError.badRequest('EMAIL_SETTINGS_INCOMPLETE');
  if (s.whatsapp.enabled && !ready.whatsapp) throw AppError.badRequest('WHATSAPP_SETTINGS_INCOMPLETE');

  await s.save();
  // Only which fields changed is recorded, never their values.
  await audit(req, { action: 'settings.messaging_updated', metadata: { fields: changed } });
  realtime.settingsChanged();
  res.json({ settings: publicSettings(s) });
});

const testSchema = z
  .object({
    channel: z.enum(CHANNELS),
    to: z.string().trim().min(3).max(254),
    language: z.enum(['fr', 'ar', 'en']).default('fr'),
  })
  .strict();

messagingRouter.post('/test', blockedInDemo, validate({ body: testSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof testSchema }>(req);
  if (body.channel === 'email' && !emailSchema.safeParse(body.to).success) throw AppError.badRequest('INVALID_EMAIL');
  try {
    await sendTest(body.channel, body.to, body.language, req.user!._id);
  } catch (err) {
    if (err instanceof SendError) throw AppError.badRequest(err.code ?? 'SEND_FAILED', { message: err.message });
    throw err;
  }
  res.json({ ok: true });
});

const logQuery = paginationSchema.extend({
  status: z.enum(OUTBOUND_STATUSES).optional(),
  channel: z.enum(CHANNELS).optional(),
});

messagingRouter.get('/log', validate({ query: logQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof logQuery }>(req);
  const filter: QueryFilter<IOutboundMessage> = {};
  if (query.status) filter.status = query.status;
  if (query.channel) filter.channel = query.channel;
  const [rows, total, counts] = await Promise.all([
    OutboundMessage.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .select('channel event to status attempts lastError sentAt createdAt nextAttemptAt recipient email.subject whatsapp.template')
      .populate('recipient', 'firstName lastName role')
      .lean(),
    OutboundMessage.countDocuments(filter),
    OutboundMessage.aggregate<{ _id: string; n: number }>([{ $match: { createdAt: { $gte: new Date(Date.now() - 30 * 86_400_000) } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({
    items: rows.map((r) => {
      const who = r.recipient as unknown as { _id: unknown; firstName: string; lastName: string; role: string } | null;
      return {
        id: String(r._id),
        channel: r.channel,
        event: r.event,
        to: r.to,
        status: r.status,
        attempts: r.attempts,
        lastError: r.lastError ?? null,
        subject: r.email?.subject ?? null,
        template: r.whatsapp?.template ?? null,
        recipient: who ? { id: String(who._id), firstName: who.firstName, lastName: who.lastName, role: who.role } : null,
        createdAt: r.createdAt,
        sentAt: r.sentAt ?? null,
        nextAttemptAt: r.status === 'queued' ? r.nextAttemptAt : null,
      };
    }),
    total,
    page: query.page,
    limit: query.limit,
    pages: Math.ceil(total / query.limit),
    last30Days: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    maxAttempts: MAX_ATTEMPTS,
  });
});

const idParams = z.object({ id: objectId });

messagingRouter.post('/log/:id/retry', validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const msg = await OutboundMessage.findOneAndUpdate(
    { _id: params.id, status: 'failed', event: { $ne: 'test' } },
    { $set: { status: 'queued', attempts: 0, nextAttemptAt: new Date() }, $unset: { lastError: 1 } },
    { returnDocument: 'after' },
  );
  if (!msg) throw AppError.notFound('MESSAGE_NOT_RETRYABLE');
  await audit(req, { action: 'settings.message_retried', targetType: 'OutboundMessage', targetId: msg._id, patient: msg.recipient });
  res.json({ ok: true });
});
