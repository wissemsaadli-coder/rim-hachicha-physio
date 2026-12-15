import { DateTime } from 'luxon';
import type { Types } from 'mongoose';
import { Appointment } from '../../models/Appointment.js';
import { AuditLog } from '../../models/AuditLog.js';
import { AvailabilityRule } from '../../models/AvailabilityRule.js';
import { Invoice } from '../../models/Invoice.js';
import { TreatmentPlan } from '../../models/TreatmentPlan.js';
import { TreatmentSession } from '../../models/TreatmentSession.js';
import { User } from '../../models/User.js';

interface Entry {
  action: string;
  actor?: Types.ObjectId;
  patient?: Types.ObjectId;
  targetType?: string;
  targetId?: Types.ObjectId;
  metadata?: Record<string, unknown>;
  ip?: string;
  createdAt: Date;
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/**
 * Rebuilds the activity log the clinic would have written while the demo history
 * happened, from the data already seeded, so the log matches what the screens show.
 */
export async function seedActivityLog({ now, timezone, rng }: { now: Date; timezone: string; rng: { int(a: number, b: number): number; chance(p: number): boolean } }) {
  const entries: Entry[] = [];
  const at = (d: Date) => new Date(Math.min(d.getTime(), now.getTime() - 60_000));
  const ip = () => `197.${rng.int(0, 31)}.${rng.int(0, 255)}.${rng.int(1, 254)}`;

  const [team, patients, rules, appointments, plans, sessions, invoices] = await Promise.all([
    User.find({ role: { $in: ['admin', 'staff'] } }).lean(),
    User.find({ role: 'client' }).lean(),
    AvailabilityRule.find().lean(),
    Appointment.find().lean(),
    TreatmentPlan.find().lean(),
    TreatmentSession.find().lean(),
    Invoice.find().lean(),
  ]);
  const admin = team.find((u) => u.role === 'admin')!;
  const earliest = Math.min(...patients.map((p) => p.createdAt.getTime()), now.getTime());

  for (const r of rules) {
    entries.push({ action: 'schedule.rule_created', actor: r.createdBy, targetType: 'AvailabilityRule', targetId: r._id, createdAt: new Date(earliest - 7 * DAY) });
  }

  for (const p of patients) {
    entries.push({ action: 'user.created', actor: p.createdBy, patient: p._id, targetType: 'User', targetId: p._id, metadata: { role: 'client' }, createdAt: p.createdAt });
    if (!p.isActive) entries.push({ action: 'user.deactivated', actor: admin._id, patient: p._id, targetType: 'User', targetId: p._id, metadata: { fields: ['isActive'] }, createdAt: at(new Date(now.getTime() - 20 * DAY)) });
  }

  for (const a of appointments) {
    const target = { patient: a.patient, targetType: 'Appointment', targetId: a._id };
    if (a.source === 'patient_request') {
      const requested = a.decidedAt ? new Date(a.decidedAt.getTime() - rng.int(2, 20) * HOUR) : new Date(a.start.getTime() - 5 * DAY);
      entries.push({ action: 'appointment.requested', actor: a.patient, ...target, createdAt: at(requested) });
      if (a.decidedBy && a.decidedAt) entries.push({ action: a.status === 'declined' ? 'appointment.declined' : 'appointment.approved', actor: a.decidedBy, ...target, createdAt: at(a.decidedAt) });
    } else {
      entries.push({ action: 'appointment.booked', actor: a.createdBy, ...target, createdAt: at(new Date(a.start.getTime() - rng.int(2, 10) * DAY)) });
    }
    if (a.status === 'cancelled' && a.cancelledAt) entries.push({ action: 'appointment.cancelled', actor: a.cancelledBy, ...target, createdAt: at(a.cancelledAt) });
    if (a.status === 'completed' || a.status === 'no_show') entries.push({ action: `appointment.${a.status}`, actor: admin._id, ...target, createdAt: at(new Date(a.end.getTime() + 10 * 60_000)) });
  }

  for (const p of plans) {
    entries.push({ action: 'plan.created', actor: p.createdBy, patient: p.patient, targetType: 'TreatmentPlan', targetId: p._id, createdAt: at(new Date(p.startDate.getTime() + 11 * HOUR)) });
  }
  for (const s of sessions) {
    entries.push({ action: 'session.created', actor: s.createdBy, patient: s.patient, targetType: 'TreatmentSession', targetId: s._id, createdAt: at(new Date(s.date.getTime() + 70 * 60_000)) });
  }

  for (const inv of invoices) {
    const target = { patient: inv.patient, targetType: 'Invoice', targetId: inv._id };
    // Bills are dated by day; they were written in the late morning.
    entries.push({ action: 'invoice.created', actor: inv.createdBy, ...target, metadata: { number: inv.number, total: inv.total }, createdAt: at(new Date(inv.issueDate.getTime() + 10 * HOUR)) });
    if (inv.status === 'cancelled') entries.push({ action: 'invoice.cancelled', actor: admin._id, ...target, createdAt: at(new Date(inv.issueDate.getTime() + 10.5 * HOUR)) });
    for (const pay of inv.payments) {
      entries.push({ action: 'invoice.payment_added', actor: pay.recordedBy, ...target, metadata: { amount: pay.amount, method: pay.method }, createdAt: at(new Date(pay.date.getTime() + rng.int(1, 6) * HOUR)) });
    }
  }

  // The team signs in on working mornings; patients now and then.
  const today = DateTime.fromJSDate(now, { zone: timezone }).startOf('day');
  for (let d = 30; d >= 0; d--) {
    const day = today.minus({ days: d });
    if (day.weekday === 7) continue;
    for (const u of team) {
      if (u.role === 'staff' && rng.chance(0.15)) continue;
      entries.push({ action: 'auth.login', actor: u._id, ip: ip(), createdAt: at(day.set({ hour: 7, minute: rng.int(30, 59) }).toJSDate()) });
    }
  }
  for (const p of patients.filter((x) => x.isActive)) {
    for (let i = rng.int(1, 4); i > 0; i--) {
      entries.push({ action: 'auth.login', actor: p._id, patient: p._id, ip: ip(), createdAt: at(new Date(now.getTime() - rng.int(1, 40) * DAY - rng.int(0, 12) * HOUR)) });
    }
  }
  // One patient forgot their password and got locked out for a while.
  const forgetful = patients.find((p) => p.isActive && p.email);
  if (forgetful) {
    entries.push({ action: 'auth.account_locked', actor: forgetful._id, patient: forgetful._id, targetType: 'User', targetId: forgetful._id, ip: ip(), createdAt: at(new Date(now.getTime() - 9 * DAY)) });
  }

  // Raw insert keeps each entry's own date.
  const docs = entries.filter((e) => e.createdAt.getTime() <= now.getTime()).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  if (docs.length) await AuditLog.collection.insertMany(docs);
  return docs.length;
}
