import { Router } from 'express';
import { DateTime } from 'luxon';
import type { QueryFilter } from 'mongoose';
import { z } from 'zod';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { AuditLog, type IAuditLog } from '../../models/AuditLog.js';
import { getClinicSettings } from '../../models/ClinicSettings.js';
import { User } from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';
import { objectId, paginationSchema } from '../../utils/validation.js';

/** The activity log: who did what, and when. Read-only, behind `audit.read`. */
export const auditRouter = Router();
auditRouter.use(authenticate, requirePermission('audit.read'));

/** Groups of actions, matched on the action's prefix. */
export const AUDIT_CATEGORIES = {
  auth: /^auth\./,
  appointments: /^appointment\./,
  treatment: /^(plan|session)\./,
  billing: /^invoice\./,
  accounts: /^user\./,
  schedule: /^(schedule|settings)\./,
  website: /^(content|media)\./,
} as const;
type Category = keyof typeof AUDIT_CATEGORIES;

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'INVALID_DATE');

const listQuery = paginationSchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  category: z.enum(Object.keys(AUDIT_CATEGORIES) as [Category, ...Category[]]).optional(),
  actor: objectId.optional(),
  patient: objectId.optional(),
  from: localDate.optional(),
  to: localDate.optional(),
});

type PersonRef = { _id: unknown; firstName: string; lastName: string; role: string } | null | undefined;
const person = (p: PersonRef) => (p ? { id: String(p._id), firstName: p.firstName, lastName: p.lastName, role: p.role } : null);

auditRouter.get('/', validate({ query: listQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof listQuery }>(req);
  const filter: QueryFilter<IAuditLog> = {};
  if (query.category) filter.action = AUDIT_CATEGORIES[query.category];
  if (query.actor) filter.actor = query.actor;
  // A patient's history includes what they did themselves, such as signing in.
  if (query.patient) filter.$or = [{ patient: query.patient }, { actor: query.patient }];

  if (query.from || query.to) {
    const { timezone } = await getClinicSettings();
    const from = query.from ? DateTime.fromISO(query.from, { zone: timezone }) : undefined;
    const to = query.to ? DateTime.fromISO(query.to, { zone: timezone }).plus({ days: 1 }) : undefined;
    if ((from && !from.isValid) || (to && !to.isValid)) throw AppError.badRequest('INVALID_DATE');
    if (from && to && to <= from) throw AppError.badRequest('INVALID_RANGE');
    filter.createdAt = { ...(from ? { $gte: from.toJSDate() } : {}), ...(to ? { $lt: to.toJSDate() } : {}) };
  }

  const [rows, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .populate('actor', 'firstName lastName role')
      .populate('patient', 'firstName lastName role')
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  res.set('Cache-Control', 'no-store');
  res.json({
    items: rows.map((r) => ({
      id: String(r._id),
      action: r.action,
      createdAt: r.createdAt,
      actor: person(r.actor as unknown as PersonRef),
      patient: person(r.patient as unknown as PersonRef),
      targetType: r.targetType ?? null,
      targetId: r.targetId ? String(r.targetId) : null,
      metadata: r.metadata ?? {},
      ip: r.ip ?? null,
    })),
    total,
    page: query.page,
    limit: query.limit,
    pages: Math.ceil(total / query.limit),
  });
});

/** People who can appear as the author of a clinic-side action, for the filter. */
auditRouter.get('/actors', async (_req, res) => {
  const users = await User.find({ role: { $in: ['admin', 'staff'] } })
    .sort({ role: 1, firstName: 1, lastName: 1 })
    .select('firstName lastName role')
    .limit(200)
    .lean();
  res.json({ items: users.map((u) => person(u as unknown as PersonRef)) });
});
