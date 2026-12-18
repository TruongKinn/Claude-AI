import { expect, test } from '@playwright/test';
import { credentialsFromEnv, loginWithKeycloak } from './support/login';

/**
 * US6 (quickstart mục US6): cổng đối tác (doitac.localhost, realm xnk-partner, giao diện tiếng Anh).
 * - Menu chỉ có mục của đối tác; không có quản trị, danh mục, duyệt.
 * - Đơn hàng chỉ đọc; chứng từ chỉ tải được tệp đã quét sạch (CLEAN).
 * Tài khoản lấy từ E2E_PARTNER_USERNAME và E2E_PARTNER_PASSWORD; địa chỉ từ E2E_PARTNER_BASE_URL
 * (mặc định https://doitac.localhost). Chỉ chạy khi stack đã lên. Không ghi thông tin đăng nhập trong mã nguồn.
 */

const PARTNER_BASE_URL = process.env['E2E_PARTNER_BASE_URL'] ?? 'https://doitac.localhost';
// Nhãn aria của khung chung (shared-ui) hiện là tiếng Việt; xem báo cáo về việc đưa vào i18n.
const NAV_LABEL = 'Điều hướng chính';
const PARTNER_NAV = ['Overview', 'Orders', 'Documents'];
const INTERNAL_ONLY = ['Users', 'Branches', 'Products', 'Partners', 'Catalog', 'Approvals', 'Admin'];

test.describe('US6 cổng đối tác', () => {
  test.use({ baseURL: PARTNER_BASE_URL, ignoreHTTPSErrors: true });

  test.beforeEach(async ({ page }) => {
    await loginWithKeycloak(page, credentialsFromEnv('E2E_PARTNER'));
  });

  test('đăng nhập qua realm xnk-partner và vào tổng quan bằng tiếng Anh', async ({ page }) => {
    await expect(page).toHaveURL(/\/en\/?$/);
    await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible();
  });

  test('menu chỉ có mục đối tác, không có chức năng nội bộ', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: NAV_LABEL });
    for (const label of PARTNER_NAV) {
      await expect(nav.getByRole('link', { name: label })).toBeVisible();
    }
    for (const label of INTERNAL_ONLY) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toHaveCount(0);
    }
  });

  test('đơn hàng là màn hình chỉ đọc, không có nút tạo, sửa, duyệt', async ({ page }) => {
    await page.goto(new URL('orders', page.url()).toString());
    await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
    for (const label of ['Create', 'Submit', 'Approve', 'Reject', 'Edit']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
    }
  });

  test('chứng từ chưa quét xong hoặc nhiễm mã độc không có nút tải', async ({ page }) => {
    await page.goto(new URL('documents', page.url()).toString());
    await expect(page.getByRole('heading', { name: 'Documents' })).toBeVisible();

    const rows = page.locator('tbody tr');
    const count = await rows.count();
    for (let i = 0; i < count; i += 1) {
      const row = rows.nth(i);
      const text = (await row.innerText()).trim();
      if (text.includes('Checking file') || text.includes('Not available for download')) {
        await expect(row.getByRole('button', { name: 'Download' })).toHaveCount(0);
      }
    }
  });

  test('gõ trực tiếp URL nội bộ thì không mở được màn hình', async ({ page }) => {
    await page.goto(new URL('shipments', page.url()).toString());
    await expect(page).toHaveURL(/\/en\/?$/);
    await expect(page.getByRole('heading', { name: /^Hello/ })).toBeVisible();
  });
});
