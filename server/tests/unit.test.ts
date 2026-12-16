import { describe, expect, it } from 'vitest';
import { productionProblems, type Env } from '../src/config/env.js';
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

describe('production configuration', () => {
  const base = {
    NODE_ENV: 'production',
    JWT_ACCESS_SECRET: 'Qm9vT0xxkT1Zr5c2a8p0f3w9yUeJ7sLhGvNdBtRiYoPa',
    JWT_REFRESH_SECRET: 'Zt4Lm8Qp2Vx6Nc1Rb5Hy9Kd3Fs7Gw0JaEuTiOoPlMnBv',
    MESSAGING_ENCRYPTION_KEY: 'Xr3Ty7Ui1Op5As9Df2Gh6Jk0Lz4Xc8Vb3Nm7Qw1Er5T',
  } as Env;

  it('accepts real random secrets', () => {
    expect(productionProblems(base)).toEqual([]);
  });

  it('refuses the example secrets and a missing or reused encryption key', () => {
    expect(productionProblems({ ...base, JWT_ACCESS_SECRET: 'change-me-to-a-long-random-string-at-least-32-chars' })).toEqual([
      expect.stringContaining('JWT_ACCESS_SECRET still holds the example value'),
    ]);
    expect(productionProblems({ ...base, MESSAGING_ENCRYPTION_KEY: undefined })[0]).toMatch(/required in production/);
    expect(productionProblems({ ...base, MESSAGING_ENCRYPTION_KEY: base.JWT_REFRESH_SECRET })[0]).toMatch(/must differ/);
  });

  it('checks nothing outside production', () => {
    expect(productionProblems({ ...base, NODE_ENV: 'development', JWT_ACCESS_SECRET: 'change-me-please-change-me-please-123' })).toEqual([]);
  });
});
