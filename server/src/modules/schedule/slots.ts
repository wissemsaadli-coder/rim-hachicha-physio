import { DateTime } from 'luxon';

/**
 * Pure slot engine: expands weekly rules and one-off exceptions into concrete
 * slots for a date range. All inputs are in clinic local time ("YYYY-MM-DD",
 * "HH:mm"); output instants are UTC ISO strings so they are unambiguous.
 */

export interface RuleInput {
  id?: string;
  weekdays: number[];
  startTime: string;
  endTime?: string;
  durationMinutes?: number;
  capacity?: number;
  validFrom?: string;
  validUntil?: string;
  isActive: boolean;
}

export interface ExceptionInput {
  kind: 'closed' | 'capacity' | 'extra';
  dateFrom: string;
  dateTo: string;
  startTime?: string;
  capacity?: number;
  durationMinutes?: number;
}

export interface SlotDefaults {
  timezone: string;
  sessionDurationMinutes: number;
  defaultCapacity: number;
}

export interface Slot {
  /** UTC ISO instant, also the slot's identity. */
  start: string;
  end: string;
  /** Local date and time in the clinic time zone. */
  date: string;
  time: string;
  capacity: number;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function fromMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Start times a rule produces on one day. */
export function ruleTimes(rule: Pick<RuleInput, 'startTime' | 'endTime'>, duration: number): string[] {
  const start = toMinutes(rule.startTime);
  if (!rule.endTime) return [rule.startTime];
  const end = toMinutes(rule.endTime);
  const times: string[] = [];
  for (let t = start; t + duration <= end; t += duration) times.push(fromMinutes(t));
  return times;
}

export function localToInstant(date: string, time: string, timezone: string): DateTime {
  return DateTime.fromISO(`${date}T${time}`, { zone: timezone });
}

export function generateSlots(
  fromDate: string,
  toDate: string,
  rules: RuleInput[],
  exceptions: ExceptionInput[],
  defaults: SlotDefaults,
): Slot[] {
  const { timezone } = defaults;
  const first = DateTime.fromISO(fromDate, { zone: timezone }).startOf('day');
  const last = DateTime.fromISO(toDate, { zone: timezone }).startOf('day');
  if (!first.isValid || !last.isValid || last < first) return [];

  const slots = new Map<string, Slot & { duration: number }>();
  const add = (date: string, time: string, duration: number, capacity: number) => {
    const startDt = localToInstant(date, time, timezone);
    // Skip times that do not exist on that day (daylight saving gaps).
    if (!startDt.isValid || startDt.toFormat('HH:mm') !== time) return;
    const key = startDt.toUTC().toISO()!;
    const existing = slots.get(key);
    // Two rules on the same time: keep the larger capacity.
    if (existing && existing.capacity >= capacity) return;
    slots.set(key, {
      start: key,
      end: startDt.plus({ minutes: duration }).toUTC().toISO()!,
      date,
      time,
      capacity,
      duration,
    });
  };

  for (let day = first; day <= last; day = day.plus({ days: 1 })) {
    const date = day.toISODate()!;
    for (const rule of rules) {
      if (!rule.isActive || !rule.weekdays.includes(day.weekday)) continue;
      if (rule.validFrom && date < rule.validFrom) continue;
      if (rule.validUntil && date > rule.validUntil) continue;
      const duration = rule.durationMinutes ?? defaults.sessionDurationMinutes;
      const capacity = rule.capacity ?? defaults.defaultCapacity;
      for (const time of ruleTimes(rule, duration)) add(date, time, duration, capacity);
    }

    const today = exceptions.filter((e) => e.dateFrom <= date && date <= e.dateTo);
    for (const e of today.filter((x) => x.kind === 'extra' && x.startTime)) {
      add(date, e.startTime!, e.durationMinutes ?? defaults.sessionDurationMinutes, e.capacity ?? defaults.defaultCapacity);
    }
    for (const e of today.filter((x) => x.kind === 'capacity' && x.startTime && x.capacity)) {
      for (const slot of slots.values()) {
        if (slot.date === date && slot.time === e.startTime) slot.capacity = e.capacity!;
      }
    }
    for (const e of today.filter((x) => x.kind === 'closed')) {
      for (const [key, slot] of slots) {
        if (slot.date === date && (!e.startTime || slot.time === e.startTime)) slots.delete(key);
      }
    }
  }

  return [...slots.values()]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map(({ duration: _d, ...s }) => s);
}
