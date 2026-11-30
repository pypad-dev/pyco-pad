import { defineConfig, devices } from '@playwright/test';

// End-to-end tests: the real pad in real browsers (docs/TESTING-BROWSERS.md). `npm run e2e` runs them all; `npm run e2e -- --project=webkit` one browser.
// The pad is served by Vite on a port of its own. Skulpt is a large script, so the first run in each browser is slow. E2E_BASE=<address> tests a pad that is already served
// (for the built files: `npm run build`, `npx vite preview --port 5198`, then `E2E_BASE=http://localhost:5198 npm run e2e -- e2e/kernel.e2e.ts`).
const external = process.env.E2E_BASE;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: external ?? 'http://localhost:5199', trace: 'retain-on-failure' },
  webServer: external ? undefined : { command: 'npm run build:host && npx vite --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    // Phone-sized screens with touch: layout only (the keyboard tests need a keyboard)
    { name: 'iphone', use: { ...devices['iPhone 14'] }, testMatch: '**/layout.e2e.ts' },
    { name: 'pixel', use: { ...devices['Pixel 7'] }, testMatch: '**/layout.e2e.ts' },
  ],
});
