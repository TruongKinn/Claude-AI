import type { Page } from '@playwright/test';
import { can, expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Mã HS và biểu thuế có ngày hiệu lực (US5, FR-021, research R14). */
const modal = (page: Page) => page.locator('.xnk-form-modal');
const rows = (page: Page) => page.locator('xnk-tax-rate-admin-page tbody tr:not(.ant-table-placeholder)');
const rateInput = (page: Page) => modal(page).getByPlaceholder('0.1');
const save = (page: Page) => modal(page).getByRole('button', { name: 'Lưu biểu thuế' });

async function setDate(page: Page, label: string, date: string): Promise<void> {
  const input = page.locator(`nz-date-picker[aria-label="${label}"] input`);
  await input.click();
  await input.fill(date);
  // Chọn trên lịch thay vì nhấn Enter: Enter gửi luôn cả biểu mẫu (test riêng bên dưới).
  await page.locator('.ant-picker-dropdown .ant-picker-cell-selected').click();
  // Chờ lịch đóng hẳn để lần chọn ngày sau không gặp hai lịch cùng lúc.
  await expect(page.locator('.ant-picker-dropdown')).toHaveCount(0);
  await expect(input).toHaveValue(date);
}

async function chooseHs(page: Page, code: string): Promise<void> {
  const select = modal(page).locator('nz-select[aria-label="Mã HS"]');
  await select.click();
  await select.locator('input').fill(code);
  await page.locator('.ant-select-item-option').filter({ hasText: code }).click();
  await expect(select).toContainText(code);
  // Chờ danh sách chọn đóng hẳn, tránh lần chọn sau gặp hai danh sách cùng lúc.
  await expect(page.locator('.ant-select-item-option')).toHaveCount(0);
}

async function chooseVat(page: Page): Promise<void> {
  await modal(page).locator('nz-select[formcontrolname="taxType"]').click();
  await page.locator('.ant-select-item-option[title="Thuế GTGT (VAT)"]').click();
  await expect(page.locator('.ant-select-item-option')).toHaveCount(0);
}

for (const role of rolesWith('tax:read')) {
  const manage = can(role, 'tax:manage');

  test(`${role}: xem biểu thuế, ${manage ? 'có' : 'không có'} nút Thêm biểu thuế`, async ({ page, vaoVai }) => {
    await vaoVai(role, '/hs-codes');
    await expect(rows(page)).toHaveCount(4);
    await expect(rows(page).nth(0).locator('td')).toHaveText([
      '8482.10', 'Thuế nhập khẩu', '5 %', '01/01/2026', '31/12/2026',
    ]);
    await expect(rows(page).nth(1).locator('td')).toHaveText([
      '8482.10', 'Thuế nhập khẩu', '7 %', '01/01/2027', 'Không thời hạn',
    ]);
    await expect(page.getByRole('link', { name: 'Thêm biểu thuế' })).toHaveCount(manage ? 1 : 0);
  });
}

test('lọc theo mã HS và loại thuế rồi xóa lọc', async ({ page, vaoVai }) => {
  await vaoVai('NV_KINH_DOANH', '/hs-codes');
  const bar = page.locator('xnk-filter-bar');
  const apply = bar.getByRole('button', { name: 'Lọc', exact: true });
  await bar.getByPlaceholder('Mã HS (tiền tố)').fill('8482');
  await apply.click();
  await expect(rows(page)).toHaveCount(3);
  await bar.locator('nz-select').click();
  await page.locator('.ant-select-item-option[title="Thuế GTGT (VAT)"]').click();
  await apply.click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('10 %');
  await bar.getByPlaceholder('Mã HS (tiền tố)').fill('9999');
  await apply.click();
  await expect(page.getByText('Chưa có biểu thuế phù hợp.')).toBeVisible();
  await bar.getByRole('button', { name: 'Xóa lọc' }).click();
  await expect(rows(page)).toHaveCount(4);
});

for (const role of rolesWith('tax:manage')) {
  test.describe(`Thêm biểu thuế: ${role}`, () => {
    test('thêm biểu không thời hạn thì có trong danh sách', async ({ page, vaoVai }) => {
      await vaoVai(role, '/hs-codes');
      await page.getByRole('link', { name: 'Thêm biểu thuế' }).click();
      await expect(save(page)).toBeDisabled();
      await chooseHs(page, '8708.29');
      await chooseVat(page);
      await rateInput(page).fill('0.085');
      await setDate(page, 'Hiệu lực từ', '01/01/2027');
      await save(page).click();
      await expect(page.getByText('Đã thêm biểu thuế.')).toBeVisible();
      await expect(page).toHaveURL(/\/hs-codes$/);
      await expect(rows(page).filter({ hasText: '8708.29' }).locator('td')).toHaveText([
        '8708.29', 'Thuế GTGT (VAT)', '8.5 %', '01/01/2027', 'Không thời hạn',
      ]);
    });

    test('khoảng ngày chồng lấn bị chặn, sửa sang ngày liền trước thì lưu được', async ({ page, vaoVai }) => {
      await vaoVai(role, '/hs-codes/new');
      await chooseHs(page, '8537.10');
      await rateInput(page).fill('0.02');
      await setDate(page, 'Hiệu lực từ', '01/01/2025');
      // Biểu đang có bắt đầu 01/01/2026: trùng đúng ngày biên cũng là chồng lấn.
      await setDate(page, 'Hiệu lực đến', '01/01/2026');
      await save(page).click();
      await expect(modal(page).getByRole('alert')).toContainText('chồng lên biểu thuế đã có');
      await expect(page).toHaveURL(/\/hs-codes\/new$/);
      await setDate(page, 'Hiệu lực đến', '31/12/2025');
      await save(page).click();
      await expect(rows(page).filter({ hasText: '31/12/2025' })).toContainText('2 %');
    });

    test('cùng mã HS, khác loại thuế thì không tính là chồng lấn', async ({ page, vaoVai }) => {
      await vaoVai(role, '/hs-codes/new');
      await chooseHs(page, '8537.10');
      await chooseVat(page);
      await rateInput(page).fill('0.1');
      await setDate(page, 'Hiệu lực từ', '01/01/2026');
      await save(page).click();
      await expect(rows(page).filter({ hasText: '8537.10' })).toHaveCount(2);
    });

    test('ngày kết thúc trước ngày bắt đầu bị chặn', async ({ page, vaoVai }) => {
      await vaoVai(role, '/hs-codes/new');
      await chooseHs(page, '8708.29');
      await rateInput(page).fill('0.1');
      await setDate(page, 'Hiệu lực từ', '02/01/2027');
      await setDate(page, 'Hiệu lực đến', '01/01/2027');
      await save(page).click();
      await expect(modal(page).getByRole('alert')).toHaveText('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
      await expect(page).toHaveURL(/\/hs-codes\/new$/);
    });

    test('nhấn Enter để chốt ngày hết hiệu lực không được lưu biểu thành không thời hạn', async ({ page, vaoVai }) => {
      await vaoVai(role, '/hs-codes/new');
      await chooseHs(page, '8708.29');
      await rateInput(page).fill('0.1');
      await setDate(page, 'Hiệu lực từ', '01/01/2027');
      const to = page.locator('nz-date-picker[aria-label="Hiệu lực đến"] input');
      await to.click();
      await to.fill('31/12/2027');
      await to.press('Enter');
      // Enter chỉ chốt ngày trong lịch; biểu mẫu còn mở và giữ ngày vừa gõ.
      await expect(rows(page).filter({ hasText: '8708.29' }).filter({ hasText: 'Không thời hạn' })).toHaveCount(0);
      await expect(to).toHaveValue('31/12/2027');
      await save(page).click();
      await expect(rows(page).filter({ hasText: '8708.29' })).toContainText('31/12/2027');
    });

    test('thuế suất phải từ 0 đến 1, tối đa 6 chữ số thập phân', async ({ page, vaoVai }) => {
      await vaoVai(role, '/hs-codes/new');
      await chooseHs(page, '8708.29');
      await setDate(page, 'Hiệu lực từ', '01/01/2027');
      for (const bad of ['', '10', '1.1', '-0.1', '0.1234567', 'abc']) {
        await rateInput(page).fill(bad);
        await expect(save(page), `thuế suất "${bad}"`).toBeDisabled();
      }
      for (const good of ['0', '0.123456', '1']) {
        await rateInput(page).fill(good);
        await expect(save(page), `thuế suất "${good}"`).toBeEnabled();
      }
    });

    test('Hủy thì về danh sách và không thêm biểu', async ({ page, vaoVai }) => {
      await vaoVai(role, '/hs-codes/new');
      await rateInput(page).fill('0.1');
      await modal(page).getByRole('link', { name: 'Hủy' }).click();
      await expect(modal(page)).toHaveCount(0);
      await expect(rows(page)).toHaveCount(4);
    });
  });
}
