import { afterEach, describe, expect, it } from 'vitest';
import { DEMO_ACCOUNTS } from '../src/config/demo.js';
import { env } from '../src/config/env.js';
import { ClinicSettings } from '../src/models/ClinicSettings.js';
import { User } from '../src/models/User.js';
import { prepareDemo } from '../src/modules/demo/demoReset.js';
import { agent, createUser } from './helpers.js';

const HOUR = 3_600_000;

afterEach(() => {
  env.DEMO_MODE = false;
  env.DEMO_RESET_HOURS = 0;
});

describe('demo reset at startup', () => {
  it('fills an empty database, keeps recent data and starts afresh when it is old', async () => {
    env.DEMO_MODE = true;
    env.DEMO_RESET_HOURS = 24;
    const start = new Date();
    expect(await prepareDemo(start)).toBe('seeded');
    expect((await agent().get('/api/demo')).body.accounts).toHaveLength(DEMO_ACCOUNTS.length);

    const seeded = await User.countDocuments();
    await createUser({ role: 'client', email: 'visitor@example.com' });
    await ClinicSettings.updateOne({ key: 'clinic' }, { $set: { clinicName: 'Changed by a visitor' } });
    expect(await prepareDemo(new Date(start.getTime() + 23 * HOUR))).toBe('kept');
    expect(await User.countDocuments()).toBe(seeded + 1);

    expect(await prepareDemo(new Date(start.getTime() + 25 * HOUR))).toBe('reset');
    expect(await User.countDocuments()).toBe(seeded);
    expect((await ClinicSettings.findOne().lean())!.clinicName).not.toBe('Changed by a visitor');

    // A reset cut short leaves no date: the next start finishes the job.
    await ClinicSettings.updateOne({ key: 'clinic' }, { $unset: { demoSeededAt: 1 } });
    await User.deleteMany({ role: 'staff' });
    expect(await prepareDemo(start)).toBe('reset');
    expect(await User.countDocuments()).toBe(seeded);
  });

  it('never touches a real clinic, or a demo that did not ask for it', async () => {
    await createUser({ role: 'admin' });
    env.DEMO_MODE = true;
    env.DEMO_RESET_HOURS = 24;
    expect(await prepareDemo()).toBe('kept');
    expect(await User.countDocuments()).toBe(1);
    await User.deleteMany({});

    env.DEMO_RESET_HOURS = 0;
    expect(await prepareDemo()).toBe('kept');
    env.DEMO_MODE = false;
    env.DEMO_RESET_HOURS = 24;
    expect(await prepareDemo()).toBe('kept');
    expect(await User.countDocuments()).toBe(0);
  });
});

it('tells proxies not to keep API answers', async () => {
  expect((await agent().get('/api/auth/me')).headers['cache-control']).toBe('private, no-store');
  expect((await agent().get('/api/content/pages')).headers['cache-control']).toBe('public, max-age=60');
});
