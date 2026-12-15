import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { Appointment } from '../src/models/Appointment.js';
import { AvailabilityRule } from '../src/models/AvailabilityRule.js';
import { ClinicSettings } from '../src/models/ClinicSettings.js';
import { Notification } from '../src/models/Notification.js';
import { signedIn } from './helpers.js';

const TZ = 'Africa/Tunis';
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
const localDate = (daysAhead: number) => DateTime.now().setZone(TZ).plus({ days: daysAhead }).toISODate()!;
const instant = (daysAhead: number, time: string) =>
  DateTime.fromISO(`${localDate(daysAhead)}T${time}`, { zone: TZ }).toUTC().toISO()!;

async function setup() {
  const admin = await signedIn({ role: 'admin' });
  const patient = await signedIn({ role: 'client' });
  return { admin, patient };
}

async function everyDayAt(time: string, extra: Record<string, unknown> = {}) {
  await AvailabilityRule.create({ weekdays: ALL_DAYS, startTime: time, isActive: true, ...extra });
}

describe('clinic settings', () => {
  it('defaults to 1 hour sessions and 3 patients per slot', async () => {
    const { patient } = await setup();
    const res = await patient.agent.get('/api/settings');
    expect(res.body.settings).toMatchObject({ sessionDurationMinutes: 60, defaultCapacity: 3, timezone: TZ });
  });

  it('can be changed with schedule.write only', async () => {
    const { admin, patient } = await setup();
    expect((await patient.agent.put('/api/settings').send({ defaultCapacity: 4 })).status).toBe(403);
    const res = await admin.agent.put('/api/settings').send({ defaultCapacity: 4, sessionDurationMinutes: 45 });
    expect(res.status).toBe(200);
    expect(res.body.settings).toMatchObject({ defaultCapacity: 4, sessionDurationMinutes: 45 });
    expect((await admin.agent.put('/api/settings').send({ timezone: 'Mars/Olympus' })).status).toBe(400);
  });
});

describe('weekly rules and exceptions', () => {
  it('creates "Mon, Wed, Sun at 14:00" and a per-day rule set', async () => {
    const { admin } = await setup();
    const res = await admin.agent.post('/api/schedule/rules').send({ weekdays: [7, 1, 3, 1], startTime: '14:00' });
    expect(res.status).toBe(201);
    expect(res.body.rule.weekdays).toEqual([1, 3, 7]);
    await admin.agent.post('/api/schedule/rules').send({ weekdays: [3], startTime: '15:00', capacity: 2 });
    const list = await admin.agent.get('/api/schedule/rules');
    expect(list.body.items).toHaveLength(2);
  });

  it('validates rules', async () => {
    const { admin } = await setup();
    expect((await admin.agent.post('/api/schedule/rules').send({ weekdays: [], startTime: '14:00' })).status).toBe(400);
    expect((await admin.agent.post('/api/schedule/rules').send({ weekdays: [8], startTime: '14:00' })).status).toBe(400);
    expect((await admin.agent.post('/api/schedule/rules').send({ weekdays: [1], startTime: '25:00' })).status).toBe(400);
    const bad = await admin.agent.post('/api/schedule/rules').send({ weekdays: [1], startTime: '14:00', endTime: '13:00' });
    expect(bad.body.error.details[0].code).toBe('END_BEFORE_START');
    // Built-in zod messages become stable codes the client can translate.
    const missing = await admin.agent.post('/api/schedule/rules').send({ weekdays: [1] });
    expect(missing.body.error.details).toEqual([{ location: 'body', path: 'startTime', code: 'REQUIRED' }]);
    const tooBig = await admin.agent.post('/api/schedule/rules').send({ weekdays: [1], startTime: '14:00', capacity: 99 });
    expect(tooBig.body.error.details).toEqual([{ location: 'body', path: 'capacity', code: 'INVALID' }]);
  });

  it('lets staff with schedule.write manage rules, not others', async () => {
    const staff = await signedIn({ role: 'staff', permissions: ['schedule.write'] });
    const other = await signedIn({ role: 'staff', permissions: ['patients.read'] });
    expect((await staff.agent.post('/api/schedule/rules').send({ weekdays: [1], startTime: '09:00' })).status).toBe(201);
    expect((await other.agent.post('/api/schedule/rules').send({ weekdays: [1], startTime: '09:00' })).status).toBe(403);
    expect((await other.agent.get('/api/schedule/rules')).status).toBe(403);
  });

  it('updates a rule capacity and removes it with null', async () => {
    const { admin } = await setup();
    const created = await admin.agent.post('/api/schedule/rules').send({ weekdays: [1], startTime: '14:00', capacity: 5 });
    const id = created.body.rule.id;
    const upd = await admin.agent.patch(`/api/schedule/rules/${id}`).send({ capacity: null, endTime: '18:00' });
    expect(upd.status).toBe(200);
    expect(upd.body.rule.capacity).toBeUndefined();
    expect(upd.body.rule.endTime).toBe('18:00');
    expect((await admin.agent.patch(`/api/schedule/rules/${id}`).send({ startTime: '19:00' })).body.error.code).toBe('END_BEFORE_START');
    expect((await admin.agent.delete(`/api/schedule/rules/${id}`)).status).toBe(204);
  });

  it('shows slots with per-slot capacity, closures and extra slots', async () => {
    const { admin, patient } = await setup();
    await admin.agent.post('/api/schedule/rules').send({ weekdays: ALL_DAYS, startTime: '14:00' });
    await admin.agent.post('/api/schedule/rules').send({ weekdays: ALL_DAYS, startTime: '16:00', capacity: 2 });
    await admin.agent.post('/api/schedule/exceptions').send({ kind: 'closed', dateFrom: localDate(3) });
    await admin.agent.post('/api/schedule/exceptions').send({ kind: 'capacity', dateFrom: localDate(2), startTime: '14:00', capacity: 5 });
    await admin.agent.post('/api/schedule/exceptions').send({ kind: 'extra', dateFrom: localDate(2), startTime: '18:00' });

    const res = await patient.agent.get('/api/schedule/slots').query({ from: localDate(2), to: localDate(3) });
    expect(res.status).toBe(200);
    expect(res.body.slots.map((s: { time: string; capacity: number }) => `${s.time}x${s.capacity}`)).toEqual(['14:00x5', '16:00x2', '18:00x3']);
  });

  it('shows past slots to the clinic but only upcoming ones to patients', async () => {
    const { admin, patient } = await setup();
    await everyDayAt('10:00');
    const range = { from: localDate(-2), to: localDate(-1) };
    expect((await admin.agent.get('/api/schedule/slots').query(range)).body.slots).toHaveLength(2);
    expect((await patient.agent.get('/api/schedule/slots').query(range)).body.slots).toHaveLength(0);
  });

  it('validates exceptions and refuses huge ranges', async () => {
    const { admin } = await setup();
    expect((await admin.agent.post('/api/schedule/exceptions').send({ kind: 'capacity', dateFrom: localDate(1) })).status).toBe(400);
    const res = await admin.agent.get('/api/schedule/slots').query({ from: localDate(0), to: localDate(200) });
    expect(res.body.error.code).toBe('RANGE_TOO_LARGE');
  });
});

describe('patient booking requests', () => {
  it('requests a free slot, holds a seat and notifies the clinic', async () => {
    const { admin, patient } = await setup();
    const staffWithoutCalendar = await signedIn({ role: 'staff', permissions: ['patients.read'] });
    await everyDayAt('14:00');

    const res = await patient.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00'), note: 'Genou droit' });
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({ status: 'requested', patientNote: 'Genou droit' });
    expect(res.body.appointment.staffNote).toBeUndefined();

    const slots = await patient.agent.get('/api/schedule/slots').query({ from: localDate(2), to: localDate(2) });
    expect(slots.body.slots[0]).toMatchObject({ capacity: 3, booked: 1, available: 2, mine: { status: 'requested' } });

    expect(await Notification.countDocuments({ recipient: admin.user._id, type: 'appointment.requested' })).toBe(1);
    expect(await Notification.countDocuments({ recipient: staffWithoutCalendar.user._id })).toBe(0);
  });

  it('never reveals who else booked a slot', async () => {
    const { patient } = await setup();
    const other = await signedIn({ role: 'client' });
    await everyDayAt('14:00');
    await other.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') });

    const slots = await patient.agent.get('/api/schedule/slots').query({ from: localDate(2), to: localDate(2) });
    const raw = JSON.stringify(slots.body);
    expect(slots.body.slots[0].booked).toBe(1);
    expect(slots.body.slots[0].mine).toBeUndefined();
    expect(raw).not.toContain(other.user.lastName);
    expect(raw).not.toContain(String(other.user._id));
    expect((await patient.agent.get('/api/appointments').query({ from: localDate(0), to: localDate(5) })).status).toBe(403);
  });

  it('refuses times that are not slots, too soon, too far, or full', async () => {
    const { admin, patient } = await setup();
    await everyDayAt('14:00', { capacity: 1 });
    const p = patient.agent;

    expect((await p.post('/api/appointments/requests').send({ start: instant(2, '15:00') })).body.error.code).toBe('SLOT_NOT_AVAILABLE');
    expect((await p.post('/api/appointments/requests').send({ start: instant(90, '14:00') })).body.error.code).toBe('TOO_FAR_AHEAD');
    await admin.agent.put('/api/settings').send({ minBookingNoticeHours: 168 });
    expect((await p.post('/api/appointments/requests').send({ start: instant(2, '14:00') })).body.error.code).toBe('TOO_LATE_TO_BOOK');
    await admin.agent.put('/api/settings').send({ minBookingNoticeHours: 0 });

    const other = await signedIn({ role: 'client' });
    expect((await other.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') })).status).toBe(201);
    const full = await p.post('/api/appointments/requests').send({ start: instant(2, '14:00') });
    expect(full.status).toBe(409);
    expect(full.body.error.code).toBe('SLOT_FULL');
  });

  it('prevents double booking of the same slot by one patient', async () => {
    const { patient } = await setup();
    await everyDayAt('14:00');
    await patient.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') });
    const again = await patient.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') });
    expect(again.body.error.code).toBe('ALREADY_BOOKED');
  });

  it('never overbooks when many patients race for the last seats', async () => {
    await everyDayAt('14:00', { capacity: 3 });
    const patients = await Promise.all(Array.from({ length: 8 }, () => signedIn({ role: 'client' })));
    const results = await Promise.all(
      patients.map((p) => p.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.error.code === 'SLOT_FULL')).toBe(true);
    expect(await Appointment.countDocuments({ holdsSeat: true })).toBe(3);
  });

  it('limits the number of open requests per patient', async () => {
    const { admin, patient } = await setup();
    await admin.agent.put('/api/settings').send({ maxPendingRequestsPerPatient: 2 });
    await everyDayAt('14:00');
    expect((await patient.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') })).status).toBe(201);
    expect((await patient.agent.post('/api/appointments/requests').send({ start: instant(3, '14:00') })).status).toBe(201);
    const third = await patient.agent.post('/api/appointments/requests').send({ start: instant(4, '14:00') });
    expect(third.body.error.code).toBe('TOO_MANY_PENDING_REQUESTS');
  });

  it('is only for patients', async () => {
    const { admin } = await setup();
    await everyDayAt('14:00');
    expect((await admin.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') })).status).toBe(403);
  });
});

describe('handling requests', () => {
  async function requested() {
    const ctx = await setup();
    await everyDayAt('14:00');
    const res = await ctx.patient.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') });
    return { ...ctx, id: res.body.appointment.id as string };
  }

  it('lists pending requests with patient names for the clinic', async () => {
    const { admin, patient } = await requested();
    const res = await admin.agent.get('/api/appointments/pending');
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].patient.lastName).toBe(patient.user.lastName);
  });

  it('approves a request and notifies the patient', async () => {
    const { admin, patient, id } = await requested();
    const res = await admin.agent.post(`/api/appointments/${id}/approve`);
    expect(res.body.appointment.status).toBe('confirmed');
    expect(await Notification.countDocuments({ recipient: patient.user._id, type: 'appointment.approved' })).toBe(1);
    expect((await admin.agent.post(`/api/appointments/${id}/approve`)).body.error.code).toBe('NOT_PENDING');
  });

  it('declines a request with a reason and frees the seat', async () => {
    const { admin, patient, id } = await requested();
    const res = await admin.agent.post(`/api/appointments/${id}/decline`).send({ reason: 'Créneau réservé' });
    expect(res.body.appointment).toMatchObject({ status: 'declined', decisionReason: 'Créneau réservé' });
    const slots = await patient.agent.get('/api/schedule/slots').query({ from: localDate(2), to: localDate(2) });
    expect(slots.body.slots[0].booked).toBe(0);
    const past = await patient.agent.get('/api/appointments/mine').query({ scope: 'past' });
    expect(past.body.items[0].status).toBe('declined');
  });

  it('requires appointments.write to decide', async () => {
    const { id } = await requested();
    const reader = await signedIn({ role: 'staff', permissions: ['appointments.read'] });
    expect((await reader.agent.post(`/api/appointments/${id}/approve`)).status).toBe(403);
    expect((await reader.agent.get('/api/appointments/pending')).status).toBe(200);
  });
});

describe('cancelling', () => {
  it('lets a patient cancel their own request but not someone else’s', async () => {
    const { admin, patient } = await setup();
    const other = await signedIn({ role: 'client' });
    await everyDayAt('14:00');
    const { body } = await patient.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') });
    expect((await other.agent.post(`/api/appointments/${body.appointment.id}/cancel`)).status).toBe(404);
    const res = await patient.agent.post(`/api/appointments/${body.appointment.id}/cancel`).send({});
    expect(res.body.appointment).toMatchObject({ status: 'cancelled', cancelledByPatient: true });
    expect(await Notification.countDocuments({ recipient: admin.user._id, type: 'appointment.cancelled_by_patient' })).toBe(1);
  });

  it('blocks late cancellation of a confirmed appointment by the patient', async () => {
    const { admin, patient } = await setup();
    await admin.agent.put('/api/settings').send({ minCancelNoticeHours: 72 });
    await everyDayAt('14:00');
    const { body } = await patient.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') });
    await admin.agent.post(`/api/appointments/${body.appointment.id}/approve`);
    const res = await patient.agent.post(`/api/appointments/${body.appointment.id}/cancel`).send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'TOO_LATE_TO_CANCEL', details: { hours: 72 } });
    // The clinic can still cancel.
    const byClinic = await admin.agent.post(`/api/appointments/${body.appointment.id}/cancel`).send({ reason: 'Absence' });
    expect(byClinic.body.appointment.status).toBe('cancelled');
    expect(await Notification.countDocuments({ recipient: patient.user._id, type: 'appointment.cancelled_by_clinic' })).toBe(1);
  });
});

describe('booking by staff', () => {
  it('books a patient directly into a slot, confirmed', async () => {
    const { admin, patient } = await setup();
    await everyDayAt('14:00');
    const res = await admin.agent.post('/api/appointments').send({ patientId: String(patient.user._id), start: instant(1, '14:00'), staffNote: 'Bilan' });
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({ status: 'confirmed', source: 'staff', staffNote: 'Bilan' });
    const mine = await patient.agent.get('/api/appointments/mine');
    expect(mine.body.items).toHaveLength(1);
    expect(mine.body.items[0].staffNote).toBeUndefined();
    expect(await Notification.countDocuments({ recipient: patient.user._id, type: 'appointment.booked' })).toBe(1);
  });

  it('can book outside the schedule when asked explicitly', async () => {
    const { admin, patient } = await setup();
    const start = instant(1, '19:30');
    expect((await admin.agent.post('/api/appointments').send({ patientId: String(patient.user._id), start })).body.error.code).toBe('SLOT_NOT_AVAILABLE');
    const res = await admin.agent.post('/api/appointments').send({ patientId: String(patient.user._id), start, outsideSchedule: true, durationMinutes: 30 });
    expect(res.status).toBe(201);
    expect(new Date(res.body.appointment.end).getTime() - new Date(start).getTime()).toBe(30 * 60000);
  });

  it('refuses to book staff accounts or unknown patients', async () => {
    const { admin } = await setup();
    await everyDayAt('14:00');
    const staff = await signedIn({ role: 'staff' });
    expect((await admin.agent.post('/api/appointments').send({ patientId: String(staff.user._id), start: instant(1, '14:00') })).status).toBe(404);
  });

  it('lists the calendar with names for staff with appointments.read', async () => {
    const { admin, patient } = await setup();
    await everyDayAt('14:00');
    await admin.agent.post('/api/appointments').send({ patientId: String(patient.user._id), start: instant(1, '14:00') });
    const res = await admin.agent.get('/api/appointments').query({ from: localDate(0), to: localDate(7), status: 'confirmed,requested' });
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].patient.firstName).toBe(patient.user.firstName);
    expect((await admin.agent.get('/api/appointments').query({ from: localDate(0), to: localDate(7), status: 'nope' })).status).toBe(400);
  });

  it('records the outcome only after the appointment started', async () => {
    const { admin, patient } = await setup();
    await everyDayAt('14:00');
    const { body } = await admin.agent.post('/api/appointments').send({ patientId: String(patient.user._id), start: instant(1, '14:00') });
    expect((await admin.agent.post(`/api/appointments/${body.appointment.id}/outcome`).send({ status: 'completed' })).body.error.code).toBe('NOT_STARTED_YET');
    await Appointment.updateOne({ _id: body.appointment.id }, { start: new Date(Date.now() - 3600_000), end: new Date() });
    const res = await admin.agent.post(`/api/appointments/${body.appointment.id}/outcome`).send({ status: 'no_show' });
    expect(res.body.appointment.status).toBe('no_show');
  });
});

describe('notifications', () => {
  it('lists, counts and marks notifications as read, only for their owner', async () => {
    const { admin, patient } = await setup();
    await everyDayAt('14:00');
    await patient.agent.post('/api/appointments/requests').send({ start: instant(2, '14:00') });

    const list = await admin.agent.get('/api/notifications');
    expect(list.body.unread).toBe(1);
    expect(list.body.items[0]).toMatchObject({ type: 'appointment.requested', data: { patientName: `${patient.user.firstName} ${patient.user.lastName}` } });
    const id = list.body.items[0].id;

    expect((await patient.agent.post(`/api/notifications/${id}/read`)).status).toBe(404);
    expect((await admin.agent.post(`/api/notifications/${id}/read`)).status).toBe(200);
    expect((await admin.agent.get('/api/notifications/unread-count')).body.unread).toBe(0);
    expect((await admin.agent.post('/api/notifications/read-all')).status).toBe(204);
  });
});

it('keeps a settings singleton', async () => {
  const { admin } = await setup();
  await Promise.all([admin.agent.get('/api/settings'), admin.agent.get('/api/settings'), admin.agent.get('/api/settings')]);
  expect(await ClinicSettings.countDocuments()).toBe(1);
});

it("allows a long range only for one patient's history", async () => {
  const { admin, patient } = await setup();
  const long = 'from=2025-01-01&to=2026-12-31';
  expect((await admin.agent.get(`/api/appointments?${long}`)).body.error.code).toBe('RANGE_TOO_LARGE');
  expect((await admin.agent.get(`/api/appointments?${long}&patientId=${patient.user._id}`)).status).toBe(200);
});
