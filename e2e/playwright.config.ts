import { defineConfig, devices } from '@playwright/test';
import { API_PORT, BASE_URL, WEB_PORT, apiEnv } from './env';

const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',
  // The flows share one database and build on each other's records.
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    locale: 'fr-FR',
    timezoneId: 'Africa/Tunis',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /public-site/ },
  ],
  webServer: [
    {
      // Fresh database, first admin, starter website content, then the API.
      command:
        'node e2e/scripts/reset-db.mjs && npm run --silent seed:admin -w server && npm run --silent seed:content -w server && npm exec -w server -- tsx src/index.ts',
      cwd: '..',
      env: apiEnv,
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'pipe',
    },
    {
      command: `npm exec -w client -- vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      cwd: '..',
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}` },
      url: BASE_URL,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
