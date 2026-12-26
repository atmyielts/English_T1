import { defineConfig, devices } from '@playwright/test';

// Mocked-network tests for the IELTS exam and review screens. Every Supabase
// call is answered from fixtures, so the suite runs without a backend.
const PORT = 5123;

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts$/,
  timeout: 45_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'on-first-retry', ...devices['Desktop Chrome'], locale: 'en-GB' },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: process.env.PW_REUSE_SERVER === '1',
    timeout: 90_000,
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: 'ielts-route-smoke-anon-key',
      VITE_PLATFORM_URL: '',
      VITE_AUTH_COOKIE_DOMAIN: '',
      VITE_AUTH_SHARED_COOKIE: 'false',
    },
  },
});
