import { DateTime, Info } from 'luxon';
import { localeFor } from './format';

/** The clinic works with a 24-hour clock in every language (fr-TN defaults to 12-hour). */
const TIME_24 = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;

/** Monday of the week containing `date`, in the clinic time zone. */
export function weekStart(date: DateTime): DateTime {
  return date.startOf('week');
}

export function weekDays(start: DateTime): DateTime[] {
  return Array.from({ length: 7 }, (_, i) => start.plus({ days: i }));
}

export function inZone(iso: string, tz: string, lang: string): DateTime {
  return DateTime.fromISO(iso, { zone: 'utc' }).setZone(tz).setLocale(localeFor(lang));
}

export function fmtTime(iso: string, tz: string, lang: string): string {
  return inZone(iso, tz, lang).toLocaleString(TIME_24);
}

export function fmtDay(dt: DateTime, lang: string): string {
  return dt.setLocale(localeFor(lang)).toLocaleString({ weekday: 'long', day: 'numeric', month: 'long' });
}

export function fmtShortDay(dt: DateTime, lang: string): { weekday: string; day: string } {
  const l = dt.setLocale(localeFor(lang));
  return { weekday: l.toLocaleString({ weekday: 'short' }), day: l.toLocaleString({ day: 'numeric', month: 'short' }) };
}

export function fmtDateTime(iso: string, tz: string, lang: string): string {
  return inZone(iso, tz, lang).toLocaleString({ weekday: 'long', day: 'numeric', month: 'long', ...TIME_24 });
}

/** ISO weekday names (index 0 = Monday) in the given language. */
export function weekdayNames(lang: string, format: 'long' | 'short' = 'long'): string[] {
  return Info.weekdays(format, { locale: localeFor(lang) });
}
