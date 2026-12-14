import type { Language } from './types';

const LOCALES: Record<Language, string> = { fr: 'fr-TN', ar: 'ar-TN', en: 'en-GB' };

export function localeFor(lang: string): string {
  return LOCALES[(lang as Language) in LOCALES ? (lang as Language) : 'fr'];
}

export function formatDate(value: string | Date | undefined, lang: string, opts?: Intl.DateTimeFormatOptions) {
  if (!value) return '';
  return new Intl.DateTimeFormat(localeFor(lang), { dateStyle: 'medium', ...opts }).format(new Date(value));
}

export function formatDateTime(value: string | Date | undefined, lang: string) {
  return formatDate(value, lang, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' });
}

export function fullName(u: { firstName: string; lastName: string }) {
  return `${u.firstName} ${u.lastName}`.trim();
}

export function initials(u: { firstName: string; lastName: string }) {
  return `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase();
}

/** Calendar dates stored as midnight UTC (plan start, invoice date) must not shift with the viewer's time zone. */
export function formatDay(value: string | undefined, lang: string, style: 'medium' | 'long' = 'medium') {
  return formatDate(value, lang, { dateStyle: style, timeZone: 'UTC' });
}

/** "2026-12-03T00:00:00.000Z" → "2026-12-03" for date inputs. */
export function toDateInput(value: string | undefined): string {
  return value ? value.slice(0, 10) : '';
}
