import type { Locator, Page } from '@playwright/test';
import { can, expect, rolesWith, test } from '../ho-tro/kich-ban';

const KHO_HN = 'Kho Hà Nội (KHN-01)';
const KHO_HCM = 'Kho TP. Hồ Chí Minh (KHCM-01)';
const VONG_BI = 'SP-001 · Vòng bi cầu';

const row = (scope: Page | Locator, ...texts: string[]) =>
  texts.reduce((rows, text) => rows.filter({ hasText: text }), scope.getByRole('row'));
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const table = (page: Page, header: string) =>
  page.locator('nz-table').filter({ has: page.getByRole('columnheader', { name: header, exact: true }) });
const tonKho = (page: Page) => table(page, 'Tồn');
const luotGhi = (page: Page) => table(page, 'Tham chiếu');

async function chon(page: Page, select: Locator, title: string): Promise<void> {
  await select.click();
  await page.locator(`.ant-select-item-option[title="${title}"]`).click();
}

interface LuotGhi {
  loai: 'Nhập kho' | 'Xuất kho' | 'Điều chỉnh';
  soLuong: string;
  kho?: string;
}

const field = (dialog: Locator, name: string) => dialog.locator(`nz-select[formcontrolname="${name}"]`);

async function dienLuotGhi(page: Page, { loai, soLuong, kho = KHO_HN }: LuotGhi): Promise<Locator> {
  const dialog = page.getByRole('dialog');
  await chon(page, field(dialog, 'warehouseId'), kho);
  await chon(page, field(dialog, 'productId'), VONG_BI);
  // Mặc định là Nhập kho; chọn lại cùng giá trị cũng hợp lệ.
  await chon(page, field(dialog, 'type'), loai);
  await dialog.getByLabel('Số lượng').fill(soLuong);
  return dialog;
}

/** Con số trong khối "Tồn hiện tại" và "Tồn sau lượt ghi". */
const conSo = (dialog: Locator, label: string) =>
  dialog.getByText(label, { exact: true }).locator('xpath=following-sibling::strong');

for (const role of rolesWith('stock:read')) {
  test(`Tồn kho: dữ liệu và nút theo quyền của ${role}`, async ({ page, vaoVai }) => {
    await vaoVai(role, '/inventory');
    await expect(row(tonKho(page), 'Kho Hà Nội', 'SP-001')).toContainText('120.0000');
    await expect(row(tonKho(page), 'Kho Hà Nội', 'SP-002')).toContainText('Bộ điều khiển PLC');
    await expect(luotGhi(page).getByText('Chưa có lượt ghi nào.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Nhập, xuất kho' })).toHaveCount(can(role, 'stock:move') ? 1 : 0);
  });
}

const [THU_KHO] = rolesWith('stock:move');

test.describe('Tồn kho: danh sách', () => {
  test('lọc theo kho', async ({ page, vaoVai }) => {
    await vaoVai(THU_KHO, '/inventory');
    const select = page.locator('nz-select[aria-label="Chọn kho"]');
    await chon(page, select, KHO_HN);
    await expect(row(tonKho(page), 'Kho TP. Hồ Chí Minh')).toHaveCount(0);
    await expect(row(tonKho(page), 'Kho Hà Nội')).toHaveCount(2);
    await chon(page, select, 'Tất cả kho');
    await expect(row(tonKho(page), 'Kho TP. Hồ Chí Minh')).toContainText('40.0000');
  });

  test('bảng có dữ liệu thì không hiện thêm khối "Trống"', async ({ page, vaoVai }) => {
    await vaoVai(THU_KHO, '/inventory');
    await expect(row(tonKho(page), 'SP-002')).toBeVisible();
    await expect(tonKho(page).getByText('Trống', { exact: true })).toHaveCount(0);
  });
});

test.describe('Nhập, xuất kho: kiểm tra trước khi ghi', () => {
  test('thiếu dữ liệu bắt buộc thì chưa ghi được; hủy thì về danh sách', async ({ page, vaoVai }) => {
    await vaoVai(THU_KHO, '/inventory');
    await page.getByRole('link', { name: 'Nhập, xuất kho' }).click();
    const dialog = page.getByRole('dialog');
    await expect(button(dialog, 'Ghi kho')).toBeDisabled();
    await dialog.getByRole('link', { name: 'Hủy' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/inventory$/);
  });

  test('tính tồn sau lượt ghi, chặn số lượng không hợp lệ', async ({ page, vaoVai }) => {
    await vaoVai(THU_KHO, '/inventory/stock-movements');
    const dialog = await dienLuotGhi(page, { loai: 'Nhập kho', soLuong: '10.5' });
    const soLuong = dialog.getByLabel('Số lượng');
    const sau = conSo(dialog, 'Tồn sau lượt ghi');
    await expect(conSo(dialog, 'Tồn hiện tại')).toHaveText('120.0000');
    await expect(sau).toHaveText('130.5000');

    const khongHopLe = async (values: string[]): Promise<void> => {
      for (const value of values) {
        await soLuong.fill(value);
        await expect(sau, `số lượng ${value}`).toHaveCount(0);
        await expect(button(dialog, 'Ghi kho')).toBeDisabled();
      }
    };
    await khongHopLe(['0', '-1', '1.00001', 'abc']);

    await chon(page, field(dialog, 'type'), 'Xuất kho');
    await soLuong.fill('120');
    await expect(sau).toHaveText('0.0000');
    await khongHopLe(['120.0001']);

    await chon(page, field(dialog, 'type'), 'Điều chỉnh');
    await soLuong.fill('-20');
    await expect(sau).toHaveText('100.0000');
    await khongHopLe(['-121']);
  });

  test('chỉ chọn được lô hàng đã đến cảng và cùng chi nhánh với kho', async ({ page, vaoVai }) => {
    await vaoVai(THU_KHO, '/inventory/stock-movements');
    const dialog = page.getByRole('dialog');
    await chon(page, field(dialog, 'warehouseId'), KHO_HN);
    await field(dialog, 'shipmentId').click();
    const options = page.locator('.ant-select-item-option');
    await expect(options.filter({ hasText: 'LH-2026-0003' })).not.toHaveClass(/ant-select-item-option-disabled/);
    await expect(options.filter({ hasText: 'LH-2026-0001 (chưa đến cảng)' })).toHaveClass(/ant-select-item-option-disabled/);
    // LH-2026-0002 thuộc chi nhánh HCM.
    await expect(options.filter({ hasText: 'LH-2026-0002' })).toHaveCount(0);
  });
});

test.describe('Nhập, xuất kho: ghi và đối chiếu tồn', () => {
  const ghi = async (page: Page, dialog: Locator): Promise<void> => {
    await expect(button(dialog, 'Ghi kho')).toBeEnabled();
    await button(dialog, 'Ghi kho').click();
    await expect(page.getByText('Đã ghi lượt kho.')).toBeVisible();
    await expect(page).toHaveURL(/\/inventory$/);
  };

  test('nhập kho từ lô hàng làm tăng tồn đúng kho', async ({ page, vaoVai }) => {
    await vaoVai(THU_KHO, '/inventory/stock-movements');
    const dialog = await dienLuotGhi(page, { loai: 'Nhập kho', soLuong: '30' });
    await chon(page, field(dialog, 'shipmentId'), 'LH-2026-0003');
    await dialog.getByLabel('Tham chiếu').fill('PNK-001');
    await ghi(page, dialog);
    await expect(row(tonKho(page), 'Kho Hà Nội', 'SP-001')).toContainText('150.0000');
    await expect(row(tonKho(page), 'Kho TP. Hồ Chí Minh', 'SP-001')).toContainText('40.0000');
    await expect(row(luotGhi(page), 'PNK-001').getByRole('cell', { name: '+30', exact: true })).toBeVisible();
  });

  test('xuất kho làm giảm tồn', async ({ page, vaoVai }) => {
    await vaoVai(THU_KHO, '/inventory/stock-movements');
    const dialog = await dienLuotGhi(page, { loai: 'Xuất kho', soLuong: '20' });
    await ghi(page, dialog);
    await expect(row(tonKho(page), 'Kho Hà Nội', 'SP-001')).toContainText('100.0000');
    await expect(row(luotGhi(page), 'Xuất kho').getByRole('cell', { name: '-20', exact: true })).toBeVisible();
  });

  test('điều chỉnh giảm hiện đúng một dấu trừ', async ({ page, vaoVai }) => {
    await vaoVai(THU_KHO, '/inventory/stock-movements');
    const dialog = await dienLuotGhi(page, { loai: 'Điều chỉnh', soLuong: '-5', kho: KHO_HCM });
    await ghi(page, dialog);
    await expect(row(tonKho(page), 'Kho TP. Hồ Chí Minh', 'SP-001')).toContainText('35.0000');
    await expect(row(luotGhi(page), 'Điều chỉnh').getByRole('cell', { name: '-5', exact: true })).toBeVisible();
  });
});
