import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  /*
   * Screenshot baselines are platform-specific: font rasterisation differs
   * between macOS and the Linux CI runner, so committed darwin baselines would
   * fail every CI run for reasons that have nothing to do with the change.
   * `npm run test:visual` runs them explicitly; commit Linux baselines and
   * remove this ignore to bring them into CI.
   */
  testIgnore: process.env.VISUAL === 'true' ? [] : ['**/visual.spec.ts'],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  expect: { timeout: 5_000 },
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      // PW_CHANNEL=chrome runs against an installed Chrome instead of the bundled browser.
      use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL },
    },
  ],
  /*
   * `npm run test:e2e` builds first, so this serves the same static output that
   * ships. Reusing an existing server locally keeps the loop fast; CI always
   * starts its own.
   */
  webServer: {
    command: `npx astro preview --host 127.0.0.1 --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
