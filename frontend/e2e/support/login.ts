import type { Page } from '@playwright/test';

export interface LoginCredentials {
  username: string;
  password: string;
}

/**
 * Đọc tài khoản kiểm thử từ biến môi trường (ví dụ E2E_USERNAME, E2E_PASSWORD).
 * Không ghi thông tin đăng nhập trong mã nguồn.
 */
export function credentialsFromEnv(prefix = 'E2E'): LoginCredentials {
  const username = process.env[`${prefix}_USERNAME`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!username || !password) {
    throw new Error(`Thiếu biến môi trường ${prefix}_USERNAME hoặc ${prefix}_PASSWORD`);
  }
  return { username, password };
}

/**
 * Đăng nhập qua trang Keycloak (form mặc định: #username, #password, #kc-login).
 * Chỉ dùng cho môi trường kiểm thử cục bộ hoặc staging của dự án.
 */
export async function loginWithKeycloak(
  page: Page,
  credentials: LoginCredentials = credentialsFromEnv(),
): Promise<void> {
  await page.goto('/');
  await page.waitForURL(/\/realms\/xnk-(internal|partner)\//);
  await page.locator('#username').fill(credentials.username);
  await page.locator('#password').fill(credentials.password);
  await page.locator('#kc-login').click();
  // Chờ ứng dụng đổi xong mã ở /callback; chuyển trang sớm hơn sẽ làm mất phiên đăng nhập.
  await page.waitForURL((url) => !url.pathname.includes('/realms/') && !url.pathname.endsWith('/callback'));
}
