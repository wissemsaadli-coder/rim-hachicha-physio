/**
 * One place for the settings shared by the Playwright config, the servers it
 * starts and the tests. Ports differ from the dev ones so a running dev stack
 * is never touched, and the database name must end in "-e2e" because
 * scripts/reset-db.mjs drops it before every run.
 */
export const API_PORT = Number(process.env.E2E_API_PORT ?? 4100);
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5273);
export const BASE_URL = `http://localhost:${WEB_PORT}`;
export const MONGODB_URI = process.env.E2E_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/physio-platform-e2e';

export const ADMIN = {
  email: 'admin.e2e@example.com',
  initialPassword: 'Initial-Pass-2026',
  password: 'Clinic-Admin-E2E-2026',
};

/** Environment of the API process. Secrets here are throwaway test values. */
export const apiEnv = {
  NODE_ENV: 'development',
  PORT: String(API_PORT),
  MONGODB_URI,
  JWT_ACCESS_SECRET: 'e2e-access-secret-0123456789-abcdefghijklmnop',
  JWT_REFRESH_SECRET: 'e2e-refresh-secret-0123456789-abcdefghijklmno',
  CORS_ORIGINS: BASE_URL,
  CLINIC_TIMEZONE: 'Africa/Tunis',
  LOG_LEVEL: 'warn',
  // Nothing leaves the test run: messages are queued but never sent.
  MESSAGING_WORKER: 'false',
  SEED_ADMIN_EMAIL: ADMIN.email,
  SEED_ADMIN_PASSWORD: ADMIN.initialPassword,
  SEED_ADMIN_FIRST_NAME: 'Hela',
  SEED_ADMIN_LAST_NAME: 'Karoui',
};
