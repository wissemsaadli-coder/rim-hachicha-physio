import { defineConfig } from '@playwright/test';

// Uses the repository's own Playwright: run `npm ci` at the root first.
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.mjs',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: 'http://localhost:4310', browserName: 'chromium' },
  webServer: { command: 'node build.mjs && node serve.mjs', env: { PORT: '4310', SITE_URL: 'https://site.test' }, url: 'http://localhost:4310', reuseExistingServer: false },
});
