import { defineConfig, devices } from '@playwright/test';

// Kiểm thử đầu cuối trên môi trường đã chạy (docker compose). Biến môi trường:
// E2E_BASE_URL (mặc định https://noibo.localhost), E2E_USERNAME, E2E_PASSWORD.
const baseURL = process.env['E2E_BASE_URL'] ?? 'https://noibo.localhost';
const isCI = !!process.env['CI'];

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts/,
  // Các test dùng chung một tài khoản; đăng nhập song song bị Keycloak khóa tạm (chống dò mật khẩu),
  // nên chạy lần lượt.
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    ignoreHTTPSErrors: true,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
