import supertest from 'supertest';
import { createApp } from '../src/app.js';
import type { Permission, Role } from '../src/config/permissions.js';
import { User } from '../src/models/User.js';

export const app = createApp();

export const PASSWORD = 'Sup3r-Secret-Pass';

let counter = 0;

export async function createUser(
  overrides: Partial<{
    role: Role;
    email: string;
    phone: string;
    password: string;
    permissions: Permission[];
    isActive: boolean;
    mustChangePassword: boolean;
    firstName: string;
    lastName: string;
  }> = {},
) {
  counter += 1;
  const { password = PASSWORD, ...rest } = overrides;
  const user = new User({
    role: 'client',
    firstName: 'Test',
    lastName: `User${counter}`,
    email: `user${counter}@example.com`,
    ...rest,
  });
  await user.setPassword(password);
  await user.save();
  return user;
}

/** A supertest agent that keeps cookies and sends the CSRF header. */
export function agent() {
  const a = supertest.agent(app);
  a.set('X-Requested-With', 'XMLHttpRequest');
  return a;
}

export async function loginAs(identifier: string, password = PASSWORD) {
  const a = agent();
  const res = await a.post('/api/auth/login').send({ identifier, password });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return a;
}

export async function signedIn(overrides: Parameters<typeof createUser>[0] = {}) {
  const user = await createUser(overrides);
  const a = await loginAs(user.email!);
  return { user, agent: a };
}
