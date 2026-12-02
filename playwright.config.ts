import { defineConfig, devices } from '@playwright/test';

const appUrl = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: appUrl,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build:client && npm exec -- vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: appUrl,
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
