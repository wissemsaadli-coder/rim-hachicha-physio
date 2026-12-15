import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { AvailabilityRule, DATE_RE, TIME_RE } from '../../models/AvailabilityRule.js';
import { EXCEPTION_KINDS, ScheduleException } from '../../models/ScheduleException.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { objectId } from '../../utils/validation.js';
import { slotsWithAvailability } from './schedule.service.js';
import { realtime } from '../../realtime/realtime.js';

export const scheduleRouter = Router();
scheduleRouter.use(authenticate);

const time = z.string().regex(TIME_RE, 'INVALID_TIME');
const date = z.string().regex(DATE_RE, 'INVALID_DATE');
const idParams = z.object({ id: objectId });
const capacity = z.number().int().min(1).max(20);
const duration = z.number().int().min(10).max(240);

const ruleBase = z
  .object({
    weekdays: z.array(z.number().int().min(1).max(7)).min(1, 'WEEKDAYS_REQUIRED').max(7),
    startTime: time,
    endTime: time.nullable().optional(),
    durationMinutes: duration.nullable().optional(),
    capacity: capacity.nullable().optional(),
    validFrom: date.nullable().optional(),
    validUntil: date.nullable().optional(),
    label: z.string().trim().max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const checkRule = (r: Partial<z.infer<typeof ruleBase>>, ctx: z.RefinementCtx) => {
  if (r.endTime && r.startTime && r.endTime <= r.startTime) {
    ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'END_BEFORE_START' });
  }
  if (r.validFrom && r.validUntil && r.validUntil < r.validFrom) {
    ctx.addIssue({ code: 'custom', path: ['validUntil'], message: 'END_BEFORE_START' });
  }
};
const createRuleSchema = ruleBase.superRefine(checkRule);
const updateRuleSchema = ruleBase.partial().superRefine(checkRule);

/** null in a body means "use the clinic default" and removes the field. */
function splitNulls<T extends Record<string, unknown>>(body: T) {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, 1> = {};
  for (const [k, v] of Object.entries(body)) {
    if (v === null) $unset[k] = 1;
    else if (v !== undefined) $set[k] = k === 'weekdays' ? [...new Set(v as number[])].sort() : v;
  }
  return { $set, $unset };
}

scheduleRouter.get('/rules', requirePermission('schedule.read', 'schedule.write'), async (_req, res) => {
  res.json({ items: await AvailabilityRule.find().sort({ isActive: -1, startTime: 1 }) });
});

scheduleRouter.post('/rules', requirePermission('schedule.write'), validate({ body: createRuleSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof createRuleSchema }>(req);
  const { $set } = splitNulls(body);
  const rule = await AvailabilityRule.create({ ...$set, createdBy: req.user!._id });
  await audit(req, { action: 'schedule.rule_created', targetType: 'AvailabilityRule', targetId: rule._id });
  realtime.scheduleChanged();
  res.status(201).json({ rule });
});

scheduleRouter.patch(
  '/rules/:id',
  requirePermission('schedule.write'),
  validate({ params: idParams, body: updateRuleSchema }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof updateRuleSchema }>(req);
    const existing = await AvailabilityRule.findById(params.id);
    if (!existing) throw AppError.notFound('RULE_NOT_FOUND');
    const { $set, $unset } = splitNulls(body);
    const merged = { ...existing.toObject(), ...$set };
    for (const k of Object.keys($unset)) delete (merged as Record<string, unknown>)[k];
    if (merged.endTime && merged.endTime <= merged.startTime) throw AppError.badRequest('END_BEFORE_START');
    const rule = await AvailabilityRule.findByIdAndUpdate(params.id, { $set, $unset }, { returnDocument: 'after', runValidators: true });
    await audit(req, { action: 'schedule.rule_updated', targetType: 'AvailabilityRule', targetId: params.id });
    realtime.scheduleChanged();
    res.json({ rule });
  },
);

scheduleRouter.delete('/rules/:id', requirePermission('schedule.write'), validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const rule = await AvailabilityRule.findByIdAndDelete(params.id);
  if (!rule) throw AppError.notFound('RULE_NOT_FOUND');
  await audit(req, { action: 'schedule.rule_deleted', targetType: 'AvailabilityRule', targetId: params.id });
  realtime.scheduleChanged();
  res.status(204).end();
});

const exceptionSchema = z
  .object({
    kind: z.enum(EXCEPTION_KINDS),
    dateFrom: date,
    dateTo: date.optional(),
    startTime: time.optional(),
    capacity: capacity.optional(),
    durationMinutes: duration.optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .strict()
  .superRefine((e, ctx) => {
    if (e.dateTo && e.dateTo < e.dateFrom) ctx.addIssue({ code: 'custom', path: ['dateTo'], message: 'END_BEFORE_START' });
    if (e.kind !== 'closed' && !e.startTime) ctx.addIssue({ code: 'custom', path: ['startTime'], message: 'REQUIRED' });
    if (e.kind === 'capacity' && !e.capacity) ctx.addIssue({ code: 'custom', path: ['capacity'], message: 'REQUIRED' });
    if (e.kind !== 'closed' && e.dateTo && e.dateTo !== e.dateFrom) {
      ctx.addIssue({ code: 'custom', path: ['dateTo'], message: 'SINGLE_DAY_ONLY' });
    }
  });

const listExceptionsQuery = z.object({ from: date.optional() });

scheduleRouter.get(
  '/exceptions',
  requirePermission('schedule.read', 'schedule.write'),
  validate({ query: listExceptionsQuery }),
  async (req, res) => {
    const { query } = getValidated<{ query: typeof listExceptionsQuery }>(req);
    const from = query.from ?? new Date().toISOString().slice(0, 10);
    res.json({ items: await ScheduleException.find({ dateTo: { $gte: from } }).sort({ dateFrom: 1, startTime: 1 }).limit(500) });
  },
);

scheduleRouter.post('/exceptions', requirePermission('schedule.write'), validate({ body: exceptionSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof exceptionSchema }>(req);
  const exception = await ScheduleException.create({ ...body, dateTo: body.dateTo ?? body.dateFrom, createdBy: req.user!._id });
  await audit(req, { action: 'schedule.exception_created', targetType: 'ScheduleException', targetId: exception._id, metadata: { kind: body.kind } });
  realtime.scheduleChanged();
  res.status(201).json({ exception });
});

scheduleRouter.delete('/exceptions/:id', requirePermission('schedule.write'), validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const ex = await ScheduleException.findByIdAndDelete(params.id);
  if (!ex) throw AppError.notFound('EXCEPTION_NOT_FOUND');
  await audit(req, { action: 'schedule.exception_deleted', targetType: 'ScheduleException', targetId: params.id });
  realtime.scheduleChanged();
  res.status(204).end();
});

const slotsQuery = z.object({ from: date, to: date });

/**
 * Slots with seat counts (patients only get upcoming ones). Everyone signed in can see them, but only
 * counts: never who is booked. Patients also see which slots are theirs.
 */
scheduleRouter.get('/slots', validate({ query: slotsQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof slotsQuery }>(req);
  const user = req.user!;
  const isPatient = user.role === 'client';
  // The clinic also sees past slots of the week, to review what happened.
  const result = await slotsWithAvailability(query.from, query.to, {
    patientId: isPatient ? user._id : undefined,
    includePast: !isPatient,
  });
  res.json(result);
});
