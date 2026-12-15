import { localeFor } from '../../lib/format';

/**
 * Two validated series colours (checked for colour-blind separation). Orange is
 * below 3:1 against white, so every chart also offers its numbers as a table.
 */
export const SERIES_COLORS = {
  primary: '#0d9488',
  secondary: '#f47230',
} as const;

export interface Series {
  key: string;
  label: string;
  values: (number | null)[];
  color: keyof typeof SERIES_COLORS;
}

/** Month label such as "déc." or "déc. 2026" from "2026-12". */
export function monthLabel(month: string, lang: string, withYear = false): string {
  const [y, m] = month.split('-').map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, 1));
  return new Intl.DateTimeFormat(localeFor(lang), { month: withYear ? 'long' : 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(date);
}

/** Rounds up to 1, 2, 2.5 or 5 × 10ⁿ so gridlines land on readable values. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) if (value <= step * exp) return step * exp;
  return 10 * exp;
}
