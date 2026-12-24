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
const SALES_VISIBLE = ['Chứng từ', 'Lô hàng'];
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
    // Nhóm "Danh mục" thu gọn sẵn, phải mở ra mới thấy mục bên trong.
    await nav.getByRole('link', { name: 'Danh mục' }).click();
    await expect(nav.getByRole('link', { name: 'Đối tác' })).toBeVisible();
    // includeHidden: mục trong nhóm đang thu gọn cũng phải không tồn tại.
    for (const label of SALES_HIDDEN) {
      await expect(nav.getByRole('link', { name: label, includeHidden: true })).toHaveCount(0);
    }
  });

  test('gõ trực tiếp URL màn hình không có quyền thì chuyển về trang không có quyền', async ({ page }) => {
    // Sau đăng nhập trang nằm dưới /vi/ hoặc /en/ (nginx), nên dựng URL tương đối với trang hiện tại.
    await page.goto(new URL('users', page.url()).toString());
    await expect(page).toHaveURL(/\/forbidden$/);
    await expect(page.getByRole('heading', { name: 'Bạn không có quyền xem màn hình này' })).toBeVisible();
  });

  test('đổi chi nhánh làm việc cập nhật lựa chọn hiện tại', async ({ page }) => {
    const switcher = page.locator('xnk-branch-switcher');
    await expect(switcher).toBeVisible();

    const trigger = switcher.getByRole('button', { name: /^Chi nhánh làm việc:/ });
    test.skip((await trigger.count()) === 0, 'Tài khoản chỉ có một chi nhánh trong phạm vi, không có gì để đổi.');

    await trigger.click();
    const target = switcher.getByRole('option', { selected: false }).first();
    const targetName = (await target.locator('.xnk-branch__option-name').innerText()).trim();
    await target.click();

    await expect(trigger).toHaveAccessibleName(`Chi nhánh làm việc: ${targetName}`);
  });
});
