/** The API's own rules, checked before sending. Codes are translated under "validation". */
const PHONE = /^\+?\d{8,15}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const required = (v: string) => (v.trim() ? undefined : 'REQUIRED');
export const phone = (v: string) => (PHONE.test(v.replace(/[\s.\-()]/g, '')) ? undefined : 'INVALID_PHONE');
export const email = (v: string) => (EMAIL.test(v.trim()) ? undefined : 'INVALID_EMAIL');

export function password(v: string): string | undefined {
  if (v.length < 10) return 'PASSWORD_TOO_SHORT';
  if (v.length > 128) return 'PASSWORD_TOO_LONG';
  return /[A-Za-zÀ-ɏ؀-ۿ]/.test(v) && /\d/.test(v) ? undefined : 'PASSWORD_TOO_WEAK';
}

/** Keeps only the fields with a problem; empty means the form can be sent. */
export function problems<K extends string>(checks: Record<K, string | undefined>): Partial<Record<K, string>> {
  return Object.fromEntries(Object.entries(checks).filter(([, code]) => code)) as Partial<Record<K, string>>;
}
