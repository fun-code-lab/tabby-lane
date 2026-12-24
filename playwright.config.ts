import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4173);
const BASE_URL = `http://127.0.0.1:${String(PORT)}/tabby-lane/`;

// Headless browsers have no GPU: ask for a software WebGL so Phaser gets a real context.
const chromiumArgs = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  outputDir: 'test-results',
  retries: 0,
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx tsx e2e/serve.ts',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 30_000,
    env: { E2E_PORT: String(PORT) },
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /touch\.spec\.ts|performance\.spec\.ts/, // DECISIONS #20: touch runs in mobile Chromium only; the throttled frame rate runs there too
      use: { ...devices['Desktop Chrome'], launchOptions: { args: chromiumArgs } },
    },
    {
      name: 'firefox',
      testIgnore: /touch\.spec\.ts|box-trip-fps\.spec\.ts|performance\.spec\.ts/,
      use: {
        ...devices['Desktop Firefox'],
        // Headless Firefox on the Linux runners has no WebGL: CI runs it headed, under xvfb.
        headless: !process.env.CI,
        launchOptions: {
          firefoxUserPrefs: {
            'webgl.force-enabled': true,
            // xvfb has no window manager to confirm full screen: do not wait for the window.
            ...(process.env.CI ? { 'full-screen-api.ignore-widgets': true } : {}),
          },
        },
      },
    },
    {
      // DECISIONS #20: mobile emulation only in Chromium.
      name: 'mobile-chromium',
      testIgnore: /box-trip-fps\.spec\.ts/, // the frame rate is measured in desktop Chromium only
      use: {
        ...devices['Pixel 7 landscape'],
        hasTouch: true,
        launchOptions: { args: chromiumArgs },
      },
    },
  ],
});
