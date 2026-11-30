import { defineConfig, devices } from '@playwright/test';

// The pad in a real Moodle (the local Docker test site), by hand: `npm run test:moodle` (docs/TESTING-MOODLE.md). Not part of `npm run e2e` and never run in CI: it needs Moodle up and a saved login.
// The scripts a question loads come from the dev server on port 5199.
export default defineConfig({
  testDir: 'e2e-moodle',
  testMatch: '**/*.e2e.ts',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  webServer: { command: 'npm run build:host && npx vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: true },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
