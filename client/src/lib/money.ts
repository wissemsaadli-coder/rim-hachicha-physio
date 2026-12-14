import { localeFor } from './format';

/**
 * Amounts travel as integers in millimes (1 TND = 1000 millimes), so no
 * rounding ever happens in sums. These helpers convert for display and input.
 */
export function formatMoney(millimes: number, lang: string): string {
  return new Intl.NumberFormat(localeFor(lang), { style: 'currency', currency: 'TND', minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(
    millimes / 1000,
  );
}

/** "35", "35.5", "35,500" or "1 250,000" → millimes. Returns null when it is not a valid amount. */
export function parseMoney(input: string): number | null {
  const cleaned = input.replace(/[\s  ]/g, '').replace(/(DT|TND|د\.ت\.?)/gi, '').replace(',', '.');
  if (!/^\d{1,9}(\.\d{0,3})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  return Number(whole) * 1000 + Number(frac.padEnd(3, '0'));
}

/** Millimes → the plain decimal text shown in an input ("35.500" → "35.5"). */
export function moneyInput(millimes: number): string {
  return String(millimes / 1000);
}
