import { expect, it } from 'vitest';
import * as check from '@/lib/validate';

it('applies the API’s rules', () => {
  expect(check.phone('+216 20 123 456')).toBeUndefined();
  expect(check.phone('1234')).toBe('INVALID_PHONE');
  expect(check.email('a@b.tn')).toBeUndefined();
  expect(check.email('a@b')).toBe('INVALID_EMAIL');
  expect(check.password('court1')).toBe('PASSWORD_TOO_SHORT');
  expect(check.password('sans-chiffre')).toBe('PASSWORD_TOO_WEAK');
  expect(check.password('كلمة-مرور-2026')).toBeUndefined();
  expect(check.problems({ a: undefined, b: 'REQUIRED' })).toEqual({ b: 'REQUIRED' });
});
