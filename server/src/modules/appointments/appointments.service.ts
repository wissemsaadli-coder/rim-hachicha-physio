import type { Request } from 'express';
import { DateTime } from 'luxon';
import { Types, type QueryFilter } from 'mongoose';
import { hasPermission } from '../../config/permissions.js';
import { Appointment, type AppointmentDocument, type AppointmentStatus, type IAppointment } from '../../models/Appointment.js';
import { getClinicSettings } from '../../models/ClinicSettings.js';
import { User, type UserDocument } from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { appointmentManagers, notify } from '../notifications/notifications.service.js';
import { assertRange, findSlot } from '../schedule/schedule.service.js';
import { realtime } from '../../realtime/realtime.js';

const HOUR = 3600 * 1000;

function isDuplicateKey(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;
}

/**
 * Saves the appointment, then checks it got one of the `capacity` seats.
 * Seats go to the earliest appointments (by id), so when two requests race for
 * the last seat exactly one of them keeps it and the other is rolled back.
 */
async function saveWithSeat(appt: AppointmentDocument, capacity: number | undefined) {
  try {
    await appt.save();
  } catch (err) {
    if (isDuplicateKey(err)) throw AppError.conflict('ALREADY_BOOKED');
    throw err;
  }
  if (capacity === undefined) return;
  const rank = await Appointment.countDocuments({ start: appt.start, holdsSeat: true, _id: { $lte: appt._id } });
  if (rank > capacity) {
    await Appointment.deleteOne({ _id: appt._id });
    throw AppError.conflict('SLOT_FULL');
  }
}

function patientSummary(p: Pick<UserDocument, 'firstName' | 'lastName'>) {
  return `${p.firstName} ${p.lastName}`;
}

/** What a patient may see of their own appointment (no internal note). */
export function toPatientView(a: AppointmentDocument) {
  const { staffNote: _s, createdBy: _c, decidedBy: _d, cancelledBy, ...rest } = a.toJSON() as unknown as Record<string, unknown>;
  return { ...rest, cancelledByPatient: cancelledBy ? String(cancelledBy) === String(a.patient) : undefined };
}

export async function requestAppointment(req: Request, patient: UserDocument, input: { start: Date; note?: string }) {
  const settings = await getClinicSettings();
  const now = Date.now();
  const startMs = input.start.getTime();
  if (startMs < now + settings.minBookingNoticeHours * HOUR) throw AppError.badRequest('TOO_LATE_TO_BOOK');
  if (startMs > now + settings.bookingWindowDays * 24 * HOUR) throw AppError.badRequest('TOO_FAR_AHEAD');

  const slot = await findSlot(input.start);
  if (!slot) throw AppError.badRequest('SLOT_NOT_AVAILABLE');

  const pending = await Appointment.countDocuments({ patient: patient._id, status: 'requested', start: { $gt: new Date() } });
  if (pending >= settings.maxPendingRequestsPerPatient) throw AppError.conflict('TOO_MANY_PENDING_REQUESTS');

  const appt = new Appointment({
    patient: patient._id,
    start: new Date(slot.start),
    end: new Date(slot.end),
    status: 'requested',
    source: 'patient_request',
    patientNote: input.note,
    createdBy: patient._id,
  });
  await saveWithSeat(appt, slot.capacity);

  await notify(await appointmentManagers(), 'appointment.requested', appt._id, {
    patientName: patientSummary(patient),
    start: appt.start,
  });
  await audit(req, { action: 'appointment.requested', targetType: 'Appointment', targetId: appt._id, patient: appt.patient });
  realtime.appointmentsChanged(appt.patient);
  return appt;
}

export async function bookAppointment(
  req: Request,
  actor: UserDocument,
  input: { patientId: string; start: Date; staffNote?: string; outsideSchedule?: boolean; durationMinutes?: number },
) {
  const patient = await User.findById(input.patientId);
  if (!patient || patient.role !== 'client') throw AppError.notFound('PATIENT_NOT_FOUND');
  if (!patient.isActive) throw AppError.badRequest('PATIENT_INACTIVE');
  if (input.start.getTime() < Date.now() - HOUR) throw AppError.badRequest('START_IN_PAST');

  let end: Date;
  let capacity: number | undefined;
  if (input.outsideSchedule) {
    const settings = await getClinicSettings();
    end = new Date(input.start.getTime() + (input.durationMinutes ?? settings.sessionDurationMinutes) * 60000);
  } else {
    const slot = await findSlot(input.start);
    if (!slot) throw AppError.badRequest('SLOT_NOT_AVAILABLE');
    end = new Date(slot.end);
    capacity = slot.capacity;
  }

  const appt = new Appointment({
    patient: patient._id,
    start: input.start,
    end,
    status: 'confirmed',
    source: 'staff',
    outsideSchedule: Boolean(input.outsideSchedule),
    staffNote: input.staffNote,
    decidedBy: actor._id,
    decidedAt: new Date(),
    createdBy: actor._id,
  });
  await saveWithSeat(appt, capacity);
  await notify([patient._id], 'appointment.booked', appt._id, { start: appt.start });
  await audit(req, { action: 'appointment.booked', targetType: 'Appointment', targetId: appt._id, patient: appt.patient });
  realtime.appointmentsChanged(appt.patient);
  return appt;
}

async function load(id: string) {
  const appt = await Appointment.findById(id);
  if (!appt) throw AppError.notFound('APPOINTMENT_NOT_FOUND');
  return appt;
}

export async function decide(req: Request, actor: UserDocument, id: string, decision: 'approve' | 'decline', reason?: string) {
  const appt = await load(id);
  if (appt.status !== 'requested') throw AppError.conflict('NOT_PENDING');
  appt.status = decision === 'approve' ? 'confirmed' : 'declined';
  appt.decidedBy = actor._id;
  appt.decidedAt = new Date();
  if (reason) appt.decisionReason = reason;
  await appt.save();
  await notify([appt.patient], decision === 'approve' ? 'appointment.approved' : 'appointment.declined', appt._id, {
    start: appt.start,
    ...(reason ? { reason } : {}),
  });
  await audit(req, { action: `appointment.${decision === 'approve' ? 'approved' : 'declined'}`, targetType: 'Appointment', targetId: appt._id, patient: appt.patient });
  realtime.appointmentsChanged(appt.patient);
  return appt;
}

export async function cancel(req: Request, actor: UserDocument, id: string, reason?: string) {
  const appt = await load(id);
  const isPatient = actor.role === 'client';
  if (isPatient && !appt.patient.equals(actor._id)) throw AppError.notFound('APPOINTMENT_NOT_FOUND');
  if (!isPatient && !hasPermission(actor, 'appointments.write')) throw AppError.forbidden();
  if (!appt.holdsSeat) throw AppError.conflict('CANNOT_CANCEL');

  if (isPatient && appt.status === 'confirmed') {
    const settings = await getClinicSettings();
    if (appt.start.getTime() - Date.now() < settings.minCancelNoticeHours * HOUR) {
      throw new AppError(409, 'TOO_LATE_TO_CANCEL', undefined, { hours: settings.minCancelNoticeHours });
    }
  }

  appt.status = 'cancelled';
  appt.cancelledBy = actor._id;
  appt.cancelledAt = new Date();
  if (reason) appt.decisionReason = reason;
  await appt.save();

  if (isPatient) {
    await notify(await appointmentManagers(), 'appointment.cancelled_by_patient', appt._id, {
      patientName: patientSummary(actor),
      start: appt.start,
    });
  } else {
    await notify([appt.patient], 'appointment.cancelled_by_clinic', appt._id, { start: appt.start, ...(reason ? { reason } : {}) });
  }
  await audit(req, { action: 'appointment.cancelled', targetType: 'Appointment', targetId: appt._id, patient: appt.patient });
  realtime.appointmentsChanged(appt.patient);
  return appt;
}

export async function setOutcome(req: Request, id: string, status: Extract<AppointmentStatus, 'completed' | 'no_show'>) {
  const appt = await load(id);
  if (!['confirmed', 'completed', 'no_show'].includes(appt.status)) throw AppError.conflict('NOT_CONFIRMED');
  if (appt.start.getTime() > Date.now()) throw AppError.conflict('NOT_STARTED_YET');
  appt.status = status;
  await appt.save();
  await audit(req, { action: `appointment.${status}`, targetType: 'Appointment', targetId: appt._id, patient: appt.patient });
  realtime.appointmentsChanged(appt.patient);
  return appt;
}

export async function updateStaffNote(id: string, staffNote: string) {
  const appt = await load(id);
  appt.staffNote = staffNote || undefined;
  await appt.save();
  realtime.appointmentsChanged(appt.patient);
  return appt;
}

const PATIENT_HISTORY_MAX_DAYS = 3 * 366;

export async function listForStaff(query: { from: string; to: string; status?: AppointmentStatus[]; patientId?: string }) {
  // One patient's history may span years; the whole agenda is kept to two months.
  assertRange(query.from, query.to, query.patientId ? PATIENT_HISTORY_MAX_DAYS : undefined);
  const settings = await getClinicSettings();
  const from = DateTime.fromISO(query.from, { zone: settings.timezone }).startOf('day').toJSDate();
  const to = DateTime.fromISO(query.to, { zone: settings.timezone }).endOf('day').toJSDate();
  const filter: Record<string, unknown> = { start: { $gte: from, $lte: to } };
  if (query.status?.length) filter.status = { $in: query.status };
  if (query.patientId) filter.patient = new Types.ObjectId(query.patientId);
  return Appointment.find(filter).sort({ start: 1 }).limit(2000).populate('patient', 'firstName lastName phone email');
}

export async function listPending() {
  return Appointment.find({ status: 'requested', start: { $gt: new Date() } })
    .sort({ start: 1 })
    .limit(200)
    .populate('patient', 'firstName lastName phone email');
}

export async function listForPatient(patientId: Types.ObjectId, scope: 'upcoming' | 'past') {
  const now = new Date();
  const filter: QueryFilter<IAppointment> =
    scope === 'upcoming'
      ? { patient: patientId, start: { $gte: now }, status: { $in: ['requested', 'confirmed'] } }
      : { patient: patientId, $or: [{ start: { $lt: now } }, { status: { $in: ['declined', 'cancelled'] } }] };
  const items = await Appointment.find(filter)
    .sort({ start: scope === 'upcoming' ? 1 : -1 })
    .limit(200);
  return items.map(toPatientView);
}
