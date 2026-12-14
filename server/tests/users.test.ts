import { describe, expect, it } from 'vitest';
import { AuditLog } from '../src/models/AuditLog.js';
import { User } from '../src/models/User.js';
import { agent, loginAs, signedIn } from './helpers.js';

const newClient = { role: 'client', firstName: 'Amine', lastName: 'Ben Salah', phone: '+216 98 765 432' };

describe('creating accounts', () => {
  it('lets staff with patients.write create a client and returns a temporary password once', async () => {
    const { agent: staff } = await signedIn({ role: 'staff', permissions: ['patients.read', 'patients.write'] });
    const res = await staff.post('/api/users').send(newClient);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ role: 'client', phone: '+21698765432', mustChangePassword: true });
    expect(res.body.temporaryPassword).toMatch(/^[A-Za-z0-9]{12}$/);

    // The client can sign in with it and must change it.
    const client = await loginAs('+21698765432', res.body.temporaryPassword);
    expect((await client.get('/api/auth/me')).body.user.mustChangePassword).toBe(true);
    expect(await AuditLog.countDocuments({ action: 'user.created' })).toBe(1);
  });

  it('refuses staff without patients.write', async () => {
    const { agent: staff } = await signedIn({ role: 'staff', permissions: ['patients.read'] });
    expect((await staff.post('/api/users').send(newClient)).status).toBe(403);
  });

  it('only lets the admin create staff, with default permissions', async () => {
    const { agent: staff } = await signedIn({ role: 'staff', permissions: ['patients.write'] });
    const body = { role: 'staff', firstName: 'Sana', lastName: 'Trabelsi', email: 'sana@example.com' };
    expect((await staff.post('/api/users').send(body)).status).toBe(403);

    const { agent: admin } = await signedIn({ role: 'admin' });
    const res = await admin.post('/api/users').send(body);
    expect(res.status).toBe(201);
    expect(res.body.user.permissions).toContain('appointments.write');
    expect(res.body.user.permissions).not.toContain('content.write');
  });

  it('never allows creating another admin through the API', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    const res = await admin.post('/api/users').send({ ...newClient, role: 'admin' });
    expect(res.status).toBe(400);
  });

  it('requires an email or a phone and rejects duplicates', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    const missing = await admin.post('/api/users').send({ role: 'client', firstName: 'A', lastName: 'B' });
    expect(missing.status).toBe(400);
    await admin.post('/api/users').send(newClient);
    const dup = await admin.post('/api/users').send({ ...newClient, phone: '+21698765432' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_VALUE');
  });

  it('rejects unknown fields such as role escalation through permissions on clients', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    const res = await admin.post('/api/users').send({ ...newClient, isAdmin: true });
    expect(res.status).toBe(400);
  });
});

describe('listing and reading accounts', () => {
  it('blocks clients entirely', async () => {
    const { agent: client } = await signedIn({ role: 'client' });
    expect((await client.get('/api/users')).status).toBe(403);
  });

  it('searches clients by name and paginates', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    await admin.post('/api/users').send(newClient);
    await admin.post('/api/users').send({ ...newClient, firstName: 'Yasmine', lastName: 'Gharbi', phone: '+21655000111' });

    const res = await admin.get('/api/users').query({ role: 'client', search: 'yas', limit: 10 });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].firstName).toBe('Yasmine');

    const regexAttack = await admin.get('/api/users').query({ search: '.*(' });
    expect(regexAttack.status).toBe(200);
    expect(regexAttack.body.total).toBe(0);
  });

  it('hides staff accounts from staff members', async () => {
    const { agent: staff } = await signedIn({ role: 'staff', permissions: ['patients.read'] });
    expect((await staff.get('/api/users').query({ role: 'staff' })).status).toBe(403);
    expect((await staff.get('/api/users').query({ role: 'client' })).status).toBe(200);
  });

  it('returns 404 for unknown ids and 400 for malformed ones', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    expect((await admin.get('/api/users/507f1f77bcf86cd799439011')).status).toBe(404);
    expect((await admin.get('/api/users/not-an-id')).status).toBe(400);
  });
});

describe('updating accounts', () => {
  it('lets the admin change staff permissions, which apply immediately', async () => {
    const { user: staffUser, agent: staff } = await signedIn({ role: 'staff', permissions: ['patients.read'] });
    const { agent: admin } = await signedIn({ role: 'admin' });

    expect((await staff.get('/api/users')).status).toBe(200);
    const res = await admin.patch(`/api/users/${staffUser._id}`).send({ permissions: ['schedule.read'] });
    expect(res.status).toBe(200);
    expect((await staff.get('/api/users')).status).toBe(403);
  });

  it('stops staff from granting themselves permissions or editing staff', async () => {
    const { user: me, agent: staff } = await signedIn({ role: 'staff', permissions: ['patients.read', 'patients.write'] });
    const res = await staff.patch(`/api/users/${me._id}`).send({ permissions: ['billing.write'] });
    expect(res.status).toBe(403);
  });

  it('refuses permissions on client accounts', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    const created = await admin.post('/api/users').send(newClient);
    const res = await admin.patch(`/api/users/${created.body.user.id}`).send({ permissions: ['billing.read'] });
    expect(res.body.error.code).toBe('CANNOT_SET_PERMISSIONS');
  });

  it('deactivates a client and ends their sessions', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    const { user: client, agent: clientAgent } = await signedIn({ role: 'client' });
    const res = await admin.patch(`/api/users/${client._id}`).send({ isActive: false });
    expect(res.status).toBe(200);
    expect((await clientAgent.get('/api/auth/me')).status).toBe(401);
    expect((await clientAgent.post('/api/auth/refresh')).status).toBe(401);
  });

  it('prevents the admin from deactivating themselves', async () => {
    const { user, agent: admin } = await signedIn({ role: 'admin' });
    const res = await admin.patch(`/api/users/${user._id}`).send({ isActive: false });
    expect(res.body.error.code).toBe('CANNOT_DEACTIVATE_SELF');
  });

  it('removes an optional field when sent null, but keeps one identifier', async () => {
    const { agent: admin } = await signedIn({ role: 'admin' });
    const created = await admin.post('/api/users').send({ ...newClient, email: 'amine@example.com' });
    const id = created.body.user.id;
    const ok = await admin.patch(`/api/users/${id}`).send({ email: null });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBeUndefined();
    const bad = await admin.patch(`/api/users/${id}`).send({ phone: null });
    expect(bad.status).toBe(400);
  });
});

describe('password reset by staff', () => {
  it('issues a new temporary password and signs the client out', async () => {
    const { agent: staff } = await signedIn({ role: 'staff', permissions: ['patients.write'] });
    const { user: client, agent: clientAgent } = await signedIn({ role: 'client' });

    const res = await staff.post(`/api/users/${client._id}/reset-password`);
    expect(res.status).toBe(200);
    expect(res.body.temporaryPassword).toHaveLength(12);
    expect((await clientAgent.get('/api/auth/me')).status).toBe(401);

    const fresh = await User.findById(client._id);
    expect(fresh!.mustChangePassword).toBe(true);
    expect((await agent().post('/api/auth/login').send({ identifier: client.email, password: res.body.temporaryPassword })).status).toBe(200);
  });

  it('does not let staff reset the admin password', async () => {
    const { agent: staff } = await signedIn({ role: 'staff', permissions: ['patients.write'] });
    const { user: admin } = await signedIn({ role: 'admin' });
    expect((await staff.post(`/api/users/${admin._id}/reset-password`)).status).toBe(403);
  });
});
