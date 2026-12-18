import { defineConfig, devices } from '@playwright/test';

// Mocked-network browser tests for English Hub's result cards. No Supabase is
// needed. Two dev servers: the share switch on (5185) and off (5186, the
// production default), so both states are covered.
const ON = 5185;
const OFF = 5186;
const env = (share: 'true' | 'false') => ({
  VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
  VITE_SUPABASE_ANON_KEY: 'english-hub-share-smoke-anon-key',
  VITE_PLATFORM_URL: 'http://127.0.0.1:4100',
  VITE_AUTH_COOKIE_DOMAIN: '',
  VITE_RESULT_SHARE_CARDS: share,
});

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /.*\.spec\.ts$/,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'retain-on-failure', ...devices['Desktop Chrome'] },
  projects: [
    { name: 'share-on', use: { baseURL: `http://127.0.0.1:${ON}` }, grepInvert: /switch off/ },
    { name: 'share-off', use: { baseURL: `http://127.0.0.1:${OFF}` }, grep: /switch off/ },
  ],
  webServer: [
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${ON} --strictPort`,
      url: `http://127.0.0.1:${ON}`,
      reuseExistingServer: process.env.PW_REUSE_SERVER === '1',
      timeout: 90_000,
      env: env('true'),
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${OFF} --strictPort`,
      url: `http://127.0.0.1:${OFF}`,
      reuseExistingServer: process.env.PW_REUSE_SERVER === '1',
      timeout: 90_000,
      env: env('false'),
    },
  ],
});
