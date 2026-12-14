import { describe, expect, it } from 'vitest';
import { effectivePermissions, hasPermission } from '../src/config/permissions.js';
import { generateTemporaryPassword } from '../src/utils/crypto.js';
import { escapeRegex, passwordSchema, phoneSchema } from '../src/utils/validation.js';

describe('permissions', () => {
  it('grants admin everything, staff only what is listed, clients nothing', () => {
    expect(hasPermission({ role: 'admin' }, 'billing.write')).toBe(true);
    expect(hasPermission({ role: 'staff', permissions: ['billing.read'] }, 'billing.read')).toBe(true);
    expect(hasPermission({ role: 'staff', permissions: ['billing.read'] }, 'billing.write')).toBe(false);
    expect(hasPermission({ role: 'client', permissions: ['billing.write'] }, 'billing.write')).toBe(false);
    expect(effectivePermissions({ role: 'staff', permissions: ['bogus', 'audit.read'] })).toEqual(['audit.read']);
  });
});

describe('validation helpers', () => {
  it('normalises phone numbers', () => {
    expect(phoneSchema.parse(' +216 20-123.456 ')).toBe('+21620123456');
    expect(phoneSchema.safeParse('12').success).toBe(false);
  });

  it('accepts Arabic letters in passwords', () => {
    expect(passwordSchema.safeParse('كلمةسرية12345').success).toBe(true);
  });

  it('escapes regex metacharacters', () => {
    expect(new RegExp(escapeRegex('a.*b')).test('aXXb')).toBe(false);
  });

  it('generates policy-compliant temporary passwords', () => {
    for (let i = 0; i < 50; i++) {
      const pw = generateTemporaryPassword();
      expect(passwordSchema.safeParse(pw).success).toBe(true);
      expect(pw).not.toMatch(/[0O1lI]/);
    }
  });
});
