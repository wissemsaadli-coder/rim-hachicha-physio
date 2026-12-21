import type { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { Appointment } from '../../models/Appointment.js';
import { BRAND_HEX, clinicNameIn, getClinicSettings } from '../../models/ClinicSettings.js';
import { getMessagingSettings, PATIENT_EVENTS, type IMessagingSettings, type MessageEvent } from '../../models/MessagingSettings.js';
import { OutboundMessage, type Channel, type IOutboundMessage } from '../../models/OutboundMessage.js';
import { User } from '../../models/User.js';
import { openSecret } from '../../utils/secretBox.js';
import { buildEmail, whatsappParams, type Lang, type MessageVars } from './content.js';
import { SendError, transports } from './providers.js';

/** Waits before retry 1, 2, 3 and 4; the 5th failure is final. */
const BACKOFF_MINUTES = [1, 5, 30, 120];
export const MAX_ATTEMPTS = BACKOFF_MINUTES.length + 1;
/** No reminder right after the person was told the appointment is confirmed. */
const REMINDER_QUIET_HOURS = 3;

export function appBaseUrl(): string {
  return (env.PUBLIC_APP_URL ?? env.CORS_ORIGINS[0] ?? 'http://localhost:5173').replace(/\/$/, '');
}

/**
 * WhatsApp wants the full international number with digits only.
 * "+216 98 765 432" → "21698765432"; "98765432" → "21698765432" with country code 216.
 */
export function whatsappNumber(phone: string | undefined, defaultCountryCode: string): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) return digits.length >= 8 ? digits : null;
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.length <= 9) digits = defaultCountryCode.replace(/\D/g, '') + digits.replace(/^0+/, '');
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

function linkFor(event: MessageEvent | 'test', role: string): string {
  const base = appBaseUrl();
  if (role !== 'client') return `${base}/app/agenda`;
  if (event === 'appointment.declined' || event === 'appointment.cancelled_by_clinic') return `${base}/app/book`;
  if (event === 'test') return `${base}/app`;
  return `${base}/app/appointments`;
}

const asLang = (l: string | undefined): Lang => (l === 'ar' || l === 'en' ? l : 'fr');

/** Which channels are switched on and have what they need to send. */
export function readyChannels(s: Pick<IMessagingSettings, 'email' | 'whatsapp'>, withSecrets = true) {
  return {
    email: Boolean(s.email.enabled && s.email.gmailAddress && (!withSecrets || s.email.appPasswordSealed)),
    whatsapp: Boolean(s.whatsapp.enabled && s.whatsapp.phoneNumberId && (!withSecrets || s.whatsapp.accessTokenSealed)),
  };
}

interface EventInput {
  event: MessageEvent;
  recipients: Types.ObjectId[];
  appointmentId?: Types.ObjectId;
  start: Date;
  patientName?: string;
  reason?: string;
}

/**
 * Queues the email and WhatsApp messages for an event, according to the clinic's
 * settings and each person's choices. Never throws: messaging must not undo the action.
 */
export async function enqueueEvent(input: EventInput): Promise<number> {
  try {
    const settings = await getMessagingSettings(true);
    const ready = readyChannels(settings);
    if ((!ready.email && !ready.whatsapp) || !settings.events.includes(input.event) || input.recipients.length === 0) return 0;
    const clinic = await getClinicSettings();
    const users = await User.find({ _id: { $in: input.recipients }, isActive: true }).select('firstName email phone role preferredLanguage notificationSettings').lean();

    const docs: Partial<IOutboundMessage>[] = [];
    for (const u of users) {
      const lang = asLang(u.preferredLanguage);
      const vars: MessageVars = {
        name: u.firstName,
        start: input.start,
        timezone: clinic.timezone,
        clinicName: clinicNameIn(lang, clinic),
        color: BRAND_HEX[clinic.brandColor],
        clinicPhone: clinic.clinicPhone,
        patientName: input.patientName,
        reason: input.reason,
        link: linkFor(input.event, u.role),
      };
      const prefs = u.notificationSettings ?? {};
      const key = (channel: Channel) => `${input.event}:${String(input.appointmentId ?? 'none')}:${String(u._id)}:${channel}`;
      const base = { event: input.event, recipient: u._id, appointment: input.appointmentId };

      if (ready.email && u.email && prefs.email !== false) {
        docs.push({ ...base, channel: 'email', to: u.email, email: buildEmail(input.event, lang, vars), dedupeKey: key('email') });
      }
      const template = settings.whatsapp.templates?.[input.event];
      const number = whatsappNumber(u.phone, settings.whatsapp.defaultCountryCode);
      if (ready.whatsapp && u.role === 'client' && PATIENT_EVENTS.includes(input.event) && template && number && prefs.whatsapp !== false) {
        docs.push({
          ...base,
          channel: 'whatsapp',
          to: number,
          whatsapp: { template, language: settings.whatsapp.languages[lang], params: whatsappParams(lang, vars) },
          dedupeKey: key('whatsapp'),
        });
      }
    }
    if (docs.length === 0) return 0;
    try {
      const inserted = await OutboundMessage.insertMany(docs, { ordered: false });
      return inserted.length;
    } catch (err) {
      // Duplicates (already queued) are expected and ignored.
      const e = err as { code?: number; insertedDocs?: unknown[]; writeErrors?: { code?: number; err?: { code?: number } }[] };
      const onlyDuplicates = e.writeErrors?.every((w) => (w.code ?? w.err?.code) === 11000) ?? e.code === 11000;
      if (!onlyDuplicates) throw err;
      return e.insertedDocs?.length ?? 0;
    }
  } catch (err) {
    logger.error({ err, event: input.event }, 'Failed to queue messages');
    return 0;
  }
}

/** Queues reminders for confirmed appointments that start within the reminder window. */
export async function queueReminders(now = new Date()): Promise<number> {
  const settings = await getMessagingSettings();
  if (!settings.reminders.enabled || !settings.events.includes('appointment.reminder')) return 0;
  const ready = readyChannels(settings, false);
  if (!ready.email && !ready.whatsapp) return 0;
  const quietSince = new Date(now.getTime() - REMINDER_QUIET_HOURS * 3600_000);
  const due = await Appointment.find({
    status: 'confirmed',
    start: { $gt: now, $lte: new Date(now.getTime() + settings.reminders.hoursBefore * 3600_000) },
  })
    .select('patient start decidedAt createdAt')
    .limit(500)
    .lean();
  let queued = 0;
  for (const a of due) {
    if ((a.decidedAt ?? a.createdAt) > quietSince) continue;
    const already = await OutboundMessage.exists({ dedupeKey: { $regex: `^appointment\\.reminder:${String(a._id)}:` } });
    if (already) continue;
    queued += await enqueueEvent({ event: 'appointment.reminder', recipients: [a.patient], appointmentId: a._id, start: a.start });
  }
  return queued;
}

function errorText(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 500);
}

/**
 * Sends one message now. Throws SendError when it cannot be sent. A test may
 * go out before the channel is switched on, so the admin can check the
 * credentials before any patient receives a message.
 */
async function deliver(msg: Pick<IOutboundMessage, 'channel' | 'to' | 'email' | 'whatsapp'>, settings: IMessagingSettings, isTest = false) {
  if (msg.channel === 'email') {
    const appPassword = openSecret(settings.email.appPasswordSealed);
    if ((!settings.email.enabled && !isTest) || !settings.email.gmailAddress || !appPassword) throw new SendError('Email sending is turned off or incomplete', true, 'EMAIL_NOT_CONFIGURED');
    return transports().email({ address: settings.email.gmailAddress, appPassword, senderName: settings.email.senderName }, msg.to, msg.email!);
  }
  const accessToken = openSecret(settings.whatsapp.accessTokenSealed);
  if ((!settings.whatsapp.enabled && !isTest) || !settings.whatsapp.phoneNumberId || !accessToken) throw new SendError('WhatsApp sending is turned off or incomplete', true, 'WHATSAPP_NOT_CONFIGURED');
  return transports().whatsapp({ phoneNumberId: settings.whatsapp.phoneNumberId, accessToken, apiVersion: settings.whatsapp.apiVersion }, msg.to, msg.whatsapp!);
}

/** Claims and sends queued messages, one at a time so two workers never send the same one. */
export async function processQueue(now = () => new Date(), max = 25): Promise<number> {
  let handled = 0;
  let settings: IMessagingSettings | null = null;
  while (handled < max) {
    const t = now();
    const msg = await OutboundMessage.findOneAndUpdate(
      {
        $or: [
          { status: 'queued', nextAttemptAt: { $lte: t } },
          // A worker that died mid-send: try again.
          { status: 'sending', lockedUntil: { $lt: t } },
        ],
      },
      { $set: { status: 'sending', lockedUntil: new Date(t.getTime() + 2 * 60_000) }, $inc: { attempts: 1 } },
      { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
    );
    if (!msg) break;
    handled++;
    settings ??= await getMessagingSettings(true);

    // A reminder for an appointment that is no longer confirmed is dropped.
    if (msg.event === 'appointment.reminder' && msg.appointment) {
      const appt = await Appointment.findById(msg.appointment).select('status start').lean();
      if (!appt || appt.status !== 'confirmed' || appt.start <= t) {
        await OutboundMessage.updateOne({ _id: msg._id }, { $set: { status: 'skipped', lastError: 'Appointment no longer confirmed' }, $unset: { lockedUntil: 1 } });
        continue;
      }
    }

    try {
      const result = await deliver(msg, settings);
      await OutboundMessage.updateOne(
        { _id: msg._id },
        { $set: { status: 'sent', sentAt: now(), providerId: result.id }, $unset: { lockedUntil: 1, lastError: 1 } },
      );
    } catch (err) {
      const permanent = err instanceof SendError && err.permanent;
      const final = permanent || msg.attempts >= MAX_ATTEMPTS;
      const wait = BACKOFF_MINUTES[Math.min(msg.attempts - 1, BACKOFF_MINUTES.length - 1)]!;
      await OutboundMessage.updateOne(
        { _id: msg._id },
        {
          $set: { status: final ? 'failed' : 'queued', lastError: errorText(err), nextAttemptAt: new Date(now().getTime() + wait * 60_000) },
          $unset: { lockedUntil: 1 },
        },
      );
      logger.warn({ id: String(msg._id), channel: msg.channel, final, err: errorText(err) }, 'Message not sent');
    }
  }
  return handled;
}

/** Sends a test message right away and records it in the log. */
export async function sendTest(channel: Channel, to: string, lang: Lang, actorId: Types.ObjectId) {
  const settings = await getMessagingSettings(true);
  const clinic = await getClinicSettings();
  const vars: MessageVars = {
    name: 'Test',
    start: new Date(Date.now() + 24 * 3600_000),
    timezone: clinic.timezone,
    clinicName: clinicNameIn(lang, clinic),
    color: BRAND_HEX[clinic.brandColor],
    clinicPhone: clinic.clinicPhone,
    link: linkFor('test', 'client'),
  };
  let doc: Partial<IOutboundMessage>;
  if (channel === 'email') {
    doc = { channel, event: 'test', recipient: actorId, to, email: buildEmail('test', lang, vars) };
  } else {
    const number = whatsappNumber(to, settings.whatsapp.defaultCountryCode);
    if (!number) throw new SendError('Invalid phone number', true, 'INVALID_PHONE');
    // Meta only accepts approved templates: the reminder template is the natural test.
    const template = settings.whatsapp.templates?.['appointment.reminder'];
    if (!template) throw new SendError('No reminder template configured', true, 'WHATSAPP_TEMPLATE_MISSING');
    doc = { channel, event: 'test', recipient: actorId, to: number, whatsapp: { template, language: settings.whatsapp.languages[lang], params: whatsappParams(lang, { ...vars, name: 'Test' }) } };
  }
  const log = await OutboundMessage.create({ ...doc, status: 'sending', attempts: 1 });
  try {
    const result = await deliver(log, settings, true);
    await OutboundMessage.updateOne({ _id: log._id }, { $set: { status: 'sent', sentAt: new Date(), providerId: result.id } });
  } catch (err) {
    await OutboundMessage.updateOne({ _id: log._id }, { $set: { status: 'failed', lastError: errorText(err) } });
    throw err;
  }
}

// ---------- Background worker ----------

let timer: NodeJS.Timeout | undefined;
let running = false;

export async function tick() {
  if (running) return;
  running = true;
  try {
    await queueReminders();
    await processQueue();
  } catch (err) {
    logger.error({ err }, 'Messaging worker tick failed');
  } finally {
    running = false;
  }
}

export function startMessagingWorker(intervalMs = 20_000) {
  if (timer || env.MESSAGING_WORKER === 'false') return;
  timer = setInterval(() => void tick(), intervalMs);
  timer.unref();
  void tick();
}

export function stopMessagingWorker() {
  if (timer) clearInterval(timer);
  timer = undefined;
}

