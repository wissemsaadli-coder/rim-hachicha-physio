/**
 * Real-time updates over Socket.IO.
 *
 * The server only ever pushes; it ignores anything a browser sends. A socket
 * is signed in with the same httpOnly access-token cookie as the API (which is
 * why the socket lives under /api), or with the phone app's access token sent as
 * `auth.token`, and joins private rooms:
 *   user:<id>        what concerns this person only (their notifications, their file)
 *   perm:<permission> what every team member holding that permission may see
 *   all              signed-in users, for changes without personal data (free seats)
 *
 * Events carry ids, never names or medical details: browsers refetch what they
 * need through the API, which applies the usual permission checks.
 */
import type { Server as HttpServer, IncomingMessage } from 'node:http';
import { parse as parseCookies } from 'cookie';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { effectivePermissions, type Permission } from '../config/permissions.js';
import { ACCESS_COOKIE, verifyAccessToken } from '../modules/auth/tokens.js';
import { User } from '../models/User.js';

export const SOCKET_PATH = '/api/socket';

export type RealtimeEvent =
  | 'notification:new'
  | 'appointments:changed'
  | 'slots:changed'
  | 'treatment:changed'
  | 'invoices:changed'
  | 'patients:changed'
  | 'settings:changed';

const room = {
  user: (id: string) => `user:${id}`,
  permission: (p: Permission) => `perm:${p}`,
  all: 'all',
};

let io: Server | null = null;

function accessCookie(req: IncomingMessage): string | undefined {
  return parseCookies(req.headers.cookie ?? '')[ACCESS_COOKIE];
}

/** The signed-in user behind a handshake, or null. Same rules as the API middleware. */
async function authenticateHandshake(req: IncomingMessage, appToken: unknown) {
  const token = typeof appToken === 'string' ? appToken : accessCookie(req);
  if (!token) return null;
  const payload = verifyAccessToken(token);
  if (!payload) return null;
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.isActive || user.mustChangePassword || user.tokenVersion !== payload.tv) return null;
  return { user, expiresAt: (payload.exp ?? 0) * 1000 };
}

export function initRealtime(server: HttpServer): Server {
  io = new Server(server, {
    path: SOCKET_PATH,
    serveClient: false,
    cors: { origin: env.CORS_ORIGINS, credentials: true },
    // Browsers send the cookie with any cross-site WebSocket: only our own pages may connect with it.
    // The phone app announces an origin of its own but has no cookie; it must then give its token.
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      callback(null, !origin || env.CORS_ORIGINS.includes(origin) || !accessCookie(req));
    },
    // Nothing useful ever comes from the client, except the app's token.
    maxHttpBufferSize: 2048,
  });

  io.use(async (socket, next) => {
    try {
      const auth = await authenticateHandshake(socket.request, socket.handshake.auth.token);
      if (!auth) return next(new Error('UNAUTHORIZED'));
      socket.data.userId = String(auth.user._id);
      socket.data.permissions = effectivePermissions(auth.user);
      socket.data.expiresAt = auth.expiresAt;
      next();
    } catch (err) {
      logger.error({ err }, 'Socket authentication failed');
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, permissions, expiresAt } = socket.data as { userId: string; permissions: Permission[]; expiresAt: number };
    void socket.join([room.all, room.user(userId), ...permissions.map(room.permission)]);
    // The socket lives no longer than the access token it was opened with; the
    // browser refreshes its session and reconnects.
    const timer = setTimeout(() => {
      socket.emit('session:expired');
      socket.disconnect(true);
    }, Math.max(expiresAt - Date.now(), 0));
    socket.on('disconnect', () => clearTimeout(timer));
  });

  return io;
}

/** Disconnects every browser so the HTTP server can close; they reconnect to the next instance. */
export function closeRealtime(): void {
  io?.disconnectSockets(true);
  io = null;
}

function emit(rooms: string[], event: RealtimeEvent, payload: Record<string, unknown> = {}) {
  if (!io || rooms.length === 0) return;
  io.to(rooms).emit(event, payload);
}

/** Pushes to the people concerned. Safe to call when real time is off (tests, scripts). */
export const realtime = {
  toUser(userId: unknown, event: RealtimeEvent, payload?: Record<string, unknown>) {
    emit([room.user(String(userId))], event, payload);
  },

  /** Closes a user's sockets, e.g. after a logout everywhere, a deactivation or new permissions. */
  disconnectUser(userId: unknown) {
    io?.in(room.user(String(userId))).disconnectSockets(true);
  },

  appointmentsChanged(patientId: unknown) {
    const id = String(patientId);
    emit([room.permission('appointments.read'), room.user(id)], 'appointments:changed', { patientId: id });
    emit([room.all], 'slots:changed');
  },

  scheduleChanged() {
    emit([room.all], 'slots:changed');
  },

  treatmentChanged(patientId: unknown) {
    const id = String(patientId);
    emit([room.permission('sessions.read'), room.user(id)], 'treatment:changed', { patientId: id });
  },

  invoicesChanged(patientId: unknown) {
    const id = String(patientId);
    emit([room.permission('billing.read'), room.user(id)], 'invoices:changed', { patientId: id });
  },

  patientsChanged() {
    emit([room.permission('patients.read')], 'patients:changed');
  },

  settingsChanged() {
    emit([room.all], 'settings:changed');
  },
};
