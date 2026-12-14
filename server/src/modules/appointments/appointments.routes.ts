import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermission, requireRole } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { APPOINTMENT_STATUSES } from '../../models/Appointment.js';
import { DATE_RE } from '../../models/AvailabilityRule.js';
import { objectId } from '../../utils/validation.js';
import * as service from './appointments.service.js';

export const appointmentsRouter = Router();
appointmentsRouter.use(authenticate);

const instant = z.coerce.date().refine((d) => !Number.isNaN(d.getTime()), 'INVALID_DATE');
const date = z.string().regex(DATE_RE, 'INVALID_DATE');
const idParams = z.object({ id: objectId });
const reasonBody = z.object({ reason: z.string().trim().max(300).optional() }).strict();

// ----- Patients -----

const mineQuery = z.object({ scope: z.enum(['upcoming', 'past']).default('upcoming') });

appointmentsRouter.get('/mine', requireRole('client'), validate({ query: mineQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof mineQuery }>(req);
  res.json({ items: await service.listForPatient(req.user!._id, query.scope) });
});

const requestBody = z.object({ start: instant, note: z.string().trim().max(500).optional() }).strict();

appointmentsRouter.post('/requests', requireRole('client'), validate({ body: requestBody }), async (req, res) => {
  const { body } = getValidated<{ body: typeof requestBody }>(req);
  const appt = await service.requestAppointment(req, req.user!, body);
  res.status(201).json({ appointment: service.toPatientView(appt) });
});

// Patients cancel their own; staff with appointments.write cancel any (checked in the service).
appointmentsRouter.post('/:id/cancel', validate({ params: idParams, body: reasonBody }), async (req, res) => {
  const { params, body } = getValidated<{ params: typeof idParams; body: typeof reasonBody }>(req);
  const appt = await service.cancel(req, req.user!, params.id, body.reason);
  res.json({ appointment: req.user!.role === 'client' ? service.toPatientView(appt) : appt });
});

// ----- Staff -----

const listQuery = z.object({
  from: date,
  to: date,
  status: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',') : undefined))
    .pipe(z.array(z.enum(APPOINTMENT_STATUSES)).optional()),
  patientId: objectId.optional(),
});

appointmentsRouter.get('/', requirePermission('appointments.read'), validate({ query: listQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof listQuery }>(req);
  res.json({ items: await service.listForStaff(query) });
});

appointmentsRouter.get('/pending', requirePermission('appointments.read'), async (_req, res) => {
  res.json({ items: await service.listPending() });
});

const bookBody = z
  .object({
    patientId: objectId,
    start: instant,
    staffNote: z.string().trim().max(1000).optional(),
    outsideSchedule: z.boolean().optional(),
    durationMinutes: z.number().int().min(10).max(240).optional(),
  })
  .strict();

appointmentsRouter.post('/', requirePermission('appointments.write'), validate({ body: bookBody }), async (req, res) => {
  const { body } = getValidated<{ body: typeof bookBody }>(req);
  const appt = await service.bookAppointment(req, req.user!, body);
  res.status(201).json({ appointment: appt });
});

appointmentsRouter.post('/:id/approve', requirePermission('appointments.write'), validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  res.json({ appointment: await service.decide(req, req.user!, params.id, 'approve') });
});

appointmentsRouter.post(
  '/:id/decline',
  requirePermission('appointments.write'),
  validate({ params: idParams, body: reasonBody }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof reasonBody }>(req);
    res.json({ appointment: await service.decide(req, req.user!, params.id, 'decline', body.reason) });
  },
);

const outcomeBody = z.object({ status: z.enum(['completed', 'no_show']) }).strict();

appointmentsRouter.post(
  '/:id/outcome',
  requirePermission('appointments.write'),
  validate({ params: idParams, body: outcomeBody }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof outcomeBody }>(req);
    res.json({ appointment: await service.setOutcome(req, params.id, body.status) });
  },
);

const noteBody = z.object({ staffNote: z.string().trim().max(1000) }).strict();

appointmentsRouter.patch(
  '/:id',
  requirePermission('appointments.write'),
  validate({ params: idParams, body: noteBody }),
  async (req, res) => {
    const { params, body } = getValidated<{ params: typeof idParams; body: typeof noteBody }>(req);
    res.json({ appointment: await service.updateStaffNote(params.id, body.staffNote) });
  },
);
