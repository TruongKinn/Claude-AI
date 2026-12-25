import { defineConfig, devices } from '@playwright/test';

/**
 * Kiểm thử màn hình theo từng vai trò, chạy trên dữ liệu mẫu trong bộ nhớ (xnk-data-source = fixture).
 * Không cần Docker, backend, Keycloak hay mật khẩu; Playwright tự bật hai ứng dụng.
 * Chỉ kiểm lớp giao diện. Phân quyền thật ở backend do test API kiểm.
 * Chạy: npm run test:e2e:roles
 */
const NOIBO_PORT = 4310;
const DOITAC_PORT = 4311;
const isCI = !!process.env['CI'];

export default defineConfig({
  testDir: './e2e-vai-tro',
  outputDir: './test-results/vai-tro',
  fullyParallel: true,
  workers: isCI ? 2 : 4,
  forbidOnly: isCI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-vai-tro' }]],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    launchOptions: { slowMo: Number(process.env['E2E_SLOWMO'] ?? 0) },
  },
  projects: [
    { name: 'noi-bo', testDir: './e2e-vai-tro/noi-bo', use: { baseURL: `http://localhost:${NOIBO_PORT}` } },
    { name: 'doi-tac', testDir: './e2e-vai-tro/doi-tac', use: { baseURL: `http://localhost:${DOITAC_PORT}` } },
  ],
  webServer: [
    {
      command: `npx ng serve fe-noibo --port ${NOIBO_PORT} --live-reload=false`,
      url: `http://localhost:${NOIBO_PORT}`,
      reuseExistingServer: !isCI,
      timeout: 240_000,
    },
    {
      command: `npx ng serve fe-doitac --port ${DOITAC_PORT} --live-reload=false`,
      url: `http://localhost:${DOITAC_PORT}`,
      reuseExistingServer: !isCI,
      timeout: 240_000,
    },
  ],
});
