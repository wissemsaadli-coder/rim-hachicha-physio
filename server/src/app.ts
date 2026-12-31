import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { csrfGuard } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { demoRouter } from './modules/demo/demo.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { statsRouter } from './modules/stats/stats.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { messagingRouter } from './modules/messaging/messaging.routes.js';
import { billingRouter } from './modules/billing/billing.routes.js';
import { treatmentRouter } from './modules/treatment/treatment.routes.js';
import { appointmentsRouter } from './modules/appointments/appointments.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { scheduleRouter } from './modules/schedule/schedule.routes.js';
import { settingsRouter } from './modules/settings/settings.routes.js';
import { contentAdminRouter, mediaAdminRouter, mediaFileRouter, publicContentRouter } from './modules/content/content.routes.js';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY);

  app.use(
    helmet({
      // The API only serves JSON; the strictest policy is fine.
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGINS.includes(origin)),
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-Requested-With', 'Accept-Language'],
      maxAge: 600,
    }),
  );
  app.use(compression());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Answers hold personal data: no proxy or CDN in front of the API may keep a copy.
  // The few public routes (website content, images) set their own header.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'up' : 'down' });
  });

  // Images and videos of the public site: read-only and cached, kept out of the API rate limit.
  app.use('/api/media', mediaFileRouter);

  app.use('/api', apiLimiter, csrfGuard);
  app.use('/api/content', publicContentRouter);
  app.use('/api/admin/content', contentAdminRouter);
  app.use('/api/media', mediaAdminRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/demo', demoRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/schedule', scheduleRouter);
  app.use('/api/appointments', appointmentsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/treatment', treatmentRouter);
  app.use('/api/invoices', billingRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/audit', auditRouter);
  app.use('/api/messaging', messagingRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
