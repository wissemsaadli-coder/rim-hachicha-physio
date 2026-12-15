import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, requirePermission, requireRole } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { Appointment } from '../../models/Appointment.js';
import { PHASE_STATUSES, PLAN_STATUSES, TreatmentPlan, type TreatmentPlanDocument } from '../../models/TreatmentPlan.js';
import { TreatmentSession, type TreatmentSessionDocument } from '../../models/TreatmentSession.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { objectId } from '../../utils/validation.js';
import { requirePatient } from '../patients.js';
import { realtime } from '../../realtime/realtime.js';

export const treatmentRouter = Router();
treatmentRouter.use(authenticate);

const idParams = z.object({ id: objectId });
const day = z.coerce.date().refine((d) => !Number.isNaN(d.getTime()), 'INVALID_DATE');
const text = (max: number) => z.string().trim().max(max);

// ---------- Patient-facing views ----------

/** Plan without internal notes, with session progress. */
export function planForPatient(plan: TreatmentPlanDocument, sessionsDone: number) {
  const { privateNotes: _p, createdBy: _c, updatedBy: _u, ...rest } = plan.toJSON() as unknown as Record<string, unknown>;
  return { ...rest, sessionsDone };
}

export function sessionForPatient(s: TreatmentSessionDocument) {
  const { privateNotes: _p, createdBy: _c, ...rest } = s.toJSON() as unknown as Record<string, unknown>;
  return rest;
}

async function sessionCounts(planIds: Types.ObjectId[]) {
  const rows = await TreatmentSession.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $match: { plan: { $in: planIds } } },
    { $group: { _id: '$plan', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

treatmentRouter.get('/me', requireRole('client'), async (req, res) => {
  const patient = req.user!._id;
  const [plans, sessions] = await Promise.all([
    TreatmentPlan.find({ patient, status: { $ne: 'cancelled' } }).sort({ status: 1, startDate: -1 }),
    TreatmentSession.find({ patient }).sort({ date: -1 }).limit(500).populate('therapist', 'firstName lastName'),
  ]);
  const counts = await sessionCounts(plans.map((p) => p._id));
  res.json({
    plans: plans.map((p) => planForPatient(p, counts.get(String(p._id)) ?? 0)),
    sessions: sessions.map(sessionForPatient),
  });
});

// ---------- Plans (staff) ----------

const phaseInput = z
  .object({
    id: objectId.optional(),
    title: text(120).min(1, 'REQUIRED'),
    description: text(2000).optional(),
    status: z.enum(PHASE_STATUSES).default('upcoming'),
    plannedSessions: z.number().int().min(0).max(200).optional(),
  })
  .strict();

const planFields = {
  title: text(150).min(1, 'REQUIRED'),
  condition: text(500).optional(),
  injuryKey: text(60).optional(),
  goals: text(2000).optional(),
  status: z.enum(PLAN_STATUSES).optional(),
  startDate: day,
  endDate: day.nullable().optional(),
  plannedSessions: z.number().int().min(0).max(500).nullable().optional(),
  phases: z.array(phaseInput).max(20).optional(),
  nextStep: text(1000).optional(),
  privateNotes: text(5000).optional(),
};

const createPlanSchema = z.object({ patientId: objectId, ...planFields }).strict();
const updatePlanSchema = z.object(planFields).partial().strict();
const listPlansQuery = z.object({ patientId: objectId });

function toPhases(phases: z.infer<typeof phaseInput>[] | undefined) {
  return phases?.map(({ id, ...p }) => ({ ...p, ...(id ? { _id: new Types.ObjectId(id) } : {}) }));
}

treatmentRouter.get('/plans', requirePermission('sessions.read'), validate({ query: listPlansQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof listPlansQuery }>(req);
  const plans = await TreatmentPlan.find({ patient: query.patientId }).sort({ startDate: -1 });
  const counts = await sessionCounts(plans.map((p) => p._id));
  res.json({ items: plans.map((p) => ({ ...p.toJSON(), sessionsDone: counts.get(String(p._id)) ?? 0 })) });
});

treatmentRouter.post('/plans', requirePermission('sessions.write'), validate({ body: createPlanSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof createPlanSchema }>(req);
  const { patientId, phases, endDate, plannedSessions, ...fields } = body;
  await requirePatient(patientId);
  const plan = await TreatmentPlan.create({
    ...fields,
    ...(endDate ? { endDate } : {}),
    ...(plannedSessions != null ? { plannedSessions } : {}),
    phases: toPhases(phases) ?? [],
    patient: patientId,
    createdBy: req.user!._id,
  });
  await audit(req, { action: 'plan.created', targetType: 'TreatmentPlan', targetId: plan._id, patient: plan.patient });
  realtime.treatmentChanged(plan.patient);
  res.status(201).json({ plan: { ...plan.toJSON(), sessionsDone: 0 } });
});

treatmentRouter.patch(
  '/plans/:id',
  requirePermission('sessions.write'),
  validate({ params: idParams, body: updatePlanSchema }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof updatePlanSchema }>(req);
    const plan = await TreatmentPlan.findById(params.id);
    if (!plan) throw AppError.notFound('PLAN_NOT_FOUND');
    const { phases, endDate, plannedSessions, ...fields } = body;
    plan.set(fields);
    if (endDate !== undefined) plan.set('endDate', endDate ?? undefined);
    if (plannedSessions !== undefined) plan.set('plannedSessions', plannedSessions ?? undefined);
    if (phases) plan.set('phases', toPhases(phases));
    if (plan.endDate && plan.endDate < plan.startDate) throw AppError.badRequest('END_BEFORE_START');
    plan.updatedBy = req.user!._id;
    await plan.save();
    const counts = await sessionCounts([plan._id]);
    await audit(req, { action: 'plan.updated', targetType: 'TreatmentPlan', targetId: plan._id, patient: plan.patient });
    realtime.treatmentChanged(plan.patient);
    res.json({ plan: { ...plan.toJSON(), sessionsDone: counts.get(String(plan._id)) ?? 0 } });
  },
);

treatmentRouter.delete('/plans/:id', requirePermission('sessions.write'), validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  if (await TreatmentSession.exists({ plan: params.id })) throw AppError.conflict('PLAN_HAS_SESSIONS');
  const plan = await TreatmentPlan.findByIdAndDelete(params.id);
  if (!plan) throw AppError.notFound('PLAN_NOT_FOUND');
  await audit(req, { action: 'plan.deleted', targetType: 'TreatmentPlan', targetId: plan._id, patient: plan.patient });
  realtime.treatmentChanged(plan.patient);
  res.status(204).end();
});

// ---------- Sessions (staff) ----------

const pain = z.number().int().min(0).max(10);
const sessionFields = {
  planId: objectId.nullable().optional(),
  date: day,
  durationMinutes: z.number().int().min(5).max(480),
  summary: text(3000).optional(),
  homeExercises: text(3000).optional(),
  painBefore: pain.nullable().optional(),
  painAfter: pain.nullable().optional(),
  privateNotes: text(5000).optional(),
};

const createSessionSchema = z
  .object({
    patientId: objectId,
    appointmentId: objectId.optional(),
    ...sessionFields,
    date: day.optional(),
    durationMinutes: sessionFields.durationMinutes.optional(),
  })
  .strict();
const updateSessionSchema = z.object(sessionFields).partial().strict();
const listSessionsQuery = z.object({ patientId: objectId, planId: objectId.optional() });

async function assertPlanOf(planId: string, patientId: Types.ObjectId | string) {
  const plan = await TreatmentPlan.findById(planId).select('patient');
  if (!plan || String(plan.patient) !== String(patientId)) throw AppError.badRequest('PLAN_NOT_FOUND');
}

treatmentRouter.get('/sessions', requirePermission('sessions.read'), validate({ query: listSessionsQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof listSessionsQuery }>(req);
  const filter: Record<string, unknown> = { patient: query.patientId };
  if (query.planId) filter.plan = query.planId;
  const items = await TreatmentSession.find(filter).sort({ date: -1 }).limit(500).populate('therapist', 'firstName lastName');
  res.json({ items });
});

/**
 * Records a session. When it comes from an appointment, the date and duration
 * are taken from it and the appointment is marked as done.
 */
treatmentRouter.post('/sessions', requirePermission('sessions.write'), validate({ body: createSessionSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof createSessionSchema }>(req);
  const { patientId, appointmentId, planId, painBefore, painAfter, ...fields } = body;
  await requirePatient(patientId);
  if (planId) await assertPlanOf(planId, patientId);

  let date = fields.date;
  let durationMinutes = fields.durationMinutes;
  const appointment = appointmentId ? await Appointment.findById(appointmentId) : null;
  if (appointmentId) {
    if (!appointment || String(appointment.patient) !== patientId) throw AppError.badRequest('APPOINTMENT_NOT_FOUND');
    if (!['confirmed', 'completed'].includes(appointment.status)) throw AppError.conflict('NOT_CONFIRMED');
    date ??= appointment.start;
    durationMinutes ??= Math.round((appointment.end.getTime() - appointment.start.getTime()) / 60000);
  }
  if (!date || !durationMinutes) throw AppError.badRequest('VALIDATION_ERROR', [{ path: date ? 'durationMinutes' : 'date', code: 'REQUIRED' }]);

  let session;
  try {
    session = await TreatmentSession.create({
      ...fields,
      date,
      durationMinutes,
      ...(painBefore != null ? { painBefore } : {}),
      ...(painAfter != null ? { painAfter } : {}),
      ...(planId ? { plan: planId } : {}),
      ...(appointment ? { appointment: appointment._id } : {}),
      patient: patientId,
      therapist: req.user!._id,
      createdBy: req.user!._id,
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw AppError.conflict('SESSION_ALREADY_RECORDED');
    throw err;
  }
  if (appointment && appointment.status === 'confirmed') {
    appointment.status = 'completed';
    await appointment.save();
  }
  await audit(req, { action: 'session.created', targetType: 'TreatmentSession', targetId: session._id, patient: session.patient });
  realtime.treatmentChanged(patientId);
  if (appointment) realtime.appointmentsChanged(patientId);
  await session.populate('therapist', 'firstName lastName');
  res.status(201).json({ session });
});

treatmentRouter.patch(
  '/sessions/:id',
  requirePermission('sessions.write'),
  validate({ params: idParams, body: updateSessionSchema }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof updateSessionSchema }>(req);
    const session = await TreatmentSession.findById(params.id);
    if (!session) throw AppError.notFound('SESSION_NOT_FOUND');
    const { planId, painBefore, painAfter, ...fields } = body;
    if (planId) await assertPlanOf(planId, session.patient);
    session.set(fields);
    if (planId !== undefined) session.set('plan', planId ?? undefined);
    if (painBefore !== undefined) session.set('painBefore', painBefore ?? undefined);
    if (painAfter !== undefined) session.set('painAfter', painAfter ?? undefined);
    await session.save();
    await audit(req, { action: 'session.updated', targetType: 'TreatmentSession', targetId: session._id, patient: session.patient });
    realtime.treatmentChanged(session.patient);
    await session.populate('therapist', 'firstName lastName');
    res.json({ session });
  },
);

treatmentRouter.delete('/sessions/:id', requirePermission('sessions.write'), validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const session = await TreatmentSession.findById(params.id);
  if (!session) throw AppError.notFound('SESSION_NOT_FOUND');
  if (session.invoice) throw AppError.conflict('SESSION_INVOICED');
  await session.deleteOne();
  await audit(req, { action: 'session.deleted', targetType: 'TreatmentSession', targetId: session._id, patient: session.patient });
  realtime.treatmentChanged(session.patient);
  res.status(204).end();
});
