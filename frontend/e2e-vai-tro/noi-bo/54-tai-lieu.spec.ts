import { expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Trang tài liệu hệ thống: nội dung tĩnh, ba thẻ, dành cho quản trị viên. */
const TABS = [
  { name: 'Giao diện (UI)', first: '1. Tổng quan', last: '11. Cấu trúc thư mục' },
  { name: 'Hệ thống', first: 'Sơ đồ kết nối các service', last: '9. Tài liệu liên quan' },
  { name: 'Chạy local (CMD)', first: '1. Chuẩn bị một lần', last: '7. Lỗi thường gặp' },
];

for (const role of rolesWith('user:manage')) {
  test(`${role} đọc được cả ba phần tài liệu`, async ({ page, vaoVai }) => {
    await vaoVai(role, '/help');
    await expect(page.getByRole('heading', { level: 1, name: 'Tài liệu hệ thống' })).toBeVisible();
    await expect(page.getByRole('tab', { name: TABS[0].name })).toHaveAttribute('aria-selected', 'true');
    for (const tab of TABS) {
      await page.getByRole('tab', { name: tab.name }).click();
      const panel = page.getByRole('tabpanel', { name: tab.name });
      await expect(panel.getByRole('heading', { level: 2, name: tab.first })).toBeVisible();
      await expect(panel.getByRole('heading', { level: 2, name: tab.last })).toBeVisible();
      await expect(page.getByRole('tab', { selected: true })).toHaveText(tab.name);
      // Nội dung thẻ khác không còn trên trang.
      for (const other of TABS.filter((t) => t !== tab)) {
        await expect(panel.getByRole('heading', { level: 2, name: other.last, exact: true })).toHaveCount(0);
      }
    }
  });
}

test('mở tài liệu từ menu', async ({ page, vaoVai }) => {
  await vaoVai(rolesWith('user:manage')[0]);
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await nav.getByRole('link', { name: 'Quản trị' }).click();
  await nav.getByRole('link', { name: 'Tài liệu hệ thống' }).click();
  await expect(page).toHaveURL(/\/help$/);
  await expect(page.getByRole('heading', { level: 2, name: '3. Công nghệ' })).toBeVisible();
});

test('sơ đồ service và bảng sự kiện Kafka có nội dung', async ({ page, vaoVai }) => {
  await vaoVai(rolesWith('user:manage')[0], '/help');
  await page.getByRole('tab', { name: 'Hệ thống' }).click();
  const panel = page.getByRole('tabpanel');
  for (const service of ['master-service', 'trade-service', 'logistics-service', 'finance-service', 'platform-service']) {
    await expect(panel.locator('table').getByText(service).first(), service).toBeVisible();
  }
  await expect(panel.locator('svg').first()).toBeVisible();
});
