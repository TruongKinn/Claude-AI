import { expect, test } from '@playwright/test';
import { loginWithKeycloak } from './support/login';

/**
 * US1 (quickstart mục 4): menu ẩn theo quyền, màn hình không đủ quyền bị chặn, đổi chi nhánh làm việc.
 *
 * Tài khoản đăng nhập lấy từ E2E_USERNAME và E2E_PASSWORD. Theo quickstart, đây là tài khoản kinh doanh (ví dụ kd.hn):
 * có chứng từ, lô hàng, đối tác; không có quản trị người dùng và công nợ.
 * Chỉ chạy khi stack đã lên (docker compose, mặc định https://noibo.localhost).
 * Lớp giao diện chỉ ẩn menu; phần chặn thật do backend (403) và được kiểm ở test API.
 */

const NAV_LABEL = 'Điều hướng chính';
const SALES_VISIBLE = ['Chứng từ', 'Lô hàng', 'Đối tác'];
const SALES_HIDDEN = ['Người dùng', 'Công nợ'];

test.describe('US1 phạm vi và quyền trên giao diện', () => {
  test.beforeEach(async ({ page }) => {
    await loginWithKeycloak(page);
  });

  test('menu hiện đúng các mục có quyền và ẩn các mục còn lại', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: NAV_LABEL });
    for (const label of SALES_VISIBLE) {
      await expect(nav.getByRole('link', { name: label })).toBeVisible();
    }
    for (const label of SALES_HIDDEN) {
      await expect(nav.getByRole('link', { name: label })).toHaveCount(0);
    }
  });

  test('gõ trực tiếp URL màn hình không có quyền thì chuyển về trang không có quyền', async ({ page }) => {
    // Sau đăng nhập trang nằm dưới /vi/ hoặc /en/ (nginx), nên dựng URL tương đối với trang hiện tại.
    await page.goto(new URL('nguoi-dung', page.url()).toString());
    await expect(page).toHaveURL(/\/forbidden$/);
    await expect(page.getByRole('heading', { name: 'Bạn không có quyền xem màn hình này' })).toBeVisible();
  });

  test('đổi chi nhánh làm việc cập nhật lựa chọn hiện tại', async ({ page }) => {
    const switcher = page.locator('nz-select[aria-label="Branch"]');
    await expect(switcher).toBeVisible();

    const disabled = await switcher.locator('.ant-select-disabled').count();
    test.skip(disabled > 0, 'Tài khoản chỉ có một chi nhánh trong phạm vi, không có gì để đổi.');

    await switcher.click();
    const options = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option');
    const target = options.nth(1);
    await expect(target).toBeVisible({ timeout: 10_000 });
    const targetLabel = (await target.innerText()).trim();
    await target.click();

    await expect(switcher.locator('.ant-select-selection-item')).toHaveText(targetLabel);
  });
});
