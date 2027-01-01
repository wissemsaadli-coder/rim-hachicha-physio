import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { Appointment, type AppointmentStatus } from '../src/models/Appointment.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { monthKeys } from '../src/modules/stats/stats.routes.js';
import { createUser, signedIn } from './helpers.js';

const TZ = 'Africa/Tunis';
const now = () => DateTime.now().setZone(TZ);

async function appointment(patient: string, createdBy: string, start: DateTime, status: AppointmentStatus) {
  return Appointment.create({
    patient,
    start: start.toJSDate(),
    end: start.plus({ hours: 1 }).toJSDate(),
    status,
    source: 'staff',
    createdBy,
  });
}

describe('monthKeys', () => {
  it('lists months oldest first, across a year boundary', () => {
    expect(monthKeys(DateTime.fromISO('2027-02-10', { zone: TZ }), 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
});

describe('dashboard statistics', () => {
  it('is for the clinic only', async () => {
    const patient = await signedIn({ role: 'client' });
    expect((await patient.agent.get('/api/stats/overview')).status).toBe(403);
    const admin = await signedIn({ role: 'admin' });
    expect((await admin.agent.get('/api/stats/overview?months=5')).status).toBe(400);
  });

  it('only returns the sections the viewer is allowed to see', async () => {
    const billingOnly = await signedIn({ role: 'staff', permissions: ['billing.read'] });
    const res = await billingOnly.agent.get('/api/stats/overview');
    expect(res.status).toBe(200);
    expect(res.body.billing).toBeDefined();
    expect(res.body.appointments).toBeUndefined();
    expect(res.body.patients).toBeUndefined();
    expect(res.body.treatment).toBeUndefined();

    const agendaOnly = await signedIn({ role: 'staff', permissions: ['appointments.read'] });
    const res2 = await agendaOnly.agent.get('/api/stats/overview');
    expect(res2.body.appointments).toBeDefined();
    expect(res2.body.billing).toBeUndefined();
  });

  it('counts appointments, fill rate and today’s list', async () => {
    const admin = await signedIn({ role: 'admin' });
    const amira = await createUser({ role: 'client', firstName: 'Amira', lastName: 'Ben Ali' });
    const pid = String(amira._id);
    const aid = String(admin.user._id);
    const t = now();

    // Schedule: every day at 14:00, 3 seats (the default).
    const rule = await admin.agent.post('/api/schedule/rules').send({ weekdays: [1, 2, 3, 4, 5, 6, 7], startTime: '14:00' });
    expect(rule.status).toBe(201);

    const todayAt = t.startOf('day').set({ hour: 14 });
    await appointment(pid, aid, todayAt, 'confirmed');
    // Two other days of this month: on the 1st or the 2nd, one of them would be today.
    const [day1, day2] = [1, 2, 3].filter((d) => d !== t.day);
    await appointment(pid, aid, t.startOf('month').set({ day: day1, hour: 9 }), 'completed');
    await appointment(pid, aid, t.startOf('month').set({ day: day2, hour: 9 }), 'no_show');
    await appointment(pid, aid, t.startOf('month').minus({ months: 1 }).plus({ hours: 9 }), 'completed');
    await appointment(pid, aid, t.plus({ days: 2 }).startOf('day').set({ hour: 14 }), 'requested');
    await appointment(pid, aid, t.plus({ days: 3 }).startOf('day').set({ hour: 14 }), 'cancelled');

    const res = await admin.agent.get('/api/stats/overview?months=3');
    expect(res.status).toBe(200);
    const { appointments, months } = res.body;
    expect(months).toHaveLength(3);
    expect(months[2]).toBe(t.toFormat('yyyy-MM'));

    expect(appointments.today).toHaveLength(1);
    expect(appointments.today[0]).toMatchObject({ status: 'confirmed', patient: { firstName: 'Amira', lastName: 'Ben Ali' } });
    expect(appointments.pendingRequests).toBe(1);
    expect(appointments.monthly.completed[2]).toBeGreaterThanOrEqual(1);
    expect(appointments.monthly.completed[1]).toBe(1);
    expect(appointments.monthly.noShow[2]).toBe(1);
    // A week of daily 14:00 slots offers 7 × 3 seats.
    expect(appointments.thisWeek.capacity).toBe(21);
    expect(appointments.thisWeek.slots).toBe(7);
    expect(appointments.thisWeek.booked).toBeGreaterThanOrEqual(1);
    expect(appointments.nextWeek.capacity).toBe(21);
  });

  it('sums billing per month, what is owed and who owes the most', async () => {
    const admin = await signedIn({ role: 'admin' });
    const a = await createUser({ role: 'client', firstName: 'Karim', lastName: 'Saidi' });
    const b = await createUser({ role: 'client', firstName: 'Lina', lastName: 'Mansour' });
    const t = now();
    const today = t.toISODate();
    const lastMonth = t.minus({ months: 1 }).startOf('month').toISODate();

    const inv1 = await admin.agent.post('/api/invoices').send({
      patientId: String(a._id),
      issueDate: today,
      items: [{ description: 'Séance', quantity: 4, unitPrice: 35000 }],
    });
    expect(inv1.status).toBe(201);
    await admin.agent.post(`/api/invoices/${inv1.body.invoice.id}/payments`).send({ amount: 50000, method: 'cash', date: today });

    const inv2 = await admin.agent.post('/api/invoices').send({
      patientId: String(b._id),
      issueDate: lastMonth,
      dueDate: lastMonth,
      items: [{ description: 'Bilan', quantity: 1, unitPrice: 40000 }],
    });
    expect(inv2.status).toBe(201);

    const cancelled = await admin.agent.post('/api/invoices').send({ patientId: String(b._id), issueDate: today, items: [{ description: 'X', quantity: 1, unitPrice: 99000 }] });
    await admin.agent.post(`/api/invoices/${cancelled.body.invoice.id}/cancel`).send({ reason: 'Erreur' });

    await admin.agent.post('/api/treatment/sessions').send({ patientId: String(a._id), date: today, durationMinutes: 60 });

    const res = await admin.agent.get('/api/stats/overview?months=3');
    const { billing } = res.body;
    expect(billing.monthly.billed).toEqual([0, 40000, 140000]);
    expect(billing.monthly.received).toEqual([0, 0, 50000]);
    expect(billing.outstanding).toEqual({ amount: 130000, count: 2 });
    expect(billing.overdue).toEqual({ amount: 40000, count: 1 });
    expect(billing.topDebtors[0]).toMatchObject({ balance: 90000, invoices: 1, patient: { firstName: 'Karim' } });
    expect(billing.topDebtors[1]).toMatchObject({ balance: 40000, patient: { firstName: 'Lina' } });
    expect(billing.unbilledSessions).toBe(1);
  });

  it('reports patients, sessions and average pain relief', async () => {
    const admin = await signedIn({ role: 'admin' });
    const p = await createUser({ role: 'client' });
    await createUser({ role: 'client', isActive: false });
    const today = now().toISODate();
    const plan = await admin.agent.post('/api/treatment/plans').send({ patientId: String(p._id), title: 'LCA', injuryKey: 'acl', startDate: today });
    expect(plan.status).toBe(201);
    await admin.agent.post('/api/treatment/plans').send({ patientId: String(p._id), title: 'Dos', startDate: today });
    await admin.agent.post('/api/treatment/sessions').send({ patientId: String(p._id), date: today, durationMinutes: 60, painBefore: 7, painAfter: 4 });
    await admin.agent.post('/api/treatment/sessions').send({ patientId: String(p._id), date: today, durationMinutes: 60, painBefore: 5, painAfter: 4 });
    await admin.agent.post('/api/treatment/sessions').send({ patientId: String(p._id), date: today, durationMinutes: 60 });

    const { body } = await admin.agent.get('/api/stats/overview?months=3');
    expect(body.patients.active).toBe(1);
    expect(body.patients.monthlyNew[2]).toBe(2);
    expect(body.treatment.activePlans).toBe(2);
    expect(body.treatment.monthlySessions).toEqual([0, 0, 3]);
    expect(body.treatment.monthlyPainDrop).toEqual([null, null, 2]);
    expect(body.treatment.byInjury).toEqual(expect.arrayContaining([{ injuryKey: 'acl', title: null, plans: 1 }, { injuryKey: null, title: null, plans: 1 }]));
  });
});

describe('activity log', () => {
  it('needs the audit permission', async () => {
    const staff = await signedIn({ role: 'staff', permissions: ['patients.read'] });
    expect((await staff.agent.get('/api/audit')).status).toBe(403);
    const auditor = await signedIn({ role: 'staff', permissions: ['audit.read'] });
    expect((await auditor.agent.get('/api/audit')).status).toBe(200);
    const patient = await signedIn({ role: 'client' });
    expect((await patient.agent.get('/api/audit')).status).toBe(403);
  });

  it('lists who did what, newest first, with filters', async () => {
    const admin = await signedIn({ role: 'admin', firstName: 'Hela', lastName: 'Karoui' });
    const created = await admin.agent.post('/api/users').send({ role: 'client', firstName: 'Sami', lastName: 'Trabelsi', email: 'sami@example.com' });
    expect(created.status).toBe(201);
    const sami = created.body.user.id as string;
    const other = await createUser({ role: 'client' });
    const inv = await admin.agent.post('/api/invoices').send({ patientId: sami, items: [{ description: 'Séance', quantity: 1, unitPrice: 35000 }] });
    await admin.agent.post('/api/invoices').send({ patientId: String(other._id), items: [{ description: 'Séance', quantity: 1, unitPrice: 35000 }] });

    const all = await admin.agent.get('/api/audit');
    expect(all.status).toBe(200);
    expect(all.body.items[0]).toMatchObject({ action: 'invoice.created', actor: { firstName: 'Hela', role: 'admin' } });
    expect(all.body.total).toBeGreaterThanOrEqual(4); // logins, account, two bills

    const billing = await admin.agent.get('/api/audit?category=billing');
    expect(billing.body.items.map((i: { action: string }) => i.action)).toEqual(['invoice.created', 'invoice.created']);

    const forSami = await admin.agent.get(`/api/audit?patient=${sami}`);
    expect(forSami.body.items.map((i: { action: string }) => i.action)).toEqual(['invoice.created', 'user.created']);
    expect(forSami.body.items[0]).toMatchObject({ patient: { firstName: 'Sami' }, targetId: inv.body.invoice.id, metadata: { number: inv.body.invoice.number } });

    const byActor = await admin.agent.get(`/api/audit?actor=${String(other._id)}`);
    expect(byActor.body.total).toBe(0);

    // Dates are days in the clinic's time zone.
    await AuditLog.create({ action: 'auth.login', actor: admin.user._id, createdAt: new Date('2026-03-10T23:30:00Z') });
    const day = await admin.agent.get('/api/audit?from=2026-03-11&to=2026-03-11');
    expect(day.body.total).toBe(1);
    const before = await admin.agent.get('/api/audit?from=2026-03-10&to=2026-03-10');
    expect(before.body.total).toBe(0);
    expect((await admin.agent.get('/api/audit?from=2026-03-12&to=2026-03-11')).status).toBe(400);
    expect((await admin.agent.get('/api/audit?category=nope')).status).toBe(400);
  });

  it('lists the team for the author filter', async () => {
    const admin = await signedIn({ role: 'admin' });
    await createUser({ role: 'staff', firstName: 'Sonia' });
    await createUser({ role: 'client' });
    const res = await admin.agent.get('/api/audit/actors');
    expect(res.body.items.map((u: { role: string }) => u.role).sort()).toEqual(['admin', 'staff']);
  });
});
