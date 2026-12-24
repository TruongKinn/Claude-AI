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
    // Đặt E2E_SLOWMO (mili giây) để mỗi thao tác chậm lại, dùng khi muốn nhìn trình duyệt chạy.
    // Đặt E2E_ACTION_TIMEOUT (mili giây) để thao tác không tìm thấy phần tử báo lỗi sớm, thay vì chờ hết thời hạn test.
    actionTimeout: Number(process.env['E2E_ACTION_TIMEOUT'] ?? 0),
    launchOptions: { slowMo: Number(process.env['E2E_SLOWMO'] ?? 0) },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
