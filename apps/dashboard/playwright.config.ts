import { defineConfig, devices } from '@playwright/test';

// Own ports and the API tests' database, so it can run beside `npm run dev`.
const API = 'http://localhost:3334';
const DASHBOARD = 'http://localhost:3002';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: DASHBOARD, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    {
      name: 'desktop',
      // BROWSER_CHANNEL=chrome uses the Chrome that is installed instead of Playwright's own.
      use: { ...devices['Desktop Chrome'], channel: process.env.BROWSER_CHANNEL },
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], colorScheme: 'dark', channel: process.env.BROWSER_CHANNEL },
    },
  ],
  webServer: [
    {
      command: 'npm run migration:run && node --import tsx/esm bin/server.ts',
      cwd: '../api',
      url: `${API}/health`,
      timeout: 120_000,
      env: {
        NODE_ENV: 'development',
        HOST: 'localhost',
        PORT: '3334',
        API_URL: API,
        APP_URL: DASHBOARD,
        // Made by the API tests the first time they run.
        DB_DATABASE: process.env.DB_DATABASE ?? 'mockflow_test',
        CACHE_PREFIX: 'mockflow:browser-test:',
        // Nothing is mailed from a test.
        BREVO_API_KEY: '',
        MAILTRAP_TOKEN: '',
        SMTP_HOST: '',
      },
    },
    {
      command: 'npx next build && npx next start --port 3002',
      url: DASHBOARD,
      timeout: 300_000,
      env: { NEXT_PUBLIC_API_URL: API },
    },
  ],
});
