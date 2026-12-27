import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4175',
    browserName: 'chromium',
    launchOptions: {
      executablePath: process.env.NOTEHUB_TEST_BROWSER,
      args: process.env.NOTEHUB_TEST_BROWSER_ARGS
        ? (JSON.parse(process.env.NOTEHUB_TEST_BROWSER_ARGS) as string[])
        : ['--no-sandbox'],
    },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview:fixture -- --port 4175 --strictPort',
    url: 'http://127.0.0.1:4175',
    reuseExistingServer: false,
  },
  reporter: [
    ['list'],
    ['json', { outputFile: 'evidence/playwright-results.json' }],
  ],
});
