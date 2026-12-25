import type { Page } from '@playwright/test';
import { can, expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Tỷ giá: danh sách, nhập tay, nhập CSV (US5, FR-019, FR-020, research R13). */
const modal = (page: Page) => page.locator('.xnk-form-modal');
const rows = (page: Page) => page.locator('xnk-rate-list-page tbody tr:not(.ant-table-placeholder)');
const row = (page: Page, date: string, currency: string) =>
  rows(page).filter({ hasText: date }).filter({ hasText: currency });
const rateInput = (page: Page) => modal(page).getByPlaceholder('25400.5000');
const save = (page: Page) => modal(page).getByRole('button', { name: 'Lưu tỷ giá' });
const staleNotice = (page: Page) => page.getByText(/Tỷ giá mới nhất đã quá hạn cập nhật/);

async function chooseCurrency(page: Page, code: string): Promise<void> {
  const select = modal(page).locator('nz-select');
  await select.click();
  await page.locator(`.ant-select-item-option[title="${code}"]`).click();
  await expect(select).toContainText(code);
  // Chờ danh sách chọn đóng hẳn, tránh lần chọn sau gặp hai danh sách cùng lúc.
  await expect(page.locator('.ant-select-item-option')).toHaveCount(0);
}

async function setDate(page: Page, date: string): Promise<void> {
  const input = page.locator('nz-date-picker[aria-label="Ngày áp dụng tỷ giá"] input');
  await input.click();
  await input.fill(date);
  // Chọn trên lịch thay vì nhấn Enter: Enter gửi luôn cả biểu mẫu (test riêng ở 32-bieu-thue).
  await page.locator('.ant-picker-dropdown .ant-picker-cell-selected').click();
  // Chờ lịch đóng hẳn để lần chọn ngày sau không gặp hai lịch cùng lúc.
  await expect(page.locator('.ant-picker-dropdown')).toHaveCount(0);
  await expect(input).toHaveValue(date);
}

for (const role of rolesWith('finance:view')) {
  const manage = can(role, 'rate:manage');

  test(`${role}: xem tỷ giá, ${manage ? 'có' : 'không có'} nút Nhập CSV và Nhập tỷ giá`, async ({ page, vaoVai }) => {
    await vaoVai(role, '/exchange-rates');
    await expect(rows(page)).toHaveCount(4);
    await expect(row(page, '16/12/2026', 'USD').locator('td')).toHaveText([
      '16/12/2026', 'USD', '25,400.5', 'MANUAL', 'Có', '',
    ]);
    await expect(row(page, '18/12/2026', 'USD')).toContainText('Mang sang từ ngày trước vì nguồn lỗi');
    await expect(row(page, '17/12/2026', 'EUR')).not.toContainText('Mang sang');
    await expect(page.getByRole('link', { name: 'Nhập CSV' })).toHaveCount(manage ? 1 : 0);
    await expect(page.getByRole('link', { name: 'Nhập tỷ giá' })).toHaveCount(manage ? 1 : 0);
  });
}

test.describe('Tỷ giá: lọc và cảnh báo', () => {
  test('lọc theo đồng tiền và khoảng ngày rồi xóa lọc', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', '/exchange-rates');
    const bar = page.locator('xnk-filter-bar');
    const apply = bar.getByRole('button', { name: 'Lọc', exact: true });
    await bar.getByPlaceholder('Đồng tiền (ví dụ USD)').fill('USD');
    await apply.click();
    await expect(rows(page)).toHaveCount(3);
    await bar.getByPlaceholder('Từ ngày (YYYY-MM-DD)').fill('2026-12-17');
    await bar.getByPlaceholder('Đến ngày (YYYY-MM-DD)').fill('2026-12-17');
    await apply.click();
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText('25,420');
    await bar.getByPlaceholder('Đồng tiền (ví dụ USD)').fill('JPY');
    await apply.click();
    await expect(page.getByText('Chưa có tỷ giá trong khoảng lọc.')).toBeVisible();
    await bar.getByRole('button', { name: 'Xóa lọc' }).click();
    await expect(rows(page)).toHaveCount(4);
  });

  for (const { today, stale } of [
    { today: '2026-12-19', stale: false },
    { today: '2026-12-20', stale: true },
  ]) {
    test(`tỷ giá mới nhất ngày 18, hôm nay ${today}: ${stale ? 'cảnh báo' : 'không cảnh báo'} quá hạn`, async ({ page, vaoVai }) => {
      await page.clock.setFixedTime(new Date(`${today}T10:00:00+07:00`));
      await vaoVai('GIAM_DOC_XNK', '/exchange-rates');
      await expect(rows(page)).toHaveCount(4);
      await expect(staleNotice(page)).toHaveCount(stale ? 1 : 0);
    });
  }

  test('xem lại ngày cũ thì không báo quá hạn khi tỷ giá mới nhất vẫn còn hạn', async ({ page, vaoVai }) => {
    await page.clock.setFixedTime(new Date('2026-12-18T10:00:00+07:00'));
    await vaoVai('GIAM_DOC_XNK', '/exchange-rates');
    await expect(rows(page)).toHaveCount(4);
    await page.getByPlaceholder('Đến ngày (YYYY-MM-DD)').fill('2026-12-16');
    await page.getByRole('button', { name: 'Lọc', exact: true }).click();
    await expect(rows(page)).toHaveCount(1);
    await expect(staleNotice(page)).toHaveCount(0);
  });
});

for (const role of rolesWith('rate:manage')) {
  test.describe(`Nhập tỷ giá: ${role}`, () => {
    test('nhập tỷ giá mới thì có trong danh sách, đánh dấu nhập tay', async ({ page, vaoVai }) => {
      await vaoVai(role, '/exchange-rates');
      await page.getByRole('link', { name: 'Nhập tỷ giá' }).click();
      await expect(save(page)).toBeDisabled();
      await chooseCurrency(page, 'JPY');
      await setDate(page, '19/12/2026');
      await rateInput(page).fill('168.25');
      await save(page).click();
      await expect(page.getByText('Đã lưu tỷ giá.')).toBeVisible();
      await expect(page).toHaveURL(/\/exchange-rates$/);
      await expect(row(page, '19/12/2026', 'JPY').locator('td')).toHaveText([
        '19/12/2026', 'JPY', '168.25', 'MANUAL', 'Có', '',
      ]);
    });

    test('ngày đang dùng tỷ giá mang sang: cảnh báo, ghi đè thì hết đánh dấu mang sang', async ({ page, vaoVai }) => {
      await vaoVai(role, '/exchange-rates/new');
      const notice = modal(page).getByText(/Ngày này đang dùng tỷ giá mang sang/);
      await chooseCurrency(page, 'USD');
      await setDate(page, '17/12/2026');
      await expect(notice).toHaveCount(0);
      await setDate(page, '18/12/2026');
      await expect(notice).toBeVisible();
      await rateInput(page).fill('25500');
      await save(page).click();
      await expect(row(page, '18/12/2026', 'USD')).toContainText('25,500');
      await expect(row(page, '18/12/2026', 'USD')).not.toContainText('Mang sang');
      await expect(rows(page)).toHaveCount(4);
    });

    test('tỷ giá sai định dạng thì báo lỗi và khóa nút lưu; VND không có trong danh sách', async ({ page, vaoVai }) => {
      await vaoVai(role, '/exchange-rates/new');
      await modal(page).locator('nz-select').click();
      await expect(page.locator('.ant-select-item-option')).toHaveText(['USD', 'EUR', 'JPY']);
      await page.locator('.ant-select-item-option[title="USD"]').click();
      await setDate(page, '19/12/2026');
      for (const bad of ['-5', 'abc', '1.123456789', '']) {
        await rateInput(page).fill(bad);
        await rateInput(page).blur();
        await expect(modal(page).getByRole('alert')).toHaveText('Nhập số dương, tối đa 8 chữ số thập phân.');
        await expect(save(page)).toBeDisabled();
      }
      await rateInput(page).fill('25430.12345678');
      await expect(modal(page).getByRole('alert')).toHaveCount(0);
      await expect(save(page)).toBeEnabled();
    });

    test('tỷ giá bằng 0 không lưu được (data-model: rate_to_base > 0)', async ({ page, vaoVai }) => {
      await vaoVai(role, '/exchange-rates/new');
      await chooseCurrency(page, 'USD');
      await setDate(page, '19/12/2026');
      await rateInput(page).fill('0');
      await rateInput(page).blur();
      await expect(modal(page).getByRole('alert')).toHaveText('Nhập số dương, tối đa 8 chữ số thập phân.');
      await expect(save(page)).toBeDisabled();
    });

    test('Hủy thì không lưu', async ({ page, vaoVai }) => {
      await vaoVai(role, '/exchange-rates/new');
      await rateInput(page).fill('1');
      await modal(page).getByRole('link', { name: 'Hủy' }).click();
      await expect(modal(page)).toHaveCount(0);
      await expect(rows(page)).toHaveCount(4);
    });

    test('nhập CSV: nhận tệp hợp lệ và hiện trạng thái xử lý', async ({ page, vaoVai }) => {
      await vaoVai(role, '/exchange-rates');
      await page.getByRole('link', { name: 'Nhập CSV' }).click();
      await modal(page).getByLabel('Chọn tệp CSV tỷ giá').setInputFiles({
        name: 'ty-gia.csv', mimeType: 'text/csv', buffer: Buffer.from('currency,rate_date,rate_to_base\nUSD,2026-12-19,25430\n'),
      });
      await expect(modal(page).getByRole('status')).toContainText('Đã nhận tệp. Trạng thái:');
      await expect(modal(page).getByRole('status')).toContainText('Đang chờ xử lý');
      await modal(page).getByRole('link', { name: 'Quay lại danh sách' }).click();
      await expect(page).toHaveURL(/\/exchange-rates$/);
    });

    test('nhập CSV: từ chối tệp sai loại, rỗng, quá 5 MB', async ({ page, vaoVai }) => {
      await vaoVai(role, '/exchange-rates/import-csv');
      const input = modal(page).getByLabel('Chọn tệp CSV tỷ giá');
      const cases = [
        { name: 'ty-gia.xlsx', size: 10, message: 'Chỉ nhận tệp CSV.' },
        { name: 'rong.csv', size: 0, message: 'Tệp rỗng.' },
        { name: 'lon.csv', size: 5 * 1024 * 1024 + 1, message: 'Tệp vượt quá 5 MB.' },
      ];
      for (const { name, size, message } of cases) {
        await input.setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.alloc(size, 'a') });
        await expect(modal(page).getByRole('alert')).toHaveText(message);
        await expect(modal(page).getByRole('status')).toHaveCount(0);
      }
    });
  });
}
