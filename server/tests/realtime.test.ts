import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { DateTime } from 'luxon';
import type { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AvailabilityRule } from '../src/models/AvailabilityRule.js';
import { Notification } from '../src/models/Notification.js';
import { SOCKET_PATH, initRealtime } from '../src/realtime/realtime.js';
import { PASSWORD, agent, app, createUser } from './helpers.js';

const ORIGIN = 'http://localhost:5173';
const TZ = 'Africa/Tunis';
const tomorrowAt = (time: string) =>
  DateTime.fromISO(`${DateTime.now().setZone(TZ).plus({ days: 1 }).toISODate()}T${time}`, { zone: TZ }).toUTC().toISO()!;

let http: HttpServer;
let io: Server;
let url = '';
const sockets: Socket[] = [];

beforeAll(async () => {
  http = createServer(app);
  io = initRealtime(http);
  await new Promise<void>((resolve) => http.listen(0, resolve));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
});

afterEach(() => {
  for (const s of sockets.splice(0)) s.disconnect();
});

afterAll(async () => {
  await io.close();
});

/** Signs in through the API and returns the agent plus its access cookie. */
async function signIn(overrides: Parameters<typeof createUser>[0] = {}) {
  const user = await createUser(overrides);
  const a = agent();
  const res = await a.post('/api/auth/login').send({ identifier: user.email, password: PASSWORD });
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.map((c) => c.split(';')[0]).join('; ');
  return { user, agent: a, cookie };
}

/** Opens a socket; resolves once connected, rejects with the server's refusal. */
function open(cookie?: string, origin = ORIGIN): Promise<Socket> {
  const socket = connect(url, {
    path: SOCKET_PATH,
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: { ...(cookie ? { cookie } : {}), origin },
  });
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

/** Collects every event a socket receives. */
function record(socket: Socket) {
  const events: { event: string; payload: Record<string, unknown> }[] = [];
  socket.onAny((event: string, payload: Record<string, unknown>) => events.push({ event, payload }));
  return events;
}

const settle = () => new Promise((r) => setTimeout(r, 150));

describe('real-time updates', () => {
  it('refuses sockets without a valid session or from another site', async () => {
    await expect(open()).rejects.toThrow('UNAUTHORIZED');
    await expect(open('access_token=forged.token.value')).rejects.toThrow('UNAUTHORIZED');
    const { cookie } = await signIn();
    await expect(open(cookie, 'https://evil.example')).rejects.toThrow();
    const pending = await signIn({ mustChangePassword: true });
    await expect(open(pending.cookie)).rejects.toThrow('UNAUTHORIZED');
    await expect(open(cookie)).resolves.toBeDefined();
  });

  it('accepts the phone app with its token, from any origin but never with a browser cookie', async () => {
    const { cookie } = await signIn();
    const token = /access_token=([^;]+)/.exec(cookie)![1]!;
    const fromApp = (auth: Record<string, unknown>, extraHeaders: Record<string, string> = {}) => {
      const socket = connect(url, { path: SOCKET_PATH, transports: ['websocket'], reconnection: false, auth, extraHeaders: { origin: url, ...extraHeaders } });
      sockets.push(socket);
      return new Promise((resolve, reject) => {
        socket.on('connect', () => resolve(socket));
        socket.on('connect_error', reject);
      });
    };
    await expect(fromApp({ token })).resolves.toBeDefined();
    await expect(fromApp({})).rejects.toThrow('UNAUTHORIZED');
    await expect(fromApp({ token: 'forged.token.value' })).rejects.toThrow('UNAUTHORIZED');
    await expect(fromApp({ token }, { cookie })).rejects.toThrow();
  });

  it('pushes a booking request to the team, and only seat counts to other patients', async () => {
    await AvailabilityRule.create({ weekdays: [1, 2, 3, 4, 5, 6, 7], startTime: '14:00', isActive: true });
    const admin = await signIn({ role: 'admin' });
    const frontDesk = await signIn({ role: 'staff', permissions: ['appointments.read', 'appointments.write'] });
    const billingOnly = await signIn({ role: 'staff', permissions: ['billing.read'] });
    const patient = await signIn();
    const otherPatient = await signIn();
    const [adminEvents, deskEvents, billingEvents, patientEvents, otherEvents] = await Promise.all(
      [admin, frontDesk, billingOnly, patient, otherPatient].map(async (u) => record(await open(u.cookie))),
    );

    const res = await patient.agent.post('/api/appointments/requests').send({ start: tomorrowAt('14:00') });
    expect(res.status).toBe(201);
    await settle();

    for (const events of [adminEvents!, deskEvents!]) {
      const note = events.find((e) => e.event === 'notification:new');
      expect(note?.payload.notification).toMatchObject({ type: 'appointment.requested' });
      expect(note?.payload.notification).not.toHaveProperty('recipient');
      expect(note?.payload.notification).not.toHaveProperty('readAt');
      expect(events.some((e) => e.event === 'appointments:changed')).toBe(true);
    }
    expect(billingEvents!.map((e) => e.event)).toEqual(['slots:changed']);
    expect(patientEvents!.map((e) => e.event).sort()).toEqual(['appointments:changed', 'slots:changed']);
    // Another patient learns that seats changed, nothing about who or whose appointment.
    expect(otherEvents).toEqual([{ event: 'slots:changed', payload: {} }]);
  });

  it('respects the notification types a person turned off', async () => {
    await AvailabilityRule.create({ weekdays: [1, 2, 3, 4, 5, 6, 7], startTime: '15:00', isActive: true });
    const admin = await signIn({ role: 'admin' });
    const settings = await admin.agent.patch('/api/auth/me').send({ notificationSettings: { mutedTypes: ['appointment.requested'], sound: false } });
    expect(settings.body.user.notificationSettings).toEqual({ sound: false, desktop: false, mutedTypes: ['appointment.requested'], email: true, whatsapp: true });
    const events = record(await open(admin.cookie));
    const patient = await signIn();
    await patient.agent.post('/api/appointments/requests').send({ start: tomorrowAt('15:00') });
    await settle();
    expect(events.some((e) => e.event === 'notification:new')).toBe(false);
    expect(await Notification.countDocuments({ recipient: admin.user._id })).toBe(0);
    expect((await admin.agent.patch('/api/auth/me').send({ notificationSettings: { mutedTypes: ['nope'] } })).status).toBe(400);
  });

  it('closes the sockets of a user whose sessions are revoked', async () => {
    const patient = await signIn();
    const socket = await open(patient.cookie);
    const closed = new Promise<string>((resolve) => socket.on('disconnect', resolve));
    const res = await patient.agent.post('/api/auth/change-password').send({ currentPassword: PASSWORD, newPassword: 'An0ther-Strong-Pass' });
    expect(res.status).toBe(204);
    expect(await closed).toBe('io server disconnect');
  });
});
