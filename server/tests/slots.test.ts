import { describe, expect, it } from 'vitest';
import { generateSlots, ruleTimes, type RuleInput } from '../src/modules/schedule/slots.js';

const defaults = { timezone: 'Africa/Tunis', sessionDurationMinutes: 60, defaultCapacity: 3 };
// 2027-01-04 is a Monday.
const rule = (r: Partial<RuleInput>): RuleInput => ({ weekdays: [1], startTime: '14:00', isActive: true, ...r });

describe('ruleTimes', () => {
  it('returns one time without an end, or consecutive sessions within a range', () => {
    expect(ruleTimes({ startTime: '14:00' }, 60)).toEqual(['14:00']);
    expect(ruleTimes({ startTime: '09:00', endTime: '12:00' }, 60)).toEqual(['09:00', '10:00', '11:00']);
    expect(ruleTimes({ startTime: '09:00', endTime: '10:30' }, 45)).toEqual(['09:00', '09:45']);
    expect(ruleTimes({ startTime: '09:00', endTime: '09:30' }, 60)).toEqual([]);
  });
});

describe('generateSlots', () => {
  it('expands "Mon, Wed and Sun at 14:00" over a week, in UTC', () => {
    const slots = generateSlots('2027-01-04', '2027-01-10', [rule({ weekdays: [1, 3, 7] })], [], defaults);
    expect(slots.map((s) => [s.date, s.time])).toEqual([
      ['2027-01-04', '14:00'],
      ['2027-01-06', '14:00'],
      ['2027-01-10', '14:00'],
    ]);
    // Tunis is UTC+1
    expect(slots[0]).toMatchObject({ start: '2027-01-04T13:00:00.000Z', end: '2027-01-04T14:00:00.000Z', capacity: 3 });
  });

  it('supports a different time per day and per-rule capacity and duration', () => {
    const slots = generateSlots(
      '2027-01-04',
      '2027-01-10',
      [rule({ weekdays: [1], startTime: '14:00' }), rule({ weekdays: [3], startTime: '15:00', capacity: 2, durationMinutes: 45 }), rule({ weekdays: [7], startTime: '17:00', capacity: 5 })],
      [],
      defaults,
    );
    expect(slots.map((s) => `${s.date} ${s.time} x${s.capacity}`)).toEqual([
      '2027-01-04 14:00 x3',
      '2027-01-06 15:00 x2',
      '2027-01-10 17:00 x5',
    ]);
    expect(slots[1]!.end).toBe('2027-01-06T14:45:00.000Z');
  });

  it('respects validity dates and inactive rules', () => {
    const slots = generateSlots(
      '2027-01-04',
      '2027-01-18',
      [rule({ validFrom: '2027-01-05', validUntil: '2027-01-12' }), rule({ startTime: '09:00', isActive: false })],
      [],
      defaults,
    );
    expect(slots.map((s) => s.date)).toEqual(['2027-01-11']);
  });

  it('applies closures, capacity overrides and extra slots', () => {
    const rules = [rule({ weekdays: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '12:00' })];
    const slots = generateSlots(
      '2027-01-04',
      '2027-01-06',
      rules,
      [
        { kind: 'closed', dateFrom: '2027-01-05', dateTo: '2027-01-05' },
        { kind: 'closed', dateFrom: '2027-01-06', dateTo: '2027-01-06', startTime: '10:00' },
        { kind: 'capacity', dateFrom: '2027-01-04', dateTo: '2027-01-04', startTime: '11:00', capacity: 1 },
        { kind: 'extra', dateFrom: '2027-01-06', dateTo: '2027-01-06', startTime: '18:00', capacity: 2 },
      ],
      defaults,
    );
    expect(slots.map((s) => `${s.date} ${s.time} x${s.capacity}`)).toEqual([
      '2027-01-04 09:00 x3',
      '2027-01-04 10:00 x3',
      '2027-01-04 11:00 x1',
      '2027-01-06 09:00 x3',
      '2027-01-06 11:00 x3',
      '2027-01-06 18:00 x2',
    ]);
  });

  it('keeps the larger capacity when two rules overlap', () => {
    const slots = generateSlots('2027-01-04', '2027-01-04', [rule({ capacity: 2 }), rule({ capacity: 4 })], [], defaults);
    expect(slots).toHaveLength(1);
    expect(slots[0]!.capacity).toBe(4);
  });

  it('handles daylight saving time zones correctly', () => {
    // Paris switches to summer time on 2027-03-28.
    const slots = generateSlots('2027-03-27', '2027-03-28', [rule({ weekdays: [6, 7], startTime: '10:00' })], [], { ...defaults, timezone: 'Europe/Paris' });
    expect(slots.map((s) => s.start)).toEqual(['2027-03-27T09:00:00.000Z', '2027-03-28T08:00:00.000Z']);
  });

  it('returns nothing for an inverted range', () => {
    expect(generateSlots('2027-01-10', '2027-01-04', [rule({})], [], defaults)).toEqual([]);
  });
});
