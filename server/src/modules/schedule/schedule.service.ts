import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { Appointment } from '../../models/Appointment.js';
import { AvailabilityRule } from '../../models/AvailabilityRule.js';
import { getClinicSettings } from '../../models/ClinicSettings.js';
import { ScheduleException } from '../../models/ScheduleException.js';
import { AppError } from '../../utils/AppError.js';
import { generateSlots, type Slot } from './slots.js';

export const MAX_RANGE_DAYS = 62;

export function assertRange(from: string, to: string, maxDays = MAX_RANGE_DAYS) {
  const a = DateTime.fromISO(from);
  const b = DateTime.fromISO(to);
  if (!a.isValid || !b.isValid || b < a) throw AppError.badRequest('INVALID_RANGE');
  if (b.diff(a, 'days').days > maxDays) throw AppError.badRequest('RANGE_TOO_LARGE');
}

/** Slots defined by the schedule for a local date range, without bookings. */
export async function computeSlots(from: string, to: string): Promise<{ slots: Slot[]; timezone: string }> {
  const settings = await getClinicSettings();
  const [rules, exceptions] = await Promise.all([
    AvailabilityRule.find({ isActive: true }).lean(),
    ScheduleException.find({ dateFrom: { $lte: to }, dateTo: { $gte: from } }).lean(),
  ]);
  const slots = generateSlots(from, to, rules, exceptions, settings);
  return { slots, timezone: settings.timezone };
}

/** The schedule slot that starts exactly at `start`, if any. */
export async function findSlot(start: Date): Promise<Slot | undefined> {
  const settings = await getClinicSettings();
  const local = DateTime.fromJSDate(start, { zone: settings.timezone }).toISODate()!;
  const { slots } = await computeSlots(local, local);
  return slots.find((s) => new Date(s.start).getTime() === start.getTime());
}

/** Seats taken per slot start (ms timestamp) in a UTC interval. */
export async function seatsTaken(from: Date, to: Date): Promise<Map<number, number>> {
  const rows = await Appointment.aggregate<{ _id: Date; n: number }>([
    { $match: { holdsSeat: true, start: { $gte: from, $lt: to } } },
    { $group: { _id: '$start', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id.getTime(), r.n]));
}

export interface SlotView extends Slot {
  booked: number;
  available: number;
  /** The viewer's own appointment in this slot, for patients. */
  mine?: { id: string; status: string };
}

export async function slotsWithAvailability(from: string, to: string, opts: { patientId?: Types.ObjectId; includePast?: boolean } = {}) {
  const { patientId, includePast = false } = opts;
  assertRange(from, to);
  const { slots, timezone } = await computeSlots(from, to);
  if (slots.length === 0) return { timezone, slots: [] as SlotView[] };
  const rangeStart = new Date(slots[0]!.start);
  const rangeEnd = new Date(new Date(slots[slots.length - 1]!.start).getTime() + 1);
  const taken = await seatsTaken(rangeStart, rangeEnd);

  const mine = new Map<number, { id: string; status: string }>();
  if (patientId) {
    const own = await Appointment.find({ patient: patientId, holdsSeat: true, start: { $gte: rangeStart, $lt: rangeEnd } })
      .select('start status')
      .lean();
    for (const a of own) mine.set(a.start.getTime(), { id: String(a._id), status: a.status });
  }

  const now = Date.now();
  const view: SlotView[] = slots
    .filter((s) => includePast || new Date(s.start).getTime() > now)
    .map((s) => {
      const t = new Date(s.start).getTime();
      const booked = taken.get(t) ?? 0;
      return { ...s, booked, available: Math.max(0, s.capacity - booked), ...(mine.has(t) ? { mine: mine.get(t) } : {}) };
    });
  return { timezone, slots: view };
}
