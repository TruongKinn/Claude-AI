import type { Locator, Page } from '@playwright/test';
import { can, expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Màn hình job định kỳ. Dữ liệu mẫu có mốc giờ Việt Nam nên cố định múi giờ của trình duyệt. */
test.use({ timezoneId: 'Asia/Ho_Chi_Minh' });

const PATH = '/scheduled-jobs';
const ADMINS = rolesWith('user:manage');
const ADMIN = ADMINS[0];
const TY_GIA = 'Đồng bộ tỷ giá';
const CONG_NO = 'Đánh giá lại công nợ AR/AP';
const QUET_MA_DOC = 'Quét mã độc chứng từ';

const jobRow = (page: Page, name: string): Locator => page.getByRole('main').getByRole('row').filter({ hasText: name });
const historyRows = (dialog: Locator): Locator => dialog.getByRole('row').filter({ hasText: /\d{2}\/\d{2}\/\d{4}/ });
const statusFilter = (dialog: Locator): Locator => dialog.getByRole('search', { name: 'Lọc lịch sử chạy' }).locator('nz-select');

async function openDialog(page: Page, job: string, button: 'Lịch sử' | 'Sửa lịch'): Promise<Locator> {
  await jobRow(page, job).getByRole('button', { name: button }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: `${button}: ${job}` });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function confirm(page: Page, title: string, ok: string): Promise<void> {
  await page.getByRole('dialog').filter({ hasText: title }).getByRole('button', { name: ok }).click();
}

async function fillDate(dialog: Locator, index: number, value: string): Promise<void> {
  const input = dialog.locator('nz-date-picker input').nth(index);
  await input.click();
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

for (const role of ADMINS) {
  test(`${role}: nút sửa lịch và chạy ngay đúng quyền, job chạy liên tục không có nút chạy ngay`, async ({ page, vaoVai }) => {
    await vaoVai(role, PATH);
    const manage = can(role, 'user:manage') ? 1 : 0;
    for (const job of [TY_GIA, CONG_NO, QUET_MA_DOC]) {
      await expect(jobRow(page, job).getByRole('button', { name: 'Lịch sử' }), job).toHaveCount(1);
      await expect(jobRow(page, job).getByRole('button', { name: 'Sửa lịch' }), job).toHaveCount(manage);
      await expect(jobRow(page, job).getByRole('button', { name: 'Chạy ngay' }), job).toHaveCount(job === QUET_MA_DOC ? 0 : manage);
    }
  });
}

test.describe('Job định kỳ: danh sách và lịch sử', () => {
  test('danh sách hiện lịch, service và kết quả gần nhất', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    await expect(jobRow(page, TY_GIA)).toContainText('0 0 9 * * *');
    await expect(jobRow(page, TY_GIA)).toContainText('finance-service');
    await expect(jobRow(page, TY_GIA)).toContainText('Thành công');
    await expect(jobRow(page, QUET_MA_DOC)).toContainText('logistics-service');
  });

  test('lọc lịch sử theo trạng thái rồi xóa lọc', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    const dialog = await openDialog(page, CONG_NO, 'Lịch sử');
    await expect(historyRows(dialog)).toHaveCount(3);
    await statusFilter(dialog).click();
    await page.locator('.ant-select-item-option[title="Có lỗi"]').click();
    await dialog.getByRole('button', { name: 'Áp dụng' }).click();
    await expect(historyRows(dialog)).toHaveCount(1);
    await expect(historyRows(dialog)).toContainText('Thiếu tỷ giá gốc của công nợ');
    await dialog.getByRole('button', { name: 'Xóa lọc' }).click();
    await expect(historyRows(dialog)).toHaveCount(3);
  });

  test('lọc lịch sử theo khoảng ngày, chặn khoảng ngày ngược', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    const dialog = await openDialog(page, CONG_NO, 'Lịch sử');
    await fillDate(dialog, 0, '18/12/2026');
    await fillDate(dialog, 1, '17/12/2026');
    await expect(dialog.getByRole('alert')).toContainText('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
    await expect(dialog.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
    // Ngày "đến" được tính trọn ngày: lượt 23:00 ngày 18/12 vẫn khớp.
    await fillDate(dialog, 1, '18/12/2026');
    await dialog.getByRole('button', { name: 'Áp dụng' }).click();
    await expect(historyRows(dialog)).toHaveCount(2);
    await expect(historyRows(dialog).filter({ hasText: '18/12/2026 23:00:00' })).toHaveCount(1);
  });
});

test.describe('Job định kỳ: chạy ngay', () => {
  test('phải xác nhận, chạy xong có thông báo và dòng lịch sử thủ công', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    await jobRow(page, TY_GIA).getByRole('button', { name: 'Chạy ngay' }).click();
    await confirm(page, `Chạy job "${TY_GIA}" ngay?`, 'Hủy');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(jobRow(page, TY_GIA)).toContainText('Theo lịch');

    await jobRow(page, TY_GIA).getByRole('button', { name: 'Chạy ngay' }).click();
    await confirm(page, `Chạy job "${TY_GIA}" ngay?`, 'Chạy ngay');
    await expect(page.getByRole('status').filter({ hasText: `Đã chạy "${TY_GIA}"` })).toBeVisible();
    await expect(jobRow(page, TY_GIA)).toContainText('Thủ công');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const dialog = await openDialog(page, TY_GIA, 'Lịch sử');
    await expect(historyRows(dialog)).toHaveCount(3);
    await expect(historyRows(dialog).first()).toContainText('Thủ công');
  });
});

test.describe('Job định kỳ: sửa lịch', () => {
  test('cron sai số trường thì báo lỗi và khóa nút lưu', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    const dialog = await openDialog(page, TY_GIA, 'Sửa lịch');
    const cron = dialog.getByLabel('Biểu thức cron');
    const save = dialog.getByRole('button', { name: 'Lưu lịch' });
    await expect(cron).toHaveValue('0 0 9 * * *');
    await cron.fill('');
    await expect(dialog.getByRole('alert')).toContainText('Nhập biểu thức cron.');
    await expect(save).toBeDisabled();
    await cron.fill('0 9 * * *');
    await expect(dialog.getByRole('alert')).toContainText('Cần đúng 6 trường');
    await expect(save).toBeDisabled();
    await dialog.getByText('Hằng ngày lúc 02:30').click();
    await expect(cron).toHaveValue('0 30 2 * * *');
    await expect(save).toBeEnabled();
  });

  test('đổi cron, múi giờ, tắt lịch kèm lý do rồi thấy trong lịch sử thay đổi', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    const editor = await openDialog(page, TY_GIA, 'Sửa lịch');
    await editor.getByLabel('Biểu thức cron').fill('0 30 2 * * *');
    await editor.locator('nz-select').click();
    await page.locator('.ant-select-item-option[title="Asia/Tokyo"]').click();
    await editor.getByRole('checkbox', { name: 'Bật lịch' }).uncheck();
    await editor.getByLabel('Lý do thay đổi').fill('Bảo trì nguồn tỷ giá');
    await editor.getByRole('button', { name: 'Lưu lịch' }).click();

    const ask = page.getByRole('dialog').filter({ hasText: `Xác nhận đổi lịch "${TY_GIA}"?` });
    await expect(ask).toContainText('0 0 9 * * * (Asia/Ho_Chi_Minh) (Bật)');
    await expect(ask).toContainText('0 30 2 * * * (Asia/Tokyo) (Tắt)');
    await ask.getByRole('button', { name: 'Lưu lịch' }).click();
    await expect(page.getByRole('status').filter({ hasText: `Đã lưu lịch "${TY_GIA}"` })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(jobRow(page, TY_GIA)).toContainText('0 30 2 * * *');
    await expect(jobRow(page, TY_GIA)).toContainText('Asia/Tokyo');
    await expect(jobRow(page, TY_GIA)).toContainText('Đã tắt');

    const history = await openDialog(page, TY_GIA, 'Lịch sử');
    const change = historyRows(history).filter({ hasText: 'Bảo trì nguồn tỷ giá' });
    await expect(change).toContainText('Asia/Ho_Chi_Minh → Asia/Tokyo');
    await expect(change).toContainText('Bật → Tắt');
  });

  test('khôi phục mặc định đưa nháp về lịch của code', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    const dialog = await openDialog(page, CONG_NO, 'Sửa lịch');
    await dialog.getByLabel('Biểu thức cron').fill('0 0 5 * * *');
    await dialog.getByRole('checkbox', { name: 'Bật lịch' }).uncheck();
    await dialog.getByRole('button', { name: 'Khôi phục mặc định' }).click();
    await expect(dialog.getByLabel('Biểu thức cron')).toHaveValue('0 0 1 * * *');
    await expect(dialog.getByRole('checkbox', { name: 'Bật lịch' })).toBeChecked();
    // Hủy thì danh sách không đổi.
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(jobRow(page, CONG_NO)).toContainText('0 0 1 * * *');
  });
});

test.describe('Job định kỳ: lỗi từ API', () => {
  const FINANCE = '/api/finance/v1/jobs';
  const LOGISTICS = '/api/logistics/v1/jobs';
  const SCHEDULE = { name: 'exchange-rate-sync', cron: '0 0 9 * * *', timeZone: 'Asia/Ho_Chi_Minh', enabled: true, defaultCron: '0 0 9 * * *' };
  const JOB = {
    ...SCHEDULE, displayName: TY_GIA, service: 'finance-service', manualRunnable: true, running: false,
    lastRun: null, consecutiveFailures: 3, failureAlert: true, nextRunAt: null,
  };

  test.beforeEach(async ({ page, giaLapApi }) => {
    // Harness luôn bật dữ liệu mẫu; đổi thẻ meta về "api" trước khi ứng dụng khởi động để thử lỗi HTTP thật.
    await page.addInitScript(() => {
      document.addEventListener('readystatechange', () => {
        document.querySelector('meta[name="xnk-data-source"]')?.setAttribute('content', 'api');
      });
    });
    giaLapApi('GET', /^\/api\/platform\/v1\/notifications/, () => ({ json: { items: [], nextCursor: null, unreadCount: 0 } }));
    giaLapApi('GET', '/api/master/v1/branches', () => ({ json: { items: [], page: 0, size: 50, totalItems: 0 } }));
    giaLapApi('GET', FINANCE, () => ({ json: [JOB] }));
    giaLapApi('GET', LOGISTICS, () => ({ json: [] }));
    giaLapApi('GET', `${FINANCE}/${JOB.name}/schedule`, () => ({
      json: { ...SCHEDULE, defaultTimeZone: 'Asia/Ho_Chi_Minh', updatedBy: null, updatedAt: null, nextRunAt: null },
    }));
  });

  test('một service lỗi thì vẫn hiện job còn lại, và cảnh báo thất bại liên tiếp', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('GET', LOGISTICS, () => ({ status: 503, json: { title: 'Không khả dụng', status: 503 } }));
    await vaoVai(ADMIN, PATH);
    await expect(page.getByRole('alert').filter({ hasText: 'Không lấy được job của: Logistics' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: `${TY_GIA}: Thất bại 3 lần liên tiếp` })).toBeVisible();
    await expect(jobRow(page, TY_GIA)).toHaveCount(1);
  });

  test('chạy ngay gặp 409 thì báo không chạy được', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('POST', `${FINANCE}/${JOB.name}/runs`, () => ({
      status: 409,
      json: { title: 'Xung đột', status: 409, code: 'INVALID_STATE_TRANSITION', detail: `Job ${JOB.name} đang chạy, thử lại sau` },
    }));
    await vaoVai(ADMIN, PATH);
    await jobRow(page, TY_GIA).getByRole('button', { name: 'Chạy ngay' }).click();
    await confirm(page, `Chạy job "${TY_GIA}" ngay?`, 'Chạy ngay');
    await expect(page.getByRole('status').filter({ hasText: `Không chạy được "${TY_GIA}".` })).toBeVisible();
  });

  test('lưu lịch bị 422 thì hiện lý do trong hộp thoại, không đóng', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('PUT', `${FINANCE}/${JOB.name}/schedule`, () => ({
      status: 422,
      json: { title: 'Dữ liệu không hợp lệ', status: 422, errors: [{ field: 'cron', message: 'Chu kỳ tối thiểu là 5 giây' }] },
    }));
    await vaoVai(ADMIN, PATH);
    const dialog = await openDialog(page, TY_GIA, 'Sửa lịch');
    await dialog.getByLabel('Biểu thức cron').fill('* * * * * *');
    await dialog.getByRole('button', { name: 'Lưu lịch' }).click();
    await confirm(page, `Xác nhận đổi lịch "${TY_GIA}"?`, 'Lưu lịch');
    await expect(dialog.getByRole('alert')).toContainText('Chu kỳ tối thiểu là 5 giây');
    await expect(dialog.getByLabel('Biểu thức cron')).toHaveValue('* * * * * *');
  });

  test('tải lịch sử lỗi thì báo trong hộp thoại', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('GET', new RegExp(`^${FINANCE}/${JOB.name}/(runs|schedule/history)$`), () => ({ status: 500, json: { title: 'Lỗi', status: 500 } }));
    await vaoVai(ADMIN, PATH);
    const dialog = await openDialog(page, TY_GIA, 'Lịch sử');
    await expect(dialog.getByText('Không tải được lịch sử. Thử lại sau.')).toBeVisible();
    await expect(dialog.getByText('Không tải được lịch sử thay đổi lịch.')).toBeVisible();
  });
});
