import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { RefreshToken } from '../src/models/RefreshToken.js';
import { PASSWORD, app, createUser, loginAs } from './helpers.js';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

/** A request as the phone app sends it: no cookie jar, tokens in headers and body. */
function phone(method: 'get' | 'post' | 'patch', path: string, accessToken?: string) {
  const r = supertest(app)[method](path).set('X-Requested-With', 'XMLHttpRequest').set('X-Client', 'mobile');
  return accessToken ? r.set('Authorization', `Bearer ${accessToken}`) : r;
}

async function signIn(email: string): Promise<Tokens> {
  const res = await phone('post', '/api/auth/login').send({ identifier: email, password: PASSWORD, rememberMe: true });
  expect(res.status).toBe(200);
  expect(res.headers['set-cookie']).toBeUndefined();
  expect(res.headers['cache-control']).toBe('no-store');
  return res.body.tokens;
}

describe('phone app sessions', () => {
  it('receives its tokens in the body and signs requests with them', async () => {
    const user = await createUser({ email: 'phone@example.com' });
    const { accessToken } = await signIn('phone@example.com');
    const me = await phone('get', '/api/auth/me', accessToken);
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(String(user._id));
    expect((await phone('get', '/api/auth/me', 'forged.token.value')).status).toBe(401);
    expect((await phone('get', '/api/auth/me')).status).toBe(401);
  });

  it('never sends tokens in the body to a browser', async () => {
    await createUser({ email: 'web@example.com' });
    const a = await loginAs('web@example.com');
    const res = await a.post('/api/auth/refresh');
    expect(res.status).toBe(200);
    expect(res.body.tokens).toBeUndefined();
  });

  it('does not trade the browser cookies for readable tokens', async () => {
    await createUser({ email: 'xss@example.com' });
    const a = await loginAs('xss@example.com');
    const res = await a.post('/api/auth/refresh').set('X-Client', 'mobile');
    expect(res.status).toBe(401);
    expect(res.body.tokens).toBeUndefined();
    // The attempt changes nothing for the browser session.
    expect((await a.post('/api/auth/refresh')).status).toBe(200);
  });

  it('rotates the refresh token and closes the session when an old one is replayed', async () => {
    await createUser({ email: 'rotate-phone@example.com' });
    const first = await signIn('rotate-phone@example.com');
    const ok = await phone('post', '/api/auth/refresh').send({ refreshToken: first.refreshToken });
    expect(ok.status).toBe(200);
    const second: Tokens = ok.body.tokens;
    expect(second.refreshToken).not.toBe(first.refreshToken);

    const replay = await phone('post', '/api/auth/refresh').send({ refreshToken: first.refreshToken });
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    expect((await phone('post', '/api/auth/refresh').send({ refreshToken: second.refreshToken })).status).toBe(401);
  });

  it('refuses a refresh token that is not a string', async () => {
    const res = await phone('post', '/api/auth/refresh').send({ refreshToken: { $ne: null } });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('REFRESH_TOKEN_MISSING');
  });

  it('signs out', async () => {
    await createUser({ email: 'bye-phone@example.com' });
    const { refreshToken } = await signIn('bye-phone@example.com');
    expect((await phone('post', '/api/auth/logout').send({ refreshToken })).status).toBe(204);
    expect(await RefreshToken.countDocuments({ revokedAt: null })).toBe(0);
  });

  it('gives new tokens after a password change and ends the old ones', async () => {
    await createUser({ email: 'temp@example.com', mustChangePassword: true });
    const old = await signIn('temp@example.com');
    const res = await phone('post', '/api/auth/change-password', old.accessToken).send({ currentPassword: PASSWORD, newPassword: 'Another-Pass-2027' });
    expect(res.status).toBe(200);
    expect((await phone('get', '/api/auth/me', old.accessToken)).status).toBe(401);
    expect((await phone('get', '/api/auth/me', res.body.tokens.accessToken)).status).toBe(200);
    // The phone stays signed in for the longer period.
    expect((await RefreshToken.findOne({ revokedAt: null }))?.rememberMe).toBe(true);
  });

  it('keeps a patient signed in after opening an account from the app', async () => {
    const res = await phone('post', '/api/auth/register').send({ firstName: 'Nour', lastName: 'Ayari', phone: '+21655443322', password: PASSWORD });
    expect(res.status).toBe(201);
    expect((await phone('get', '/api/auth/me', res.body.tokens.accessToken)).body.user.selfRegistered).toBe(true);
    expect((await RefreshToken.findOne())?.rememberMe).toBe(true);
  });
});
