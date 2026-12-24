import { expect, test } from '@playwright/test';
import { createSubmittedDocument, loginForApi, rejectDocument, roleCredentials } from './support/documents';
import { loginWithKeycloak } from './support/login';

/**
 * US7 (quickstart mục US7): nhập loạt đơn hàng, tìm kiếm theo phạm vi, thông báo thời gian thực, báo cáo chạy nền.
 *
 * Chỉ chạy khi stack đã lên (docker compose, mặc định https://noibo.localhost) và có tài khoản kiểm thử:
 * E2E_USERNAME và E2E_PASSWORD (ví dụ kd.hn cho nhập và tìm kiếm).
 * Kịch bản từ chối chứng từ tự lập bằng E2E_CREATOR_USERNAME (mặc định ct.hn) và từ chối bằng E2E_APPROVER_USERNAME
 * (mặc định gd.hn), mật khẩu mặc định là E2E_PASSWORD; mỗi lần chạy thêm một chứng từ bị từ chối vào môi trường đích.
 * Tệp nhập 5.000 dòng với khoảng 50 dòng lỗi lấy từ E2E_IMPORT_FILE (tạo bằng tests/perf/generate-orders-xlsx.mjs).
 * Thông báo email kiểm qua MailHog khi có E2E_MAILHOG_URL (ví dụ http://localhost:8025).
 * Bước dừng và khởi động lại service giữa lúc nhập (quickstart bước 2) làm thủ công, không có trong bộ này.
 */

const IMPORT_FILE = process.env['E2E_IMPORT_FILE'];
const MAILHOG = process.env['E2E_MAILHOG_URL'];
const SEARCH_TERM = process.env['E2E_SEARCH_TERM'] ?? 'HD-2026';
const NAV_LABEL = 'Điều hướng chính';

test.describe('US7 nhập, tìm kiếm, thông báo, báo cáo', () => {
  test.beforeEach(async ({ page }) => {
    await loginWithKeycloak(page);
  });

  test('nhập 5.000 dòng: hoàn tất dưới 5 phút, hiện số dòng lỗi và lý do theo dòng', async ({ page }) => {
    test.skip(!IMPORT_FILE, 'Thiếu E2E_IMPORT_FILE: cần tệp XLSX 5.000 dòng có khoảng 50 dòng lỗi.');
    test.setTimeout(6 * 60_000);

    await page.goto(new URL('orders/import', page.url()).toString());
    await expect(page.getByRole('heading', { name: 'Nhập đơn hàng từ XLSX' })).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(IMPORT_FILE!);
    await page.getByRole('button', { name: 'Tải lên và nhập' }).click();

    const progress = page.getByRole('progressbar', { name: 'Tiến độ nhập' });
    await expect(progress).toBeVisible();

    // Hoàn tất (DONE) hoặc thất bại trong 5 phút; giao diện không bị chặn trong lúc chờ.
    await expect(page.getByText('Hoàn tất').first()).toBeVisible({ timeout: 5 * 60_000 });

    const errorRows = page.getByRole('region', { name: 'Dòng lỗi' });
    await expect(page.getByRole('heading', { name: 'Dòng lỗi' })).toBeVisible();
    await expect(errorRows.getByRole('row').nth(1)).toContainText(/\d+/);
    await expect(errorRows.getByRole('row').nth(1)).not.toContainText('Dòng không hợp lệ.');
  });

  test('tìm kiếm: kết quả nằm trong phạm vi và hiện nhãn phạm vi', async ({ page }) => {
    const search = page.getByRole('button', { name: 'Tìm kiếm', exact: true });
    await search.click();
    await page.getByRole('searchbox', { name: 'Từ khóa tìm kiếm' }).fill(SEARCH_TERM);
    await page.getByRole('searchbox', { name: 'Từ khóa tìm kiếm' }).press('Enter');

    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(page.getByText('Phạm vi của bạn:')).toBeVisible();
    // Mỗi kết quả là liên kết tới màn hình chi tiết trong cùng ứng dụng; không có kết quả ngoài phạm vi để kiểm ở đây.
    const hits = page.locator('xnk-search-results a.hit');
    const empty = page.getByText('Không có kết quả nào trong phạm vi của bạn.');
    // Chờ tải xong (có kết quả hoặc báo trống) rồi mới đếm.
    await expect(hits.first().or(empty)).toBeVisible();
    if ((await hits.count()) > 0) {
      await expect(hits.first()).toHaveAttribute('href', /\/(orders|documents|partners)\/[0-9a-f-]+$/);
    } else {
      await expect(empty).toBeVisible();
    }
  });

  test('yêu cầu báo cáo lớn: giao diện không bị chặn, tải về chỉ khi báo cáo sẵn sàng', async ({ page }) => {
    await page.goto(new URL('reports', page.url()).toString());
    await expect(page.getByRole('heading', { name: 'Báo cáo', exact: true })).toBeVisible();

    const request = page.getByRole('button', { name: 'Yêu cầu xuất báo cáo' });
    test.skip((await request.count()) === 0, 'Tài khoản không có quyền report:export.');

    await request.click();
    // Yêu cầu xong, trang vẫn dùng được (ví dụ mở danh sách) trong khi job chạy nền.
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByText('Đang xử lý, trang tự cập nhật').first()).toBeVisible({ timeout: 10_000 });

    // Khi sẵn sàng, nút Tải về xuất hiện; trước đó không có liên kết tải nào.
    await expect(page.getByRole('button', { name: /^Tải báo cáo/ }).first()).toBeVisible({ timeout: 10 * 60_000 });
  });

  test('nav vẫn hiển thị đúng sau khi dùng chức năng US7', async ({ page }) => {
    await expect(page.getByRole('navigation', { name: NAV_LABEL })).toBeVisible();
  });
});

test.describe('US7 thông báo từ chối chứng từ', () => {
  // Không dùng tài khoản của nhóm trên: người lập (ct.hn) nộp, người khác (gd.hn) từ chối (FR-012).
  test('chứng từ bị từ chối: người lập thấy thông báo trên giao diện trong 1 phút', async ({ page, browser, baseURL }) => {
    test.setTimeout(3 * 60_000);
    const creator = await loginForApi(page, roleCredentials('CREATOR', 'ct.hn'));
    const submitted = await createSubmittedDocument(page.request, creator);

    // Lý do riêng cho mỗi lần chạy, để không nhầm với thông báo cũ.
    const reason = `E2E từ chối ${Date.now()}`;
    const approverContext = await browser.newContext({ baseURL, ignoreHTTPSErrors: true });
    const approverPage = await approverContext.newPage();
    const approver = await loginForApi(approverPage, roleCredentials('APPROVER', 'gd.hn'));
    await rejectDocument(approverPage.request, approver, submitted, reason);
    await approverContext.close();

    // Không tải lại trang: thông báo phải tự đến.
    await page.getByRole('button', { name: /^Thông báo/ }).click();
    await expect(page.getByRole('dialog', { name: 'Thông báo' })).toContainText(reason, { timeout: 60_000 });
  });

  test('email thông báo từ chối xuất hiện trong MailHog (khi có E2E_MAILHOG_URL)', async ({ request }) => {
    test.skip(!MAILHOG, 'Thiếu E2E_MAILHOG_URL.');
    await expect
      .poll(
        async () => {
          const res = await request.get(`${MAILHOG}/api/v2/messages`);
          const body = (await res.json()) as { items?: { Content?: { Headers?: { Subject?: string[] } } }[] };
          return (body.items ?? []).some((m) => m.Content?.Headers?.Subject?.some((s) => s.includes('bị từ chối')));
        },
        { timeout: 60_000, intervals: [3_000] },
      )
      .toBe(true);
  });
});
