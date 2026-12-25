import type { Locator, Page } from '@playwright/test';
import { can, expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Công nợ: danh sách, chi tiết, ghi thanh toán, đối soát (US5, FR-018, FR-019, FR-022). */
const PARTNER_A_NAME = 'Shenzhen Lotus Trading';
const PARTNER_B_NAME = 'Kyoto Precision Parts';
const itemPath = (n: number) => `/ledger/b0000000-0000-4000-8000-00000000000${n}`;

/** Khoản trong dữ liệu mẫu, nhận ra theo hạn thanh toán vì hạn không đổi khi ghi thanh toán. */
const DUE_OPEN = '15/01/2027';
const DUE_PARTIAL = '20/01/2027';

const modal = (page: Page) => page.locator('.xnk-form-modal');
/** Danh sách nằm trong bảng ở trang nền, không lấy bảng trong modal. */
const listRows = (page: Page) => page.locator('xnk-account-item-list-page tbody tr:not(.ant-table-placeholder)');
const listRow = (page: Page, text: string) => listRows(page).filter({ hasText: text });
const field = (page: Page, label: string) => modal(page).locator('label').filter({ hasText: label });
const valueOf = (page: Page, term: string) =>
  modal(page).locator('dt').filter({ hasText: new RegExp(`^\\s*${term}\\s*$`) }).locator('xpath=following-sibling::dd[1]');

async function choose(page: Page, select: Locator, option: string | RegExp): Promise<void> {
  await select.click();
  await page.locator('.ant-select-item-option').filter({ hasText: option }).click();
  await expect(select).toContainText(option);
  // Chờ danh sách chọn đóng hẳn, tránh lần chọn sau gặp hai danh sách cùng lúc.
  await expect(page.locator('.ant-select-item-option')).toHaveCount(0);
}

async function setPaidAt(page: Page, date: string): Promise<void> {
  const input = page.locator('nz-date-picker[aria-label="Ngày thanh toán"] input');
  await input.click();
  await input.fill(date);
  // Chọn trên lịch thay vì nhấn Enter: Enter gửi luôn cả biểu mẫu (test riêng ở 32-bieu-thue).
  await page.locator('.ant-picker-dropdown .ant-picker-cell-selected').click();
  // Chờ lịch đóng hẳn để lần chọn ngày sau không gặp hai lịch cùng lúc.
  await expect(page.locator('.ant-picker-dropdown')).toHaveCount(0);
  await expect(input).toHaveValue(date);
}

async function fillHeader(page: Page, partner: string, currency: string, amount: string): Promise<void> {
  await choose(page, field(page, 'Đối tác').locator('nz-select'), partner);
  await choose(page, field(page, 'Chi nhánh').locator('nz-select'), 'Hà Nội');
  await field(page, 'Đồng tiền').locator('input').fill(currency);
  await field(page, 'Số tiền thanh toán').locator('input').fill(amount);
}

async function allocate(page: Page, line: number, option: RegExp, amount: string): Promise<void> {
  await choose(page, modal(page).locator('nz-select[aria-label="Khoản công nợ"]').nth(line), option);
  await modal(page).getByRole('textbox', { name: 'Số tiền phân bổ' }).nth(line).fill(amount);
}

const submit = (page: Page) => modal(page).getByRole('button', { name: 'Ghi thanh toán' }).click();
const formError = (page: Page) => modal(page).getByRole('alert');

for (const role of rolesWith('finance:view')) {
  const canPay = can(role, 'payment:record');

  test.describe(`Công nợ: ${role}`, () => {
    test(`danh sách ${canPay ? 'có' : 'không có'} nút Đối soát và Ghi thanh toán`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger');
      await expect(listRows(page)).toHaveCount(3);
      await expect(page.getByRole('link', { name: 'Đối soát' })).toHaveCount(canPay ? 1 : 0);
      await expect(page.getByRole('link', { name: 'Ghi thanh toán' })).toHaveCount(canPay ? 1 : 0);
    });

    test(`chi tiết khoản còn mở ${canPay ? 'có' : 'không có'} nút Ghi thanh toán`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger');
      await listRow(page, DUE_PARTIAL).getByRole('link', { name: 'Xem công nợ' }).click();
      await expect(valueOf(page, 'Đối tác')).toHaveText(PARTNER_A_NAME);
      await expect(valueOf(page, 'Số gốc')).toHaveText('20,000');
      await expect(valueOf(page, 'Còn lại')).toHaveText('5,000');
      await expect(valueOf(page, 'Quy đổi VND')).toHaveText('508,400,000');
      await expect(valueOf(page, 'Trạng thái')).toHaveText('Thanh toán một phần');
      await expect(modal(page).locator('tbody tr').filter({ hasText: '15,000 USD' })).toContainText('381,300,000');
      await expect(modal(page).getByRole('link', { name: 'Ghi thanh toán' })).toHaveCount(canPay ? 1 : 0);
    });
  });
}

test.describe('Công nợ: xem và lọc', () => {
  test('danh sách hiện đúng loại, đối tác, số tiền theo đồng tiền gốc và trạng thái', async ({ page, vaoVai }) => {
    await vaoVai('KE_TOAN', '/ledger');
    await expect(listRow(page, DUE_OPEN).locator('td')).toHaveText([
      'Phải thu', PARTNER_A_NAME, 'USD', '80,000', '80,000', '2,033,640,000', DUE_OPEN, 'Chưa thanh toán', '',
    ]);
    await expect(listRow(page, 'EUR').locator('td')).toHaveText([
      'Phải trả', PARTNER_B_NAME, 'EUR', '3,000', '3,000', '—', '—', 'Chưa thanh toán', '',
    ]);
  });

  test('lọc theo loại, trạng thái, đồng tiền rồi xóa lọc', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', '/ledger');
    const bar = page.locator('xnk-filter-bar');
    const apply = bar.getByRole('button', { name: 'Lọc', exact: true });
    const reset = bar.getByRole('button', { name: 'Xóa lọc' });

    await choose(page, bar.locator('nz-select').nth(0), 'Phải trả');
    await apply.click();
    await expect(listRows(page)).toHaveCount(1);
    await expect(listRows(page)).toContainText(PARTNER_B_NAME);
    await reset.click();
    await expect(listRows(page)).toHaveCount(3);

    await choose(page, bar.locator('nz-select').nth(1), 'Thanh toán một phần');
    await apply.click();
    await expect(listRows(page)).toHaveCount(1);
    await expect(listRows(page)).toContainText(DUE_PARTIAL);
    await reset.click();

    await bar.getByPlaceholder('Đồng tiền (ví dụ USD)').fill('USD');
    await apply.click();
    await expect(listRows(page)).toHaveCount(2);
    await choose(page, bar.locator('nz-select').nth(0), 'Phải trả');
    await apply.click();
    await expect(page.getByText('Không có khoản công nợ phù hợp.')).toBeVisible();
  });

  test('đường dẫn có bộ lọc sẵn (từ bảng điều khiển) lọc ngay khi mở', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', '/ledger?kind=AP');
    await expect(listRows(page)).toHaveCount(1);
    await expect(listRows(page)).toContainText('Phải trả');
    await expect(page.locator('xnk-filter-bar nz-select').nth(0)).toContainText('Phải trả');
  });

  test('chi tiết cho biết tỷ giá đúng ngày giao dịch', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', itemPath(1));
    await expect(valueOf(page, 'Ngày giao dịch')).toHaveText('16/12/2026');
    await expect(valueOf(page, 'Tỷ giá ngày giao dịch')).toHaveText('25,400.5');
    await expect(valueOf(page, 'Mã tỷ giá đã dùng')).toHaveText('a0000000-0000-4000-8000-000000000001');
    await expect(modal(page).getByText('Chưa có thanh toán nào.')).toBeVisible();
  });

  test('mở khoản không tồn tại thì báo không tải được', async ({ page, vaoVai }) => {
    await vaoVai('KE_TOAN', itemPath(9));
    await expect(formError(page)).toContainText('Không tải được khoản công nợ');
    await expect(modal(page).getByRole('link', { name: 'Ghi thanh toán' })).toHaveCount(0);
  });
});

for (const role of rolesWith('payment:record')) {
  test.describe(`Ghi thanh toán: ${role}`, () => {
    test('trả một phần rồi trả đủ: số còn lại và trạng thái đổi theo', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger');
      await page.getByRole('link', { name: 'Ghi thanh toán' }).click();
      await fillHeader(page, PARTNER_A_NAME, 'usd', '30000.5');
      await expect(field(page, 'Đồng tiền').locator('input')).toHaveValue('USD');
      await expect(field(page, 'Hướng').locator('input')).toHaveValue('Thu tiền (phải thu)');
      await allocate(page, 0, /80,000/, '30000.25');
      await expect(modal(page).getByText('Tổng phân bổ: 30,000.25')).toBeVisible();
      await expect(modal(page).getByText('Chưa phân bổ: 0.25')).toBeVisible();
      await submit(page);

      await expect(page.getByText('Đã ghi nhận thanh toán.')).toBeVisible();
      await expect(page).toHaveURL(/\/ledger$/);
      await expect(listRow(page, DUE_OPEN)).toContainText('49,999.75');
      await expect(listRow(page, DUE_OPEN)).toContainText('Thanh toán một phần');
      await expect(listRow(page, DUE_PARTIAL)).toContainText('5,000');

      await page.getByRole('link', { name: 'Ghi thanh toán' }).click();
      await fillHeader(page, PARTNER_A_NAME, 'USD', '49999.75');
      await allocate(page, 0, /49,999\.75/, '49999.75');
      await submit(page);
      await expect(listRow(page, DUE_OPEN)).toContainText('Đã thanh toán đủ');

      await listRow(page, DUE_OPEN).getByRole('link', { name: 'Xem công nợ' }).click();
      await expect(valueOf(page, 'Số gốc')).toHaveText('80,000');
      await expect(valueOf(page, 'Còn lại')).toHaveText('0');
      await expect(modal(page).locator('tbody tr').filter({ hasText: 'USD' })).toHaveCount(2);
      // Khoản đã trả đủ thì không ghi thêm được.
      await expect(modal(page).getByRole('link', { name: 'Ghi thanh toán' })).toHaveCount(0);
    });

    test('một khoản thanh toán phân bổ vào hai khoản công nợ', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger/payments');
      await fillHeader(page, PARTNER_A_NAME, 'USD', '15000');
      await allocate(page, 0, /80,000/, '10000');
      await modal(page).getByRole('button', { name: 'Thêm dòng phân bổ' }).click();
      await allocate(page, 1, /· 5,000 ·/, '5000');
      await submit(page);
      await expect(listRow(page, DUE_OPEN)).toContainText('70,000');
      await expect(listRow(page, DUE_PARTIAL)).toContainText('Đã thanh toán đủ');
    });

    test('khoản phải trả thì hướng là chi tiền', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger/payments');
      await fillHeader(page, PARTNER_B_NAME, 'EUR', '3000');
      await expect(field(page, 'Hướng').locator('input')).toHaveValue('Chi tiền (phải trả)');
      await allocate(page, 0, /Phải trả · EUR/, '3000');
      await submit(page);
      await expect(listRow(page, 'EUR')).toContainText('Đã thanh toán đủ');
    });

    test('bấm Ghi thanh toán từ chi tiết thì điền sẵn khoản đang xem', async ({ page, vaoVai }) => {
      await vaoVai(role, itemPath(2));
      await modal(page).getByRole('link', { name: 'Ghi thanh toán' }).click();
      await expect(page).toHaveURL(/\/ledger\/payments\?accountItemId=/);
      await expect(field(page, 'Đối tác').locator('nz-select')).toContainText(PARTNER_A_NAME);
      await expect(field(page, 'Đồng tiền').locator('input')).toHaveValue('USD');
      await expect(field(page, 'Số tiền thanh toán').locator('input')).toHaveValue('5,000');
      await expect(modal(page).getByRole('textbox', { name: 'Số tiền phân bổ' })).toHaveValue('5,000');
    });

    test('thiếu thông tin thì báo lần lượt từng lỗi và không ghi', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger/payments');
      await submit(page);
      await expect(formError(page)).toHaveText('Chọn đối tác.');
      await choose(page, field(page, 'Đối tác').locator('nz-select'), PARTNER_A_NAME);
      await expect(formError(page)).toHaveText('Chọn chi nhánh.');
      await choose(page, field(page, 'Chi nhánh').locator('nz-select'), 'Hà Nội');
      await expect(formError(page)).toHaveText('Đồng tiền gồm 3 chữ cái, ví dụ USD.');
      await field(page, 'Đồng tiền').locator('input').fill('USD');
      await expect(formError(page)).toContainText('Nhập số tiền thanh toán hợp lệ');
      await field(page, 'Số tiền thanh toán').locator('input').fill('1000.12345');
      await expect(formError(page)).toContainText('tối đa 4 chữ số thập phân');
      await field(page, 'Số tiền thanh toán').locator('input').fill('1000');
      await expect(formError(page)).toHaveText('Thêm ít nhất một khoản phân bổ.');
      await expect(page).toHaveURL(/\/ledger\/payments$/);
    });

    test('phân bổ sai thì bị chặn', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger/payments');
      await fillHeader(page, PARTNER_A_NAME, 'USD', '6000');
      const amount = modal(page).getByRole('textbox', { name: 'Số tiền phân bổ' });
      await amount.fill('100');
      await submit(page);
      await expect(formError(page)).toHaveText('Chọn khoản công nợ cho mỗi dòng phân bổ.');
      await allocate(page, 0, /· 5,000 ·/, '0');
      await expect(formError(page)).toHaveText('Số tiền phân bổ phải lớn hơn 0.');
      await amount.fill('5000.0001');
      await expect(formError(page)).toHaveText('Số phân bổ vượt số còn lại của khoản công nợ.');
      await amount.fill('5000');
      await expect(formError(page)).toHaveCount(0);
      await field(page, 'Số tiền thanh toán').locator('input').fill('4999.9999');
      await expect(formError(page)).toHaveText('Tổng phân bổ vượt số tiền thanh toán.');
      await submit(page);
      await expect(page).toHaveURL(/\/ledger\/payments$/);
    });

    test('đối tác không còn khoản mở thì có thông báo', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger/payments');
      await fillHeader(page, PARTNER_B_NAME, 'USD', '100');
      await expect(modal(page).getByText(/không có khoản công nợ còn mở/)).toBeVisible();
    });

    test('ngày thanh toán dùng tỷ giá mang sang thì cảnh báo', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger/payments');
      await field(page, 'Đồng tiền').locator('input').fill('USD');
      const notice = modal(page).getByText(/Ngày thanh toán dùng tỷ giá mang sang/);
      await setPaidAt(page, '17/12/2026');
      await expect(notice).toHaveCount(0);
      await setPaidAt(page, '18/12/2026');
      await expect(notice).toBeVisible();
    });

    test('Hủy thì về danh sách, công nợ giữ nguyên', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger/payments');
      await fillHeader(page, PARTNER_A_NAME, 'USD', '5000');
      await modal(page).getByRole('link', { name: 'Hủy' }).click();
      await expect(modal(page)).toHaveCount(0);
      await expect(listRow(page, DUE_PARTIAL)).toContainText('Thanh toán một phần');
    });
  });

  test.describe(`Ghi thanh toán lúc sáng sớm: ${role}`, () => {
    test.use({ timezoneId: 'Asia/Ho_Chi_Minh' });

    test('ngày thanh toán mặc định là hôm nay theo giờ Việt Nam (FR-035)', async ({ page, vaoVai }) => {
      await page.clock.setFixedTime(new Date('2026-12-18T06:30:00+07:00'));
      await vaoVai(role, '/ledger/payments');
      await expect(page.locator('nz-date-picker[aria-label="Ngày thanh toán"] input')).toHaveValue('18/12/2026');
    });
  });

  test.describe(`Đối soát: ${role}`, () => {
    test('tải sao kê CSV và XLSX: mỗi tệp thêm một dòng kết quả', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger');
      await page.getByRole('link', { name: 'Đối soát' }).click();
      await expect(modal(page).getByText('Chưa có tệp đối soát nào.')).toBeVisible();
      const upload = modal(page).getByLabel('Chọn tệp đối soát');
      const done = modal(page).locator('tbody tr').filter({ hasText: 'Hoàn tất' });

      await upload.setInputFiles({ name: 'sao-ke.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') });
      await expect(done).toHaveCount(1);
      await expect(done.locator('td').nth(1)).toHaveText('3');
      await expect(done.locator('td').nth(2)).toHaveText('2');
      await upload.setInputFiles({ name: 'SAO-KE.XLSX', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
      await expect(done).toHaveCount(2);
    });

    test('tệp sai loại bị từ chối, chọn lại tệp đúng thì hết lỗi', async ({ page, vaoVai }) => {
      await vaoVai(role, '/ledger/reconciliation');
      const upload = modal(page).getByLabel('Chọn tệp đối soát');
      await upload.setInputFiles({ name: 'sao-ke.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
      await expect(formError(page)).toHaveText('Chỉ nhận tệp CSV hoặc XLSX.');
      await expect(modal(page).getByText('Chưa có tệp đối soát nào.')).toBeVisible();
      await upload.setInputFiles({ name: 'sao-ke.csv', mimeType: 'text/csv', buffer: Buffer.from('a\n') });
      await expect(formError(page)).toHaveCount(0);
      await expect(modal(page).getByText('Hoàn tất')).toBeVisible();
    });
  });
}
