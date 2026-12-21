import { afterEach, describe, expect, it } from 'vitest';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../src/config/demo.js';
import { env } from '../src/config/env.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { ClinicSettings, getClinicSettings } from '../src/models/ClinicSettings.js';
import { Media } from '../src/models/Media.js';
import { User } from '../src/models/User.js';
import { demoProblem } from '../src/modules/demo/demo.service.js';
import { agent, createUser, loginAs, signedIn } from './helpers.js';

const visitor = { firstName: 'Nadia', lastName: 'Sassi', phone: '+216 20 111 222', password: 'Nadia-Pass-2026' };
const clinic = async () => (await agent().get('/api/content/clinic')).body.clinic;

async function demoDatabase() {
  await getClinicSettings();
  await ClinicSettings.updateOne({ key: 'clinic' }, { $set: { isDemo: true } });
  await createUser({ role: 'admin', email: DEMO_ACCOUNTS[0].email, password: DEMO_PASSWORD });
  await createUser({ role: 'client', email: 'amine.bensalah@example.com', password: DEMO_PASSWORD });
}

afterEach(() => {
  env.DEMO_MODE = false;
});

describe('clinic identity', () => {
  it('starts neutral and is set by the admin only', async () => {
    expect(await clinic()).toEqual({ name: 'Cabinet de kinésithérapie', brandColor: 'teal', allowSignup: true, demo: false });

    const { agent: admin, user } = await signedIn({ role: 'admin' });
    const staff = await signedIn({ role: 'staff', permissions: ['billing.write', 'content.write'] });
    const input = { clinicName: 'Kiné du Lac', clinicNameAr: 'عيادة البحيرة', clinicPhone: '+216 71 000 000', brandColor: 'blue' };
    expect((await staff.agent.put('/api/settings/identity').send(input)).status).toBe(403);
    expect((await admin.put('/api/settings/identity').send(input)).status).toBe(200);
    expect(await clinic()).toMatchObject({ name: 'Kiné du Lac', nameAr: 'عيادة البحيرة', phone: '+216 71 000 000', brandColor: 'blue' });
    expect(await AuditLog.countDocuments({ action: 'settings.identity_updated', actor: user._id })).toBe(1);

    expect((await admin.put('/api/settings/identity').send({ brandColor: 'url(evil)' })).status).toBe(400);
    expect((await admin.put('/api/settings/identity').send({ clinicName: ' ' })).status).toBe(400);
    expect((await admin.put('/api/settings/identity').send({ isDemo: true })).status).toBe(400);
  });

  it('uses an image of the library as logo and protects it from deletion', async () => {
    const { agent: admin, user } = await signedIn({ role: 'admin' });
    const make = (kind: 'image' | 'video') =>
      Media.create({ kind, mimeType: 'image/png', size: 1, filename: 'logo.png', fileId: user._id, uploadedBy: user._id });
    const [image, video] = [await make('image'), await make('video')];
    expect((await admin.put('/api/settings/identity').send({ logoId: video.id })).status).toBe(400);
    expect((await admin.put('/api/settings/identity').send({ logoId: image.id })).status).toBe(200);
    expect((await clinic()).logoUrl).toBe(`/api/media/${image.id}/file`);
    expect((await admin.delete(`/api/media/${image.id}`)).body.error.code).toBe('MEDIA_IN_USE');
    expect((await admin.put('/api/settings/identity').send({ logoId: null })).status).toBe(200);
    expect((await clinic()).logoUrl).toBeUndefined();
    expect((await admin.delete(`/api/media/${image.id}`)).status).toBe(204);
  });
});

describe('patient sign-up', () => {
  it('opens a patient account, signs it in and gives it patient rights only', async () => {
    const a = agent();
    const res = await a.post('/api/auth/register').send({ ...visitor, email: 'Nadia@example.com', preferredLanguage: 'ar' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ role: 'client', phone: '+21620111222', email: 'nadia@example.com', preferredLanguage: 'ar', selfRegistered: true, mustChangePassword: false, permissions: [] });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect((await a.get('/api/auth/me')).status).toBe(200);
    expect((await a.get('/api/users')).status).toBe(403);
    await expect(loginAs('+21620111222', visitor.password)).resolves.toBeDefined();
    expect(await AuditLog.countDocuments({ action: 'user.registered' })).toBe(1);
  });

  it('cannot choose a role and refuses bad input or a phone already in use', async () => {
    const post = (body: object) => agent().post('/api/auth/register').send(body);
    expect((await post({ ...visitor, role: 'admin' })).status).toBe(400);
    expect((await post({ ...visitor, permissions: ['patients.read'] })).status).toBe(400);
    expect((await post({ ...visitor, phone: undefined })).status).toBe(400);
    expect((await post({ ...visitor, password: 'short' })).status).toBe(400);
    expect((await post(visitor)).status).toBe(201);
    const again = await post(visitor);
    expect(again.status).toBe(409);
    expect(again.body.error).toMatchObject({ code: 'DUPLICATE_VALUE', details: { fields: ['phone'] } });
    expect(await User.countDocuments()).toBe(1);
  });

  it('can be closed by the clinic', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    await admin.put('/api/settings/identity').send({ allowSignup: false });
    expect((await clinic()).allowSignup).toBe(false);
    const res = await agent().post('/api/auth/register').send(visitor);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SIGNUP_CLOSED');
  });
});

describe('demo mode', () => {
  it('shows the demo accounts only with both the setting and a demo database', async () => {
    await createUser({ role: 'admin', email: DEMO_ACCOUNTS[0].email });
    env.DEMO_MODE = true;
    expect((await agent().get('/api/demo')).status).toBe(404);
    expect((await clinic()).demo).toBe(false);

    await User.deleteMany({});
    await demoDatabase();
    const res = await agent().get('/api/demo');
    expect(res.body).toEqual({ password: DEMO_PASSWORD, accounts: [DEMO_ACCOUNTS[0], DEMO_ACCOUNTS[3]] });
    expect((await clinic()).demo).toBe(true);

    env.DEMO_MODE = false;
    expect((await agent().get('/api/demo')).status).toBe(404);
    expect((await clinic()).demo).toBe(false);
  });

  it('keeps the shared accounts usable by everyone', async () => {
    await demoDatabase();
    env.DEMO_MODE = true;
    const admin = await loginAs(DEMO_ACCOUNTS[0].email, DEMO_PASSWORD);
    const patient = await User.findOne({ email: 'amine.bensalah@example.com' });
    const locked = async (r: PromiseLike<{ status: number; body: { error?: { code: string } } }>) => {
      const res = await r;
      expect([res.status, res.body.error?.code]).toEqual([403, 'DEMO_LOCKED']);
    };
    await locked(admin.post('/api/auth/change-password').send({ currentPassword: DEMO_PASSWORD, newPassword: 'Another-Pass-2026' }));
    await locked(admin.post(`/api/users/${patient!.id}/reset-password`));
    await locked(admin.patch(`/api/users/${patient!.id}`).send({ isActive: false }));
    await locked(admin.patch(`/api/users/${patient!.id}`).send({ email: 'mine@example.com' }));
    await locked(admin.put('/api/messaging/settings').send({ email: { enabled: false } }));
    await locked(admin.post('/api/messaging/test').send({ channel: 'email', to: 'someone@example.com' }));
    await locked(admin.post('/api/media').attach('file', Buffer.from('x'), 'x.png'));

    // Editing the rest works, and so does everything on other accounts.
    expect((await admin.patch(`/api/users/${patient!.id}`).send({ firstName: 'Ali', email: patient!.email })).status).toBe(200);
    const other = await createUser();
    expect((await admin.post(`/api/users/${other.id}/reset-password`)).status).toBe(200);

    // Wrong passwords never lock a shared account.
    for (let i = 0; i < 6; i++) await agent().post('/api/auth/login').send({ identifier: patient!.email, password: 'wrong-pass-1' });
    await expect(loginAs(patient!.email!, DEMO_PASSWORD)).resolves.toBeDefined();
  });

  it('never mixes with a real clinic', () => {
    expect(demoProblem({ demoMode: false, demoData: true, hasUsers: true })).toMatch(/public password/);
    expect(demoProblem({ demoMode: true, demoData: false, hasUsers: true })).toMatch(/Turn it off/);
    expect(demoProblem({ demoMode: true, demoData: false, hasUsers: false })).toBeNull();
    expect(demoProblem({ demoMode: true, demoData: true, hasUsers: true })).toBeNull();
    expect(demoProblem({ demoMode: false, demoData: false, hasUsers: true })).toBeNull();
  });
});
