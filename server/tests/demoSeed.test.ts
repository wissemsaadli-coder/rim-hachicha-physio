import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { DEMO_ACCOUNTS } from '../src/config/demo.js';
import { ClinicSettings } from '../src/models/ClinicSettings.js';
import { Appointment } from '../src/models/Appointment.js';
import { Invoice } from '../src/models/Invoice.js';
import { Notification } from '../src/models/Notification.js';
import { TreatmentPlan } from '../src/models/TreatmentPlan.js';
import { TreatmentSession } from '../src/models/TreatmentSession.js';
import { User } from '../src/models/User.js';
import { findSlot } from '../src/modules/schedule/schedule.service.js';
import { DEMO_PASSWORD } from '../src/scripts/demo/demoData.js';
import { seedDemo } from '../src/scripts/demo/demoSeeder.js';
import { loginAs } from './helpers.js';

describe('demo seed', () => {
  it('builds a consistent clinic that the app accepts', async () => {
    const now = new Date('2026-12-15T10:30:00Z');
    const summary = await seedDemo({ now });
    expect(summary.patients).toBeGreaterThan(15);
    expect(summary.sessions).toBeGreaterThan(100);
    expect(summary.appointments.requested).toBeGreaterThanOrEqual(2);
    expect(summary.appointments.confirmed).toBeGreaterThan(5);

    // Never more people in a slot than it takes, and every booking is on a real slot.
    const groups = await Appointment.aggregate<{ _id: Date; n: number }>([{ $match: { holdsSeat: true } }, { $group: { _id: '$start', n: { $sum: 1 } } }]);
    for (const g of groups) {
      const slot = await findSlot(g._id);
      expect(slot, `slot at ${g._id.toISOString()}`).toBeDefined();
      expect(g.n).toBeLessThanOrEqual(slot!.capacity);
    }
    expect(groups.some((g) => g.n === 3)).toBe(true);

    // Every completed appointment of a patient with a plan has its session, and sessions are in the past.
    const sessions = await TreatmentSession.find();
    const bySession = new Set(sessions.map((s) => String(s.appointment)));
    const completed = await Appointment.find({ status: 'completed' });
    const withPlan = new Set((await TreatmentPlan.find()).map((p) => String(p.patient)));
    for (const a of completed) if (withPlan.has(String(a.patient))) expect(bySession.has(String(a._id))).toBe(true);
    expect(sessions.every((s) => s.date.getTime() < now.getTime())).toBe(true);

    // Bills: sequential numbers, totals derived from lines, sessions billed once, payments never above total.
    const invoices = await Invoice.find().sort({ number: 1 });
    expect(invoices.map((i) => i.number)).toEqual(invoices.map((_, n) => `2026-${String(n + 1).padStart(4, '0')}`));
    const billed = new Map<string, number>();
    for (const inv of invoices) {
      expect(inv.total).toBe(inv.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0));
      expect(inv.paid).toBeLessThanOrEqual(inv.total);
      if (inv.status === 'cancelled') continue;
      for (const i of inv.items) if (i.session) billed.set(String(i.session), (billed.get(String(i.session)) ?? 0) + 1);
    }
    expect([...billed.values()].every((n) => n === 1)).toBe(true);
    for (const s of sessions) if (s.invoice) expect(billed.has(String(s._id))).toBe(true);
    expect(new Set(invoices.map((i) => i.status))).toEqual(new Set(['paid', 'partially_paid', 'unpaid', 'cancelled']));

    // Some sessions are left to bill, and some past appointments still need their notes.
    expect(sessions.some((s) => !s.invoice)).toBe(true);
    expect(await Appointment.countDocuments({ status: 'confirmed', start: { $lt: now } })).toBeGreaterThan(0);

    // The team has unread booking requests.
    const admin = await User.findOne({ role: 'admin' });
    expect(await Notification.countDocuments({ recipient: admin!._id, type: 'appointment.requested', readAt: { $exists: false } })).toBe(summary.appointments.requested);

    // Every account offered on the sign-in page exists.
    expect(await User.countDocuments({ email: { $in: DEMO_ACCOUNTS.map((a) => a.email) }, isActive: true })).toBe(DEMO_ACCOUNTS.length);
    expect((await ClinicSettings.findOne())!.isDemo).toBe(true);

    // Demo accounts sign in with the documented password, a deactivated one cannot.
    const patient = await loginAs('+21698765432', DEMO_PASSWORD);
    const mine = await patient.get('/api/treatment/me');
    expect(mine.status).toBe(200);
    await expect(loginAs('bilel.hammami@example.com', DEMO_PASSWORD)).rejects.toThrow();
    expect(DateTime.fromJSDate(now).isValid).toBe(true);
  }, 60_000);
});
