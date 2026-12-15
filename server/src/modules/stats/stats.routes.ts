import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { hasPermission } from '../../config/permissions.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { Appointment } from '../../models/Appointment.js';
import { getClinicSettings } from '../../models/ClinicSettings.js';
import { ContentPage } from '../../models/ContentPage.js';
import { Invoice } from '../../models/Invoice.js';
import { TreatmentPlan } from '../../models/TreatmentPlan.js';
import { TreatmentSession } from '../../models/TreatmentSession.js';
import { User, type UserDocument } from '../../models/User.js';
import { computeSlots } from '../schedule/schedule.service.js';

/**
 * Figures for the clinic dashboard. Each section is only computed and
 * returned when the viewer holds the permission that guards the same data
 * elsewhere in the API, so the dashboard never reveals more than the pages do.
 */
export const statsRouter = Router();
statsRouter.use(authenticate, requireRole('admin', 'staff'));

const overviewQuery = z.object({
  months: z.coerce.number().int().refine((n) => [3, 6, 12].includes(n), 'INVALID').default(6),
});

/** Months as 'YYYY-MM', oldest first, ending with the current month in the clinic's time zone. */
export function monthKeys(now: DateTime, count: number): string[] {
  const first = now.startOf('month').minus({ months: count - 1 });
  return Array.from({ length: count }, (_, i) => first.plus({ months: i }).toFormat('yyyy-MM'));
}

/** Turns aggregation rows keyed by month into one value per month, with zeros where nothing happened. */
function series<T extends { _id: string }>(keys: string[], rows: T[], pick: (row: T) => number): number[] {
  const byMonth = new Map(rows.map((r) => [r._id, pick(r)]));
  return keys.map((k) => byMonth.get(k) ?? 0);
}

/** Fill rate of a local week: seats used against seats offered by the schedule. */
async function weekLoad(weekStart: DateTime) {
  const from = weekStart.toISODate()!;
  const to = weekStart.plus({ days: 6 }).toISODate()!;
  const { slots } = await computeSlots(from, to);
  const capacity = slots.reduce((sum, s) => sum + s.capacity, 0);
  const booked = await Appointment.countDocuments({
    status: { $in: ['requested', 'confirmed', 'completed', 'no_show'] },
    start: { $gte: weekStart.toJSDate(), $lt: weekStart.plus({ weeks: 1 }).toJSDate() },
  });
  return { from, to, capacity, booked, slots: slots.length };
}

async function appointmentsSection(now: DateTime, keys: string[], since: DateTime, tz: string) {
  const dayStart = now.startOf('day');
  const [today, pendingRequests, monthly, thisWeek, nextWeek] = await Promise.all([
    Appointment.find({
      start: { $gte: dayStart.toJSDate(), $lt: dayStart.plus({ days: 1 }).toJSDate() },
      status: { $in: ['requested', 'confirmed', 'completed', 'no_show'] },
    })
      .sort({ start: 1 })
      .limit(100)
      .populate('patient', 'firstName lastName')
      .select('start end status patient'),
    Appointment.countDocuments({ status: 'requested', start: { $gte: now.toJSDate() } }),
    Appointment.aggregate<{ _id: string; completed: number; noShow: number; cancelled: number }>([
      { $match: { start: { $gte: since.toJSDate(), $lt: now.endOf('month').toJSDate() }, status: { $in: ['completed', 'no_show', 'cancelled'] } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$start', timezone: tz } },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          noShow: { $sum: { $cond: [{ $eq: ['$status', 'no_show'] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        },
      },
    ]),
    weekLoad(now.startOf('week')),
    weekLoad(now.startOf('week').plus({ weeks: 1 })),
  ]);
  return {
    today: today.map((a) => {
      const p = a.patient as unknown as { _id: unknown; firstName: string; lastName: string } | null;
      return {
        id: String(a._id),
        start: a.start,
        end: a.end,
        status: a.status,
        patient: p ? { id: String(p._id), firstName: p.firstName, lastName: p.lastName } : null,
      };
    }),
    pendingRequests,
    thisWeek,
    nextWeek,
    monthly: {
      completed: series(keys, monthly, (r) => r.completed),
      noShow: series(keys, monthly, (r) => r.noShow),
      cancelled: series(keys, monthly, (r) => r.cancelled),
    },
  };
}

async function billingSection(now: DateTime, keys: string[], since: DateTime) {
  // Bill and payment dates are calendar days stored at midnight UTC.
  const sinceDay = new Date(since.toISODate()!);
  const today = new Date(now.toISODate()!);
  const open = { status: { $in: ['unpaid', 'partially_paid'] }, balance: { $gt: 0 } };
  const [billed, received, outstanding, overdue, topDebtors, unbilledSessions] = await Promise.all([
    Invoice.aggregate<{ _id: string; total: number }>([
      { $match: { status: { $ne: 'cancelled' }, issueDate: { $gte: sinceDay } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$issueDate' } }, total: { $sum: '$total' } } },
    ]),
    Invoice.aggregate<{ _id: string; total: number }>([
      { $match: { status: { $ne: 'cancelled' }, 'payments.date': { $gte: sinceDay } } },
      { $unwind: '$payments' },
      { $match: { 'payments.date': { $gte: sinceDay } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$payments.date' } }, total: { $sum: '$payments.amount' } } },
    ]),
    Invoice.aggregate<{ _id: null; amount: number; count: number }>([
      { $match: open },
      { $group: { _id: null, amount: { $sum: '$balance' }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate<{ _id: null; amount: number; count: number }>([
      { $match: { ...open, dueDate: { $lt: today } } },
      { $group: { _id: null, amount: { $sum: '$balance' }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate<{ _id: unknown; balance: number; invoices: number; user: { firstName: string; lastName: string }[] }>([
      { $match: open },
      { $group: { _id: '$patient', balance: { $sum: '$balance' }, invoices: { $sum: 1 } } },
      { $sort: { balance: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user', pipeline: [{ $project: { firstName: 1, lastName: 1 } }] } },
    ]),
    TreatmentSession.countDocuments({ invoice: { $exists: false } }),
  ]);
  return {
    monthly: {
      billed: series(keys, billed, (r) => r.total),
      received: series(keys, received, (r) => r.total),
    },
    outstanding: { amount: outstanding[0]?.amount ?? 0, count: outstanding[0]?.count ?? 0 },
    overdue: { amount: overdue[0]?.amount ?? 0, count: overdue[0]?.count ?? 0 },
    topDebtors: topDebtors.map((d) => ({
      patient: { id: String(d._id), firstName: d.user[0]?.firstName ?? '', lastName: d.user[0]?.lastName ?? '' },
      balance: d.balance,
      invoices: d.invoices,
    })),
    unbilledSessions,
  };
}

async function patientsSection(keys: string[], since: DateTime, tz: string) {
  const [active, newPatients] = await Promise.all([
    User.countDocuments({ role: 'client', isActive: true }),
    User.aggregate<{ _id: string; n: number }>([
      { $match: { role: 'client', createdAt: { $gte: since.toJSDate() } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: tz } }, n: { $sum: 1 } } },
    ]),
  ]);
  return { active, monthlyNew: series(keys, newPatients, (r) => r.n) };
}

async function treatmentSection(keys: string[], since: DateTime, tz: string) {
  const [activePlans, sessions, conditions] = await Promise.all([
    TreatmentPlan.countDocuments({ status: 'active' }),
    TreatmentSession.aggregate<{ _id: string; n: number; painDrop: number | null }>([
      { $match: { date: { $gte: since.toJSDate() } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: tz } },
          n: { $sum: 1 },
          // Only sessions with both scores count towards the average.
          painDrop: {
            $avg: {
              $cond: [
                { $and: [{ $isNumber: '$painBefore' }, { $isNumber: '$painAfter' }] },
                { $subtract: ['$painBefore', '$painAfter'] },
                '$$REMOVE',
              ],
            },
          },
        },
      },
    ]),
    TreatmentPlan.aggregate<{ _id: string; n: number }>([
      { $match: { status: 'active' } },
      { $group: { _id: { $ifNull: ['$injuryKey', ''] }, n: { $sum: 1 } } },
      { $sort: { n: -1, _id: 1 } },
      { $limit: 6 },
    ]),
  ]);
  const painByMonth = new Map(sessions.map((r) => [r._id, r.painDrop]));
  // Plans link to a condition page by its slug; its title names the group in each language.
  const pages = await ContentPage.find({ kind: 'condition', slug: { $in: conditions.map((c) => c._id).filter(Boolean) } })
    .select('slug text.fr.title text.ar.title text.en.title')
    .lean();
  const titles = new Map(pages.map((p) => [p.slug, { fr: p.text.fr.title, ar: p.text.ar?.title, en: p.text.en?.title }]));
  return {
    activePlans,
    monthlySessions: series(keys, sessions, (r) => r.n),
    monthlyPainDrop: keys.map((k) => {
      const v = painByMonth.get(k);
      return v === undefined || v === null ? null : Math.round(v * 10) / 10;
    }),
    byInjury: conditions.map((c) => ({ injuryKey: c._id || null, title: titles.get(c._id) ?? null, plans: c.n })),
  };
}

statsRouter.get('/overview', validate({ query: overviewQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof overviewQuery }>(req);
  const user = req.user as UserDocument;
  const { timezone: tz } = await getClinicSettings();
  const now = DateTime.now().setZone(tz);
  const keys = monthKeys(now, query.months);
  const since = now.startOf('month').minus({ months: query.months - 1 });

  const [appointments, billing, patients, treatment] = await Promise.all([
    hasPermission(user, 'appointments.read') ? appointmentsSection(now, keys, since, tz) : undefined,
    hasPermission(user, 'billing.read') ? billingSection(now, keys, since) : undefined,
    hasPermission(user, 'patients.read') ? patientsSection(keys, since, tz) : undefined,
    hasPermission(user, 'sessions.read') ? treatmentSection(keys, since, tz) : undefined,
  ]);

  res.set('Cache-Control', 'no-store');
  res.json({ timezone: tz, generatedAt: now.toISO(), months: keys, appointments, billing, patients, treatment });
});
