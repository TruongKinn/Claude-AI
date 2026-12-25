import type { Page } from '@playwright/test';
import { can, expect, rolesWith, rolesWithout, test } from '../ho-tro/kich-ban';

const READERS = rolesWith('report:view');
const EXPORTERS = rolesWith('report:view', 'report:export');
const TWO_BRANCHES = ['GIAM_DOC_XNK', 'KE_TOAN', 'QUAN_TRI'];

const reportRow = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });

const dateInput = (page: Page, label: string) => page.locator(`nz-date-picker[aria-label="${label}"] input`);

/** Gõ ngày rồi bấm đúng ô ngày trên lịch; không dùng Enter vì Enter còn gửi cả biểu mẫu (có test riêng). */
async function fillDate(page: Page, label: string, value: string): Promise<void> {
  const input = dateInput(page, label);
  await input.click();
  await input.fill(value);
  await page.locator('.ant-picker-cell-in-view.ant-picker-cell-selected').click();
  await expect(page.locator('.ant-picker-dropdown')).toHaveCount(0);
  await expect(input).toHaveValue(value);
}

test.describe('Báo cáo', () => {
  for (const role of READERS) {
    test(`${role}: ${can(role, 'report:export') ? 'yêu cầu và tải được' : 'chỉ xem, không yêu cầu và không tải'}`, async ({ page, vaoVai }) => {
      const exportable = can(role, 'report:export') ? 1 : 0;
      await vaoVai(role, '/reports');
      const done = reportRow(page, 'Sẵn sàng');
      await expect(done).toContainText('Đơn hàng');
      await expect(page.getByRole('region', { name: 'Yêu cầu báo cáo mới' })).toHaveCount(exportable);
      await expect(page.getByRole('button', { name: 'Yêu cầu xuất báo cáo' })).toHaveCount(exportable);
      await expect(done.getByRole('button', { name: 'Tải báo cáo Đơn hàng' })).toHaveCount(exportable);
      await expect(done.getByText('Cần quyền xuất báo cáo')).toHaveCount(1 - exportable);
      // Báo cáo đang chạy hoặc thất bại không ai tải được.
      await expect(reportRow(page, 'Lô hàng')).toContainText('Đang xử lý, trang tự cập nhật');
      await expect(reportRow(page, 'Thuế và thông quan')).toContainText('Dữ liệu thuế thiếu biểu');
      await expect(reportRow(page, 'Thuế và thông quan')).toContainText('Không có tệp để tải');
      await expect(page.locator('tbody').getByRole('button')).toHaveCount(exportable);
    });
  }

  test('bảng có dữ liệu thì không kèm dòng "Trống"', async ({ page, vaoVai }) => {
    await vaoVai(READERS[0], '/reports');
    await expect(reportRow(page, 'Sẵn sàng')).toBeVisible();
    await expect(page.locator('main table').getByText('Trống', { exact: true })).toHaveCount(0);
  });

  for (const role of EXPORTERS) {
    test(`${role}: bấm chuột vào ô loại báo cáo thì danh sách mở ra`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/reports');
      await page.locator('nz-select[aria-label="Loại báo cáo"]').click();
      await expect(page.locator('.ant-select-item-option')).toHaveCount(6);
    });

    test(`${role}: gõ ngày rồi Enter chỉ chốt ngày, không tự gửi yêu cầu`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/reports');
      await expect(reportRow(page, 'Sẵn sàng')).toHaveCount(1);
      const input = dateInput(page, 'Từ ngày');
      await input.click();
      await input.fill('01/11/2026');
      await input.press('Enter');
      await expect(input).toHaveValue('01/11/2026');
      await page.getByRole('heading', { name: 'Báo cáo', level: 1 }).click();
      // Loại mặc định là Đơn hàng: vẫn chỉ có một báo cáo sẵn từ đầu.
      await expect(reportRow(page, 'Đơn hàng')).toHaveCount(1);
    });

    test(`${role}: yêu cầu báo cáo tồn kho, chờ xong thì tải được`, async ({ page, vaoVai }) => {
      await page.addInitScript(() => {
        window.open = (url) => {
          document.documentElement.dataset['opened'] = String(url);
          return null;
        };
      });
      await vaoVai(role, '/reports');
      // Chọn bằng bàn phím; chọn bằng chuột có test riêng.
      const type = page.locator('nz-select[aria-label="Loại báo cáo"]');
      await type.locator('input').press('ArrowDown');
      await expect(type).toHaveClass(/ant-select-open/);
      await page.locator('.ant-select-item-option[title="Tồn kho"]').click();
      await fillDate(page, 'Từ ngày', '01/11/2026');
      await fillDate(page, 'Đến ngày', '30/11/2026');
      await page.getByRole('button', { name: 'Yêu cầu xuất báo cáo' }).click();

      const job = reportRow(page, 'Tồn kho');
      await expect(job).toContainText('Đang chờ');
      await expect(job.getByRole('button')).toHaveCount(0);
      // FR-028: chạy nền, trang tự cập nhật khi xong.
      await expect(job).toContainText('Sẵn sàng', { timeout: 20_000 });
      await job.getByRole('button', { name: 'Tải báo cáo Tồn kho' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-opened', /^about:blank#/);
    });

    test(`${role}: ngày bắt đầu sau ngày kết thúc thì báo lỗi và khóa nút`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/reports');
      const submit = page.getByRole('button', { name: 'Yêu cầu xuất báo cáo' });
      await fillDate(page, 'Từ ngày', '30/11/2026');
      await expect(submit).toBeEnabled();
      await fillDate(page, 'Đến ngày', '01/11/2026');
      await expect(page.getByRole('alert')).toHaveText('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      await expect(submit).toBeDisabled();
      await fillDate(page, 'Đến ngày', '30/11/2026');
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(submit).toBeEnabled();
    });
  }
});

test.describe('Trang tìm kiếm', () => {
  for (const role of READERS) {
    test(`${role}: thấy kết quả theo nhóm và đúng phạm vi chi nhánh của mình`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/search?q=2026');
      const orders = page.getByRole('region', { name: 'Đơn hàng' });
      await expect(orders.getByRole('heading')).toHaveText('Đơn hàng (2)');
      await expect(orders.getByRole('link', { name: /DH-2026-0007/ })).toHaveAttribute('href', '/orders/60000000-0000-4000-8000-000000000007');
      await expect(page.locator('main .scope__chip')).toHaveText([
        TWO_BRANCHES.includes(role) ? 'Chi nhánh: Hà Nội, TP. Hồ Chí Minh' : 'Chi nhánh: Hà Nội',
      ]);
    });
  }

  test('tìm theo tên đối tác, từ khóa nằm trên đường dẫn', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/search');
    await expect(page.getByText('Nhập ít nhất 2 ký tự để tìm kiếm.')).toBeVisible();
    await page.getByRole('main').getByRole('searchbox', { name: 'Từ khóa tìm kiếm' }).fill('  đối tác  ');
    await page.getByRole('main').getByRole('button', { name: 'Tìm', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Đối tác' }).getByRole('link')).toHaveText(/Công ty đối tác A/);
    expect(new URL(page.url()).searchParams.get('q')).toBe('đối tác');
  });

  test('lọc theo loại kết quả, bỏ lọc thì hiện lại đủ', async ({ page, vaoVai }) => {
    await vaoVai('NV_CHUNG_TU', '/search?q=00');
    const main = page.getByRole('main');
    await expect(main.getByRole('region')).toHaveCount(2);
    const chip = main.getByRole('group', { name: 'Loại kết quả' }).getByRole('button', { name: 'Chứng từ' });
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await expect(main.getByRole('region')).toHaveCount(1);
    await expect(main.getByRole('region', { name: 'Chứng từ' }).getByRole('link')).toHaveText(/CI-0042/);
    await chip.click();
    await expect(main.getByRole('region')).toHaveCount(2);
  });

  test('không có kết quả và từ khóa quá ngắn', async ({ page, vaoVai }) => {
    await vaoVai('KE_TOAN', '/search?q=khong-co-gi');
    await expect(page.getByText('Không có kết quả nào trong phạm vi của bạn.')).toBeVisible();
    const field = page.getByRole('main').getByRole('searchbox', { name: 'Từ khóa tìm kiếm' });
    await field.fill('a');
    await field.press('Enter');
    await expect(page.getByText('Nhập ít nhất 2 ký tự để tìm kiếm.')).toBeVisible();
  });
});

test.describe('Tìm kiếm toàn cục', () => {
  for (const role of READERS) {
    test(`${role}: mở từ thanh bên, xem nhanh rồi Enter tới trang đầy đủ`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
      const panel = page.getByRole('dialog', { name: 'Tìm kiếm toàn hệ thống' });
      const field = panel.getByRole('searchbox', { name: 'Từ khóa tìm kiếm' });
      await expect(field).toBeFocused();
      await field.fill('CI-0042');
      await expect(panel.getByRole('region', { name: 'Chứng từ' }).getByRole('link')).toHaveText(/CI-0042/);
      await field.press('Enter');
      await expect(page).toHaveURL(/\/search\?q=CI-0042$/);
      await expect(panel).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('region', { name: 'Chứng từ' })).toBeVisible();
    });
  }

  for (const role of rolesWithout('report:view')) {
    test(`${role}: phím tắt Ctrl+K không mở tìm kiếm`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      await expect(page.locator('h1')).toHaveText(`Xin chào, Kiểm thử ${role}`);
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('dialog', { name: 'Tìm kiếm toàn hệ thống' })).toHaveCount(0);
    });

    // FR-005: thao tác không có quyền phải ẩn hoặc khóa, không để nút bấm mà không có gì xảy ra.
    test(`${role}: nút tìm kiếm bị ẩn hoặc khóa`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      await expect(page.locator('h1')).toHaveText(`Xin chào, Kiểm thử ${role}`);
      await expect(page.locator('button[data-xnk-action="search"]:enabled:visible')).toHaveCount(0);
    });
  }

  test('Ctrl+K mở, Esc đóng, bấm kết quả thì mở chi tiết', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH');
    await expect(page.locator('xnk-dashboard-charts')).toBeVisible();
    const panel = page.getByRole('dialog', { name: 'Tìm kiếm toàn hệ thống' });
    await page.keyboard.press('Control+k');
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await page.keyboard.press('Control+k');
    await panel.getByRole('searchbox').fill('đối tác A');
    await panel.getByRole('link', { name: /Công ty đối tác A/ }).click();
    await expect(page).toHaveURL(/\/partners\/10000000-0000-4000-8000-00000000000a$/);
    await expect(panel).toHaveCount(0);
  });
});
