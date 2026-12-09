import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the production build (`vite preview`).
 * Locally they use the installed Google Chrome (set PW_CHANNEL=msedge or leave empty for bundled
 * Chromium); in CI they use Playwright's bundled Chromium (`npx playwright install chromium`).
 */
// PW_BASE_URL=https://<site> runs the suite against a deployment instead of a local preview.
const remote = process.env.PW_BASE_URL;
const channel = process.env.PW_CHANNEL ?? (process.env.CI ? undefined : 'chrome');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Live video playback and Argon2 hashing are CPU-heavy; more workers make timing flaky.
  workers: process.env.CI ? 2 : 3,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: remote ?? 'http://localhost:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Requests a service worker answers bypass page.route(); pwa.spec.js turns it back on.
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) } }],
  webServer: remote ? undefined : {
    // Production build + preview, with the real API on an in-memory database (e2e/serve.mjs).
    command: 'npm run build && node e2e/serve.mjs',
    // One Node process serves pages, the API, password hashing and upstream lookups (DNS) for all
    // workers; libuv's default 4 threads let slow lookups stall page loads under parallel tests.
    env: { UV_THREADPOOL_SIZE: '16' },
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
