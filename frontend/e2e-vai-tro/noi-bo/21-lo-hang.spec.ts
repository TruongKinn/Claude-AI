import type { Locator, Page } from '@playwright/test';
import { can, expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Lô hàng mẫu (fixture-logistics.api.ts). */
const DANG_DI = '/shipments/80000000-0000-4000-8000-000000000001'; // LH-2026-0001, đường biển, IN_TRANSIT
const KE_HOACH = '/shipments/80000000-0000-4000-8000-000000000002'; // LH-2026-0002, hàng không, PLANNED

const row = (scope: Page | Locator, text: string) => scope.getByRole('row').filter({ hasText: text });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const statusOf = (dialog: Locator) => dialog.getByRole('banner');
const steps = (dialog: Locator) => dialog.getByRole('region', { name: 'Dòng thời gian' }).locator('.xnk-timeline__label');

async function chon(page: Page, select: Locator, title: string): Promise<void> {
  await select.click();
  await page.locator(`.ant-select-item-option[title="${title}"]`).click();
}

for (const role of rolesWith('shipment:read')) {
  test(`Lô hàng: nút theo quyền của ${role}`, async ({ page, vaoVai }) => {
    const manage = can(role, 'shipment:manage') ? 1 : 0;
    await vaoVai(role, '/shipments');
    await expect(page.getByRole('link', { name: 'Xem lô hàng' })).toHaveCount(3);
    await expect(row(page, 'LH-2026-0001')).toContainText('BL-0001');
    await expect(row(page, 'LH-2026-0001')).toContainText('20/12/2026');
    await expect(row(page, 'LH-2026-0002')).toContainText('176-12345678');

    // Đang vận chuyển: còn chuyển tiếp được nhưng không hủy được nữa.
    await row(page, 'LH-2026-0001').getByRole('link', { name: 'Xem lô hàng' }).click();
    const dialog = page.getByRole('dialog');
    await expect(statusOf(dialog)).toContainText('Đang vận chuyển');
    await expect(row(dialog, 'MSCU1234567')).toContainText('S-778');
    await expect(button(dialog, 'Chuyển sang: Đã đến cảng')).toHaveCount(manage);
    await expect(button(dialog, 'Sửa container')).toHaveCount(manage);
    await expect(button(dialog, 'Hủy lô hàng')).toHaveCount(0);

    await button(dialog, 'Close').click();
    await expect(dialog).toHaveCount(0);
    await row(page, 'LH-2026-0002').getByRole('link', { name: 'Xem lô hàng' }).click();
    await expect(statusOf(dialog)).toContainText('Đã lên kế hoạch');
    await expect(button(dialog, 'Chuyển sang: Đã đặt chỗ')).toHaveCount(manage);
    await expect(button(dialog, 'Hủy lô hàng')).toHaveCount(manage);
  });
}

const [QUAN_LY] = rolesWith('shipment:manage');

test.describe('Lô hàng: danh sách', () => {
  test('lọc theo trạng thái và chế độ, rồi xóa lọc', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, '/shipments');
    const selects = page.locator('xnk-filter-bar nz-select');
    const links = page.getByRole('link', { name: 'Xem lô hàng' });

    await chon(page, selects.last(), 'Đường biển');
    await button(page, 'Lọc').click();
    await expect(links).toHaveCount(2);
    await chon(page, selects.first(), 'Đã đến cảng');
    await button(page, 'Lọc').click();
    await expect(links).toHaveCount(1);
    await expect(row(page, 'LH-2026-0003')).toBeVisible();
    await chon(page, selects.first(), 'Đã đóng');
    await button(page, 'Lọc').click();
    await expect(page.getByText('Không có lô hàng phù hợp.')).toBeVisible();
    await button(page, 'Xóa lọc').click();
    await expect(links).toHaveCount(3);
  });

  test('nhận bộ lọc trạng thái từ đường dẫn', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, '/shipments?status=PLANNED');
    await expect(row(page, 'LH-2026-0002')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Xem lô hàng' })).toHaveCount(1);
  });

  test('mã lô hàng không tồn tại thì báo lỗi', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, '/shipments/khong-co');
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Không tải được lô hàng. Thử lại sau.');
  });

  test('có chỗ tạo lô hàng từ đơn đã duyệt (FR-016)', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, '/shipments');
    await expect(row(page, 'LH-2026-0001')).toBeVisible();
    await expect(page.locator('main').locator('a, button').filter({ hasText: /(Tạo|Thêm|Lập) lô hàng/ })).toBeVisible();
  });
});

test.describe('Lô hàng: tạo mới (FR-016)', () => {
  const field = (dialog: Locator, name: string) => dialog.locator(`[formcontrolname="${name}"]`);

  test('tạo từ đơn đã duyệt rồi mở chi tiết', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, '/shipments');
    await page.getByRole('link', { name: 'Tạo lô hàng' }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: 'Tạo lô hàng' });
    const save = button(dialog, 'Tạo lô hàng');
    await expect(save).toBeDisabled();

    await field(dialog, 'orderId').click();
    // Chỉ đơn đã duyệt mới chọn được.
    await expect(page.locator('.ant-select-item-option')).toHaveCount(1);
    await page.locator('.ant-select-item-option').filter({ hasText: 'DH-2026-0001' }).click();
    await field(dialog, 'carrier').fill('MSC');
    await field(dialog, 'blNo').fill('BL-7788');
    const eta = field(dialog, 'eta').locator('input');
    await eta.fill('28/12/2026');
    await eta.press('Enter');
    // Enter trong ô ngày chỉ chốt ngày, không gửi form.
    await expect(save).toBeEnabled();
    await expect(page).toHaveURL(/\/shipments\/new$/);
    await save.click();

    await expect(page).toHaveURL(/\/shipments\/[0-9a-f-]{36}$/);
    const detail = page.getByRole('dialog').filter({ hasText: 'Chi tiết lô hàng' });
    await expect(statusOf(detail)).toContainText('Đã lên kế hoạch');
    await expect(detail).toContainText('BL-7788');
    await expect(detail).toContainText('28/12/2026');
    await button(detail, 'Close').click();
    await expect(row(page, 'BL-7788')).toContainText('MSC');
  });

  test('đường hàng không dùng số AWB; ngày đến trước ngày đi thì không lưu được', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, '/shipments/new');
    const dialog = page.getByRole('dialog');
    await field(dialog, 'orderId').click();
    await page.locator('.ant-select-item-option').first().click();
    await chon(page, field(dialog, 'mode'), 'Đường hàng không');
    await expect(field(dialog, 'awbNo')).toBeVisible();
    await expect(field(dialog, 'blNo')).toHaveCount(0);
    for (const [name, day] of [['etd', '28/12/2026'], ['eta', '27/12/2026']]) {
      const input = field(dialog, name).locator('input');
      await input.fill(day);
      await input.press('Enter');
    }
    await expect(dialog.getByRole('alert')).toHaveText('Ngày dự kiến đến không được trước ngày dự kiến đi.');
    await expect(button(dialog, 'Tạo lô hàng')).toBeDisabled();
  });
});

test.describe('Lô hàng: trạng thái', () => {
  test('đi hết các mốc theo thứ tự đến khi đóng', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, KE_HOACH);
    const dialog = page.getByRole('dialog');
    const mocs = ['Đã đặt chỗ', 'Đang vận chuyển', 'Đã đến cảng', 'Đang thông quan', 'Đã giao', 'Đã đóng'];
    for (const [i, moc] of mocs.entries()) {
      await button(dialog, `Chuyển sang: ${moc}`).click();
      await expect(steps(dialog)).toHaveText(mocs.slice(0, i + 1));
      await expect(statusOf(dialog)).toContainText(moc);
      // Chỉ hủy được trước khi hàng đi.
      await expect(button(dialog, 'Hủy lô hàng')).toHaveCount(moc === 'Đã đặt chỗ' ? 1 : 0);
    }
    await expect(dialog.getByRole('button', { name: /^Chuyển sang/ })).toHaveCount(0);

    await button(dialog, 'Close').click();
    await expect(row(page, 'LH-2026-0002')).toContainText('Đã đóng');
  });

  test('hủy lô hàng sau khi xác nhận', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, KE_HOACH);
    const dialog = page.getByRole('dialog').filter({ hasText: 'Chi tiết lô hàng' });
    const confirm = page.locator('.ant-modal-confirm');
    await button(dialog, 'Hủy lô hàng').click();
    await expect(confirm).toContainText('Hủy lô hàng này?');
    await button(confirm, 'Đóng').click();
    await expect(confirm).toHaveCount(0);
    await expect(statusOf(dialog)).toContainText('Đã lên kế hoạch');

    await button(dialog, 'Hủy lô hàng').click();
    await button(confirm, 'Hủy lô hàng').click();
    await expect(statusOf(dialog)).toContainText('Đã hủy');
    await expect(steps(dialog)).toHaveText(['Đã hủy']);
    await expect(dialog.getByRole('button', { name: /^Chuyển sang/ })).toHaveCount(0);
    await expect(button(dialog, 'Hủy lô hàng')).toHaveCount(0);
  });

  test('bộ chứng từ: vận đơn theo chế độ, thêm tờ khai từ lúc thông quan', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, DANG_DI);
    const dialog = page.getByRole('dialog');
    const check = dialog.getByTestId('doc-check');
    await expect(check.getByTestId('doc-check-verdict')).toHaveText('Chưa đủ chứng từ');
    await expect(row(check, 'Vận đơn đường biển')).toContainText('Có');
    await expect(row(check, 'Vận đơn đường hàng không')).toHaveCount(0);
    await expect(row(check, 'Tờ khai hải quan')).toHaveCount(0);
    await expect(check.getByText('Chưa có giấy chứng nhận xuất xứ (C/O).')).toBeVisible();

    await button(dialog, 'Chuyển sang: Đã đến cảng').click();
    await button(dialog, 'Chuyển sang: Đang thông quan').click();
    await expect(row(check, 'Tờ khai hải quan')).toContainText('Thiếu');

    await button(dialog, 'Close').click();
    await row(page, 'LH-2026-0002').getByRole('link', { name: 'Xem lô hàng' }).click();
    await expect(row(check, 'Vận đơn đường hàng không')).toContainText('Có');
    await expect(row(check, 'Vận đơn đường biển')).toHaveCount(0);
  });
});

test.describe('Lô hàng: container', () => {
  test('thêm, chặn trùng số, xóa dòng rồi lưu', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, DANG_DI);
    const dialog = page.getByRole('dialog');
    const nos = dialog.getByLabel('Số container', { exact: true });
    await button(dialog, 'Sửa container').click();
    await expect(nos).toHaveValue('MSCU1234567');

    await button(dialog, 'Thêm container').click();
    await expect(nos).toHaveCount(2);
    // Trùng không phân biệt hoa thường.
    await nos.last().fill('mscu1234567');
    await button(dialog, 'Lưu container').click();
    await expect(dialog.getByRole('alert')).toHaveText('Số container bị trùng: MSCU1234567');

    await nos.last().fill('TGHU7654321');
    await dialog.getByLabel('Loại container').last().fill('20GP');
    await dialog.getByLabel('Số niêm phong').last().fill('S-900');
    await button(dialog, 'Xóa').first().click();
    await expect(nos).toHaveCount(1);
    await expect(nos).toHaveValue('TGHU7654321');
    await button(dialog, 'Lưu container').click();

    await expect(page.getByText('Đã lưu container.')).toBeVisible();
    await expect(row(dialog, 'TGHU7654321')).toContainText('S-900');
    await expect(row(dialog, 'MSCU1234567')).toHaveCount(0);
  });

  test('hủy sửa thì giữ nguyên danh sách cũ', async ({ page, vaoVai }) => {
    await vaoVai(QUAN_LY, DANG_DI);
    const dialog = page.getByRole('dialog');
    await button(dialog, 'Sửa container').click();
    await dialog.getByLabel('Số container', { exact: true }).fill('XXXX0000000');
    await button(dialog, 'Hủy').click();
    await expect(row(dialog, 'MSCU1234567')).toBeVisible();
    await expect(dialog.getByText('XXXX0000000')).toHaveCount(0);
  });
});
