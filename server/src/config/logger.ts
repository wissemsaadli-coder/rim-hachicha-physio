import { pino } from 'pino';
import { env, isProduction, isTest } from './env.js';

export const logger = pino({
  level: env.LOG_LEVEL ?? (isTest ? 'silent' : isProduction ? 'info' : 'debug'),
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.currentPassword',
      '*.newPassword',
      '*.passwordHash',
      '*.temporaryPassword',
      '*.appPassword',
      '*.appPasswordSealed',
      '*.accessToken',
      '*.accessTokenSealed',
      '*.refreshToken',
    ],
    censor: '[redacted]',
  },
  ...(isProduction || isTest
    ? {}
    : { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } } }),
});
