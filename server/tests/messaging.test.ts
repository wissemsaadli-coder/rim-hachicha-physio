import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Appointment } from '../src/models/Appointment.js';
import { MessagingSettings } from '../src/models/MessagingSettings.js';
import { OutboundMessage, type EmailContent, type WhatsAppContent } from '../src/models/OutboundMessage.js';
import { processQueue, queueReminders, whatsappNumber } from '../src/modules/messaging/messaging.service.js';
import { SendError, setTransports, type GmailConfig, type WhatsAppConfig } from '../src/modules/messaging/providers.js';
import { openSecret, sealSecret } from '../src/utils/secretBox.js';
import { createUser, signedIn } from './helpers.js';

type Sent = { channel: 'email' | 'whatsapp'; to: string; config: GmailConfig | WhatsAppConfig; content: EmailContent | WhatsAppContent };
let sent: Sent[] = [];
let failNext: SendError | null = null;

beforeEach(() => {
  sent = [];
  failNext = null;
  setTransports({
    async email(config, to, content) {
      if (failNext) throw failNext;
      sent.push({ channel: 'email', to, config, content });
      return { id: `mail-${sent.length}` };
    },
    async whatsapp(config, to, content) {
      if (failNext) throw failNext;
      sent.push({ channel: 'whatsapp', to, config, content });
      return { id: `wamid-${sent.length}` };
    },
  });
});
afterEach(() => setTransports(null));

const fullSettings = {
  email: { enabled: true, gmailAddress: 'cabinet.exemple@gmail.com', senderName: 'Cabinet Exemple', appPassword: 'abcd efgh ijkl mnop' },
  whatsapp: {
    enabled: true,
    phoneNumberId: '106540352242922',
    accessToken: 'EAAJB-secret-token',
    templates: { 'appointment.approved': 'rdv_confirme', 'appointment.reminder': 'rappel_seance' },
  },
};

async function adminWithMessaging() {
  const admin = await signedIn({ role: 'admin' });
  const res = await admin.agent.put('/api/messaging/settings').send(fullSettings);
  expect(res.status).toBe(200);
  return admin;
}

describe('secret storage', () => {
  it('encrypts and refuses tampered values', () => {
    const sealed = sealSecret('abcd efgh');
    expect(sealed).not.toContain('abcd');
    expect(openSecret(sealed)).toBe('abcd efgh');
    expect(openSecret(sealed.slice(0, -2) + 'AA')).toBeNull();
    expect(openSecret('garbage')).toBeNull();
  });
});

describe('whatsapp numbers', () => {
  it('turns local and international numbers into digits with the country code', () => {
    expect(whatsappNumber('+216 98 765 432', '216')).toBe('21698765432');
    expect(whatsappNumber('98765432', '216')).toBe('21698765432');
    expect(whatsappNumber('0033612345678', '216')).toBe('33612345678');
    expect(whatsappNumber('12', '216')).toBeNull();
    expect(whatsappNumber(undefined, '216')).toBeNull();
  });
});

describe('messaging settings', () => {
  it('is for the admin only and never returns the secrets', async () => {
    const staff = await signedIn({ role: 'staff', permissions: ['appointments.write', 'schedule.write'] });
    expect((await staff.agent.get('/api/messaging/settings')).status).toBe(403);
    expect((await staff.agent.put('/api/messaging/settings').send({ reminders: { enabled: false, hoursBefore: 2 } })).status).toBe(403);

    const admin = await adminWithMessaging();
    const res = await admin.agent.get('/api/messaging/settings');
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('abcd');
    expect(text).not.toContain('EAAJB');
    expect(res.body.settings.email).toMatchObject({ enabled: true, appPasswordSet: true, gmailAddress: 'cabinet.exemple@gmail.com' });
    expect(res.body.settings.whatsapp).toMatchObject({ enabled: true, accessTokenSet: true, apiVersion: 'v26.0', defaultCountryCode: '216' });
    expect(res.body.suggestedTemplates.fr['appointment.reminder']).toContain('{{patient_name}}');

    // Stored encrypted, spaces of the app password removed.
    const raw = await MessagingSettings.collection.findOne({ key: 'messaging' });
    expect(raw!.email.appPasswordSealed).not.toContain('abcd');
    expect(openSecret(raw!.email.appPasswordSealed)).toBe('abcdefghijklmnop');

    // Leaving a secret out keeps it; null removes it, and the channel cannot stay on without it.
    expect((await admin.agent.put('/api/messaging/settings').send({ email: { senderName: 'Hela' } })).body.settings.email.appPasswordSet).toBe(true);
    expect((await admin.agent.put('/api/messaging/settings').send({ email: { appPassword: null } })).body.error.code).toBe('EMAIL_SETTINGS_INCOMPLETE');
    const off = await admin.agent.put('/api/messaging/settings').send({ email: { enabled: false, appPassword: null } });
    expect(off.body.settings.email).toMatchObject({ enabled: false, appPasswordSet: false });
  });

  it('validates what is entered and logs only which fields changed', async () => {
    const admin = await signedIn({ role: 'admin' });
    const put = (body: object) => admin.agent.put('/api/messaging/settings').send(body);
    expect((await put({ email: { gmailAddress: 'not-an-email' } })).status).toBe(400);
    expect((await put({ whatsapp: { phoneNumberId: '+216 98' } })).status).toBe(400);
    expect((await put({ whatsapp: { templates: { 'appointment.reminder': 'Rappel Séance' } } })).status).toBe(400);
    expect((await put({ whatsapp: { templates: { 'appointment.requested': 'x' } } })).status).toBe(400);
    expect((await put({ whatsapp: { apiVersion: 'latest' } })).status).toBe(400);
    expect((await put({ reminders: { enabled: true, hoursBefore: 0 } })).status).toBe(400);
    expect((await put({ email: { enabled: true } })).body.error.code).toBe('EMAIL_SETTINGS_INCOMPLETE');

    expect((await put(fullSettings)).status).toBe(200);
    const log = await admin.agent.get('/api/audit?category=schedule');
    const entry = log.body.items.find((i: { action: string }) => i.action === 'settings.messaging_updated');
    expect(entry.metadata.fields).toContain('email.appPassword');
    expect(JSON.stringify(entry)).not.toContain('abcd');
  });
});

describe('messages for appointment events', () => {
  it('sends the confirmation by email and WhatsApp in the patient’s language', async () => {
    const admin = await adminWithMessaging();
    const patient = await createUser({ role: 'client', firstName: 'Mariem', email: 'mariem@example.com', phone: '+21625111333' });
    patient.preferredLanguage = 'ar';
    await patient.save();
    const appt = await Appointment.create({
      patient: patient._id,
      start: new Date(Date.now() + 5 * 86_400_000),
      end: new Date(Date.now() + 5 * 86_400_000 + 3600_000),
      status: 'requested',
      source: 'patient_request',
      createdBy: patient._id,
    });
    expect((await admin.agent.post(`/api/appointments/${appt.id}/approve`)).status).toBe(200);

    const queued = await OutboundMessage.find().sort({ channel: 1 }).lean();
    expect(queued.map((m) => [m.channel, m.to, m.status])).toEqual([
      ['email', 'mariem@example.com', 'queued'],
      ['whatsapp', '21625111333', 'queued'],
    ]);
    expect(await processQueue()).toBe(2);

    const email = sent.find((s) => s.channel === 'email')!;
    expect((email.config as GmailConfig).appPassword).toBe('abcdefghijklmnop');
    expect((email.content as EmailContent).subject).toMatch(/^تأكيد الموعد/);
    expect((email.content as EmailContent).html).toContain('dir="rtl"');
    expect((email.content as EmailContent).html).toContain('http://localhost:5173/app/appointments');

    const wa = sent.find((s) => s.channel === 'whatsapp')!;
    expect(wa.content).toMatchObject({ template: 'rdv_confirme', language: 'ar', params: { patient_name: 'Mariem' } });
    expect(Object.keys((wa.content as WhatsAppContent).params).sort()).toEqual(['clinic_name', 'date', 'patient_name', 'time']);
    expect((wa.config as WhatsAppConfig).accessToken).toBe('EAAJB-secret-token');
    expect(await OutboundMessage.countDocuments({ status: 'sent' })).toBe(2);
  });

  it('tells the team by email only, and respects each person’s choices', async () => {
    const admin = await adminWithMessaging();
    await createUser({ role: 'staff', permissions: ['appointments.write'], email: 'sonia@example.com' });
    const quiet = await createUser({ role: 'staff', permissions: ['appointments.write'], email: 'quiet@example.com' });
    quiet.notificationSettings.email = false;
    await quiet.save();
    const patient = await signedIn({ role: 'client', firstName: 'Nour', lastName: 'Khelifi', phone: '+21620000000' });
    await patient.agent.patch('/api/auth/me').send({ notificationSettings: { whatsapp: false } });

    // Daily 14:00 slots so the patient can request one.
    await admin.agent.post('/api/schedule/rules').send({ weekdays: [1, 2, 3, 4, 5, 6, 7], startTime: '14:00' });
    const slots = await patient.agent.get('/api/schedule/slots').query({ from: isoDay(2), to: isoDay(4) });
    const slot = slots.body.slots[0];
    expect((await patient.agent.post('/api/appointments/requests').send({ start: slot.start })).status).toBe(201);

    const toTeam = await OutboundMessage.find({ event: 'appointment.requested' }).lean();
    expect(toTeam.map((m) => m.to).sort()).toEqual([admin.user.email, 'sonia@example.com'].sort());
    expect(toTeam.every((m) => m.channel === 'email' && m.email!.subject.includes('Nour Khelifi'))).toBe(true);

    // The patient turned WhatsApp off: only the email goes out when approved.
    const appt = await Appointment.findOne({ patient: patient.user._id });
    await admin.agent.post(`/api/appointments/${appt!.id}/approve`);
    const approved = await OutboundMessage.find({ event: 'appointment.approved' }).lean();
    expect(approved.map((m) => m.channel)).toEqual(['email']);
  });

  it('sends nothing while no channel is set up', async () => {
    const admin = await signedIn({ role: 'admin' });
    const patient = await createUser({ role: 'client', email: 'p@example.com' });
    const res = await admin.agent.post('/api/appointments').send({ patientId: String(patient._id), start: new Date(Date.now() + 86_400_000).toISOString(), outsideSchedule: true });
    expect(res.status).toBe(201);
    expect(await OutboundMessage.countDocuments()).toBe(0);
  });
});

describe('delivery', () => {
  it('retries temporary failures, stops on permanent ones, and lets the admin retry', async () => {
    const admin = await adminWithMessaging();
    const msg = await OutboundMessage.create({ channel: 'email', event: 'appointment.approved', to: 'x@example.com', email: { subject: 's', text: 't', html: 'h' } });

    failNext = new SendError('421 try later', false);
    let now = new Date();
    await processQueue(() => now);
    let doc = await OutboundMessage.findById(msg._id).lean();
    expect(doc).toMatchObject({ status: 'queued', attempts: 1, lastError: '421 try later' });
    expect(doc!.nextAttemptAt.getTime()).toBeGreaterThan(now.getTime());
    // Not before its time.
    expect(await processQueue(() => now)).toBe(0);

    failNext = new SendError('535 bad credentials', true, 'EMAIL_AUTH_FAILED');
    now = new Date(Date.now() + 2 * 60_000);
    await processQueue(() => now);
    doc = await OutboundMessage.findById(msg._id).lean();
    expect(doc).toMatchObject({ status: 'failed', attempts: 2 });

    const log = await admin.agent.get('/api/messaging/log?status=failed');
    expect(log.body.items[0]).toMatchObject({ id: String(msg._id), status: 'failed', lastError: '535 bad credentials' });

    failNext = null;
    expect((await admin.agent.post(`/api/messaging/log/${msg.id}/retry`)).status).toBe(200);
    await processQueue();
    expect((await OutboundMessage.findById(msg._id).lean())!.status).toBe('sent');
    expect((await admin.agent.post(`/api/messaging/log/${msg.id}/retry`)).status).toBe(404);
  });

  it('gives up after the last attempt', async () => {
    await adminWithMessaging();
    const msg = await OutboundMessage.create({ channel: 'email', event: 'appointment.approved', to: 'x@example.com', email: { subject: 's', text: 't', html: 'h' }, attempts: 4 });
    failNext = new SendError('timeout', false);
    await processQueue();
    expect((await OutboundMessage.findById(msg._id).lean())!.status).toBe('failed');
  });

  it('fails queued messages once the channel is switched off', async () => {
    const admin = await adminWithMessaging();
    const msg = await OutboundMessage.create({ channel: 'whatsapp', event: 'appointment.approved', to: '21698765432', whatsapp: { template: 't', language: 'fr', params: {} } });
    await admin.agent.put('/api/messaging/settings').send({ whatsapp: { enabled: false } });
    await processQueue();
    expect((await OutboundMessage.findById(msg._id).lean())!).toMatchObject({ status: 'failed' });
    expect(sent).toHaveLength(0);
  });
});

describe('reminders', () => {
  it('reminds confirmed appointments once, inside the window, and skips cancelled ones', async () => {
    const admin = await adminWithMessaging();
    const patient = await createUser({ role: 'client', firstName: 'Omar', email: 'omar@example.com', phone: '98765432' });
    const longAgo = new Date(Date.now() - 3 * 86_400_000);
    const make = (hours: number, status: 'confirmed' | 'requested') =>
      Appointment.collection.insertOne({
        patient: patient._id,
        start: new Date(Date.now() + hours * 3600_000),
        end: new Date(Date.now() + (hours + 1) * 3600_000),
        status,
        holdsSeat: true,
        source: 'staff',
        createdBy: admin.user._id,
        createdAt: longAgo,
        updatedAt: longAgo,
      });
    const soon = await make(20, 'confirmed');
    await make(30, 'confirmed'); // outside the 24-hour window
    await make(10, 'requested'); // not confirmed
    // Confirmed just now: the patient was just told, no reminder yet.
    await Appointment.create({ patient: patient._id, start: new Date(Date.now() + 5 * 3600_000), end: new Date(Date.now() + 6 * 3600_000), status: 'confirmed', source: 'staff', createdBy: admin.user._id });

    expect(await queueReminders()).toBe(2); // email + WhatsApp for the one at +20 h
    expect(await queueReminders()).toBe(0);
    const reminders = await OutboundMessage.find({ event: 'appointment.reminder' }).lean();
    expect(reminders.every((r) => String(r.appointment) === String(soon.insertedId))).toBe(true);
    expect(reminders.find((r) => r.channel === 'whatsapp')).toMatchObject({ to: '21698765432', whatsapp: { template: 'rappel_seance' } });

    // Cancelled before the reminder went out: dropped.
    await Appointment.updateOne({ _id: soon.insertedId }, { $set: { status: 'cancelled', holdsSeat: false } });
    await processQueue();
    expect(sent).toHaveLength(0);
    expect(await OutboundMessage.countDocuments({ status: 'skipped' })).toBe(2);
  });

  it('follows the reminder settings', async () => {
    const admin = await adminWithMessaging();
    await admin.agent.put('/api/messaging/settings').send({ reminders: { enabled: false, hoursBefore: 24 } });
    const patient = await createUser({ role: 'client', email: 'p@example.com' });
    await Appointment.collection.insertOne({
      patient: patient._id,
      start: new Date(Date.now() + 3600_000 * 5),
      end: new Date(Date.now() + 3600_000 * 6),
      status: 'confirmed',
      holdsSeat: true,
      source: 'staff',
      createdBy: admin.user._id,
      createdAt: new Date(0),
    });
    expect(await queueReminders()).toBe(0);
    await admin.agent.put('/api/messaging/settings').send({ reminders: { enabled: true, hoursBefore: 4 } });
    expect(await queueReminders()).toBe(0);
    await admin.agent.put('/api/messaging/settings').send({ reminders: { enabled: true, hoursBefore: 6 } });
    expect(await queueReminders()).toBe(1);
  });
});

describe('test messages', () => {
  it('sends a test email and reports provider errors', async () => {
    const admin = await adminWithMessaging();
    const ok = await admin.agent.post('/api/messaging/test').send({ channel: 'email', to: 'hela@example.com', language: 'en' });
    expect(ok.status).toBe(200);
    expect((sent[0]!.content as EmailContent).subject).toMatch(/^Test message/);

    failNext = new SendError('535-5.7.8 Username and Password not accepted', true, 'EMAIL_AUTH_FAILED');
    const bad = await admin.agent.post('/api/messaging/test').send({ channel: 'email', to: 'hela@example.com' });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatchObject({ code: 'EMAIL_AUTH_FAILED', details: { message: expect.stringContaining('535') } });

    failNext = null;
    const wa = await admin.agent.post('/api/messaging/test').send({ channel: 'whatsapp', to: '98 765 432' });
    expect(wa.status).toBe(200);
    expect(sent.at(-1)).toMatchObject({ to: '21698765432', content: { template: 'rappel_seance' } });
    const log = await admin.agent.get('/api/messaging/log');
    expect(log.body.items.map((i: { event: string; status: string }) => `${i.event}:${i.status}`)).toEqual(['test:sent', 'test:failed', 'test:sent']);
  });
});

describe('test messages before switching on', () => {
  it('lets the admin check saved credentials while the channel is still off', async () => {
    const admin = await adminWithMessaging();
    await admin.agent.put('/api/messaging/settings').send({ email: { enabled: false } });
    const ok = await admin.agent.post('/api/messaging/test').send({ channel: 'email', to: 'hela@example.com' });
    expect(ok.status).toBe(200);
    // Without credentials there is nothing to test.
    await admin.agent.put('/api/messaging/settings').send({ email: { appPassword: null } });
    const none = await admin.agent.post('/api/messaging/test').send({ channel: 'email', to: 'hela@example.com' });
    expect(none.body.error.code).toBe('EMAIL_NOT_CONFIGURED');
  });
});

function isoDay(offset: number) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}
