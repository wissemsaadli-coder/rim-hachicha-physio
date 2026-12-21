import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { RefreshToken } from '../src/models/RefreshToken.js';
import { User } from '../src/models/User.js';
import { PASSWORD, agent, app, createUser, loginAs } from './helpers.js';

function cookieNames(res: supertest.Response): string[] {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).map((c) => c.split('=')[0]!);
}

describe('POST /api/auth/login', () => {
  it('logs in with email and sets httpOnly, SameSite=strict cookies', async () => {
    const user = await createUser({ email: 'hela@example.com' });
    const res = await agent().post('/api/auth/login').send({ identifier: 'HELA@example.com', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: String(user._id), email: 'hela@example.com', role: 'client' });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.tokenVersion).toBeUndefined();
    const cookies = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cookieNames(res)).toEqual(expect.arrayContaining(['access_token', 'refresh_token']));
    expect(cookies).toMatch(/HttpOnly/);
    expect(cookies).toMatch(/SameSite=Strict/);
  });

  it('logs in with a phone number written with spaces', async () => {
    await createUser({ phone: '+21620123456', email: undefined });
    const res = await agent().post('/api/auth/login').send({ identifier: '+216 20 123 456', password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it('returns the same error for unknown account and wrong password', async () => {
    await createUser({ email: 'known@example.com' });
    const wrong = await agent().post('/api/auth/login').send({ identifier: 'known@example.com', password: 'nope-nope-1' });
    const unknown = await agent().post('/api/auth/login').send({ identifier: 'ghost@example.com', password: 'nope-nope-1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('locks the account after 5 failed attempts', async () => {
    await createUser({ email: 'lock@example.com' });
    for (let i = 0; i < 5; i++) {
      await agent().post('/api/auth/login').send({ identifier: 'lock@example.com', password: 'wrong-pass-1' });
    }
    const res = await agent().post('/api/auth/login').send({ identifier: 'lock@example.com', password: PASSWORD });
    expect(res.status).toBe(423);
    expect(res.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it('does not reveal a locked account to someone without its password', async () => {
    await createUser({ email: 'locked@example.com' });
    for (let i = 0; i < 5; i++) {
      await agent().post('/api/auth/login').send({ identifier: 'locked@example.com', password: 'wrong-pass-1' });
    }
    const locked = await agent().post('/api/auth/login').send({ identifier: 'locked@example.com', password: 'wrong-pass-1' });
    const unknown = await agent().post('/api/auth/login').send({ identifier: 'nobody@example.com', password: 'wrong-pass-1' });
    expect(locked.status).toBe(401);
    expect(locked.body).toEqual(unknown.body);
  });

  it('refuses deactivated accounts', async () => {
    await createUser({ email: 'off@example.com', isActive: false });
    const res = await agent().post('/api/auth/login').send({ identifier: 'off@example.com', password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');
  });

  it('rejects NoSQL operator injection in the identifier', async () => {
    await createUser();
    const res = await agent()
      .post('/api/auth/login')
      .send({ identifier: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('requires the CSRF header on state-changing requests', async () => {
    await createUser({ email: 'csrf@example.com' });
    const res = await supertest(app).post('/api/auth/login').send({ identifier: 'csrf@example.com', password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_HEADER_MISSING');
  });
});

describe('session lifecycle', () => {
  it('returns the current user with effective permissions', async () => {
    await createUser({ email: 'staff@example.com', role: 'staff', permissions: ['patients.read'] });
    const a = await loginAs('staff@example.com');
    const res = await a.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.permissions).toEqual(['patients.read']);
  });

  it('gives the admin every permission', async () => {
    await createUser({ email: 'admin@example.com', role: 'admin' });
    const a = await loginAs('admin@example.com');
    const res = await a.get('/api/auth/me');
    expect(res.body.user.permissions).toContain('content.write');
    expect(res.body.user.permissions).toContain('billing.write');
  });

  it('rejects requests without a session', async () => {
    const res = await agent().get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rotates the refresh token and detects reuse', async () => {
    await createUser({ email: 'rotate@example.com' });
    const a = agent();
    const login = await a.post('/api/auth/login').send({ identifier: 'rotate@example.com', password: PASSWORD });
    const firstRefresh = (login.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('refresh_token='))!
      .split(';')[0]!;

    const ok = await a.post('/api/auth/refresh');
    expect(ok.status).toBe(200);

    // Replaying the first, already rotated token revokes the whole family.
    const replay = await supertest(app)
      .post('/api/auth/refresh')
      .set('X-Requested-With', 'XMLHttpRequest')
      .set('Cookie', firstRefresh);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    const after = await a.post('/api/auth/refresh');
    expect(after.status).toBe(401);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
  });

  it('logs out and revokes the refresh token', async () => {
    await createUser({ email: 'bye@example.com' });
    const a = await loginAs('bye@example.com');
    const res = await a.post('/api/auth/logout');
    expect(res.status).toBe(204);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
    expect((await a.post('/api/auth/refresh')).status).toBe(401);
  });

  it('cuts off a deactivated user immediately', async () => {
    const user = await createUser({ email: 'gone@example.com' });
    const a = await loginAs('gone@example.com');
    await User.updateOne({ _id: user._id }, { isActive: false });
    expect((await a.get('/api/auth/me')).status).toBe(401);
  });

  it('updates the preferred language', async () => {
    await createUser({ email: 'lang@example.com' });
    const a = await loginAs('lang@example.com');
    const res = await a.patch('/api/auth/me').send({ preferredLanguage: 'ar' });
    expect(res.status).toBe(200);
    expect(res.body.user.preferredLanguage).toBe('ar');
  });
});

describe('password change', () => {
  it('forces a password change before anything else', async () => {
    await createUser({ email: 'new@example.com', role: 'staff', mustChangePassword: true, permissions: ['patients.read'] });
    const a = await loginAs('new@example.com');

    expect((await a.get('/api/auth/me')).status).toBe(200);
    const blocked = await a.get('/api/users');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const change = await a.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'Brand-new-pass-42' });
    expect(change.status).toBe(204);
    expect((await a.get('/api/users')).status).toBe(200);
  });

  it('rejects a wrong current password and weak new passwords', async () => {
    await createUser({ email: 'pw@example.com' });
    const a = await loginAs('pw@example.com');
    const wrong = await a.post('/api/auth/change-password').send({ currentPassword: 'wrong-pass-1', newPassword: 'Brand-new-pass-42' });
    expect(wrong.body.error.code).toBe('CURRENT_PASSWORD_INCORRECT');
    const weak = await a.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'short' });
    expect(weak.status).toBe(400);
    const noDigit = await a.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'onlyletterslong' });
    expect(noDigit.body.error.details[0].code).toBe('PASSWORD_TOO_WEAK');
  });

  it('signs out other devices after a password change', async () => {
    await createUser({ email: 'multi@example.com' });
    const laptop = await loginAs('multi@example.com');
    const phone = await loginAs('multi@example.com');
    await laptop.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'Brand-new-pass-42' });

    expect((await laptop.get('/api/auth/me')).status).toBe(200);
    expect((await phone.get('/api/auth/me')).status).toBe(401);
    expect((await phone.post('/api/auth/refresh')).status).toBe(401);
  });

  it('keeps "remember me" after a password change', async () => {
    await createUser({ email: 'remember@example.com' });
    const remembered = agent();
    await remembered.post('/api/auth/login').send({ identifier: 'remember@example.com', password: PASSWORD, rememberMe: true });
    const res = await remembered.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'Brand-new-pass-42' });
    expect(res.status).toBe(204);
    const refresh = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
    expect(refresh).toMatch(/Expires=/);

    const session = agent();
    await session.post('/api/auth/login').send({ identifier: 'remember@example.com', password: 'Brand-new-pass-42' });
    const again = await session.post('/api/auth/change-password').send({ currentPassword: 'Brand-new-pass-42', newPassword: 'Another-pass-43' });
    const sessionCookie = (again.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
    expect(sessionCookie).not.toMatch(/Expires=/);
  });
});

describe('app hardening', () => {
  it('serves security headers and hides the framework', async () => {
    const res = await supertest(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
  });

  it('returns JSON errors for unknown routes and bad JSON', async () => {
    expect((await supertest(app).get('/api/nope')).body.error.code).toBe('ROUTE_NOT_FOUND');
    const bad = await agent().post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_JSON');
  });
});
