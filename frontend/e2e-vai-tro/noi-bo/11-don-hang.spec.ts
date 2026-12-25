import type { Locator, Page } from '@playwright/test';
import { can, expect, permissionsOf, rolesWith, rolesWithout, test, type CurrentUser, type Role } from '../ho-tro/kich-ban';

/** Đơn trong dữ liệu mẫu (fixture-trade.api.ts); thuế của đơn ở fixture-finance.api.ts. */
const ORDERS = {
  approved: { id: '50000000-0000-4000-8000-000000000001', no: 'DH-2026-0001' },
  submitted: { id: '50000000-0000-4000-8000-000000000002', no: 'DH-2026-0002' },
} as const;
const CONTRACT_NO = 'HD-2026-0001';
const BEARING = 'SP-001 · Vòng bi cầu';
const PLC = 'SP-002 · Bộ điều khiển PLC';
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Người kiêm hai vai trò, để đi hết vòng đời của đơn trong một phiên (dữ liệu mẫu không chia sẻ giữa các phiên). */
const DIRECTOR_AND_SALES: Partial<CurrentUser> = {
  roles: ['GIAM_DOC_XNK', 'NV_KINH_DOANH'],
  permissions: [...new Set([...permissionsOf('GIAM_DOC_XNK'), ...permissionsOf('NV_KINH_DOANH')])],
};

/** Hộp nổi chứa chi tiết hoặc biểu mẫu (modalRoute). nz-modal không gắn tên cho role dialog nên tìm theo tiêu đề. */
const modalOf = (page: Page, title: string) =>
  page.locator('.ant-modal').filter({ has: page.locator('.ant-modal-title').getByText(title, { exact: true }) });
const detailPath = (key: keyof typeof ORDERS) => `/orders/${ORDERS[key].id}`;
const detailOf = (page: Page) => modalOf(page, 'Chi tiết đơn hàng');
const actionsOf = (page: Page) => detailOf(page).locator('.xnk-topbar__actions').locator('a, button');
const action = (page: Page, label: string) => actionsOf(page).filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) });
const statusOf = (page: Page) => detailOf(page).locator('.xnk-topbar__status');
const confirmBox = (page: Page) => page.locator('.ant-modal-confirm');
const rowOf = (page: Page, no: string) => page.getByRole('row').filter({ hasText: no });
const orderRows = (page: Page) => page.locator('tbody tr').filter({ hasText: /DH-\d{4}-/ });
const taxPanel = (page: Page) => detailOf(page).getByRole('region', { name: /^Thuế (ước tính|đã chốt)$/ });

async function choose(page: Page, select: Locator, option: string): Promise<void> {
  await select.click();
  await page.locator(`.ant-select-item-option[title="${option}"]`).click();
  // Chờ danh sách đóng hẳn, để lần chọn kế tiếp không thấy hai danh sách cùng lúc.
  await expect(page.locator('.ant-select-item-option')).toHaveCount(0);
}

const chooseField = (page: Page, label: string, option: string) =>
  choose(page, page.locator(`nz-select[aria-label="${label}"]`), option);

async function fillLine(page: Page, line: number, product: string, quantity: string, price: string): Promise<void> {
  await chooseField(page, `Hàng hóa dòng ${line}`, product);
  await page.getByLabel(`Số lượng dòng ${line}`).fill(quantity);
  await page.getByLabel(`Đơn giá dòng ${line}`).fill(price);
}

/** Tạo một đơn nháp từ danh sách và dừng ở màn hình chi tiết. */
async function createDraft(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Tạo đơn hàng' }).click();
  await chooseField(page, 'Hợp đồng đã duyệt', `${CONTRACT_NO} · USD`);
  await fillLine(page, 1, BEARING, '10', '20');
  await page.getByRole('button', { name: 'Lưu nháp' }).click();
  await expect(statusOf(page)).toHaveText('Nháp');
}

/** Các nút phải có trên chi tiết đơn, theo quyền và trạng thái (permissions.md mục 3, data-model.md mục 2). */
function expectedActions(role: Role, key: keyof typeof ORDERS): string[] {
  if (key === 'approved') return can(role, 'order:update') ? ['Hủy đơn'] : [];
  return can(role, 'order:approve') ? ['Duyệt', 'Từ chối'] : [];
}

for (const role of rolesWith('order:read')) {
  test.describe(`Đơn hàng theo quyền: ${role}`, () => {
    test('danh sách chỉ hiện nút tạo, nhập XLSX khi có quyền', async ({ page, vaoVai }) => {
      await vaoVai(role, '/orders');
      await expect(orderRows(page)).toHaveCount(2);
      await expect(page.getByRole('link', { name: 'Xem đơn hàng' })).toHaveCount(2);
      await expect(page.getByRole('link', { name: 'Tạo đơn hàng' })).toHaveCount(can(role, 'order:create') ? 1 : 0);
      await expect(page.getByRole('link', { name: 'Nhập từ XLSX' })).toHaveCount(can(role, 'order:import') ? 1 : 0);
      // Đơn mẫu đã duyệt hoặc chờ duyệt: không ai sửa được.
      await expect(page.getByRole('link', { name: 'Sửa đơn hàng' })).toHaveCount(0);
    });

    for (const key of Object.keys(ORDERS) as (keyof typeof ORDERS)[]) {
      const expected = expectedActions(role, key);
      const seesTax = can(role, 'finance:view');
      test(`chi tiết ${ORDERS[key].no} có nút: ${expected.join(', ') || 'không có'}; ${seesTax ? 'có' : 'ẩn'} khối thuế`, async ({
        page,
        vaoVai,
      }) => {
        await vaoVai(role, detailPath(key));
        await expect(detailOf(page).getByRole('heading', { name: 'Thông tin đơn' })).toBeVisible();
        await expect(actionsOf(page)).toHaveText(expected);
        await expect(taxPanel(page)).toHaveCount(seesTax ? 1 : 0);
      });
    }

    test(`chi tiết đơn ${can(role, 'contract:read') ? 'có' : 'không có'} liên kết sang hợp đồng`, async ({ page, vaoVai }) => {
      await vaoVai(role, detailPath('approved'));
      await expect(detailOf(page).getByRole('heading', { name: 'Thông tin đơn' })).toBeVisible();
      // Không có contract:read mà vẫn có liên kết thì bấm vào sẽ rơi vào trang từ chối truy cập.
      await expect(detailOf(page).locator('a[href^="/contracts/"]')).toHaveCount(can(role, 'contract:read') ? 1 : 0);
    });
  });
}

for (const role of rolesWithout('order:read')) {
  test(`${role} không mở được chi tiết đơn hàng bằng đường dẫn`, async ({ page, vaoVai }) => {
    await vaoVai(role, detailPath('approved'));
    await expect(page).toHaveURL(/\/forbidden$/);
    await expect(page.getByText(ORDERS.approved.no)).toHaveCount(0);
  });
}

test.describe('Danh sách và chi tiết đơn hàng', () => {
  test('danh sách hiện số hợp đồng, đối tác, tiền; lọc và xóa lọc', async ({ page, vaoVai }) => {
    await vaoVai('NV_CHUNG_TU', '/orders');
    const filterBar = page.locator('xnk-filter-bar');
    const apply = page.getByRole('button', { name: 'Lọc', exact: true });
    for (const text of [CONTRACT_NO, 'Shenzhen Lotus Trading', '05/11/2026', '4,550 USD', 'Đã duyệt']) {
      await expect(rowOf(page, ORDERS.approved.no)).toContainText(text);
    }

    await choose(page, filterBar.locator('nz-select').filter({ hasText: 'Trạng thái' }), 'Chờ duyệt');
    await apply.click();
    await expect(orderRows(page)).toHaveCount(1);
    await expect(rowOf(page, ORDERS.submitted.no)).toBeVisible();

    await page.getByRole('button', { name: 'Xóa lọc' }).click();
    await expect(orderRows(page)).toHaveCount(2);
    await choose(page, filterBar.locator('nz-select').filter({ hasText: 'Hướng' }), 'Xuất');
    await apply.click();
    await expect(page.getByText('Không có đơn hàng phù hợp.')).toBeVisible();
  });

  test('bộ lọc trạng thái nhận từ đường dẫn', async ({ page, vaoVai }) => {
    await vaoVai('LOGISTICS', '/orders?status=APPROVED');
    await expect(orderRows(page)).toHaveCount(1);
    await expect(rowOf(page, ORDERS.approved.no)).toBeVisible();
  });

  test('mở chi tiết từ danh sách và xem dòng hàng', async ({ page, vaoVai }) => {
    await vaoVai('THU_KHO', '/orders');
    await rowOf(page, ORDERS.approved.no).getByRole('link', { name: 'Xem đơn hàng' }).click();
    const line = detailOf(page).getByRole('row').filter({ hasText: 'SP-001' });
    for (const text of ['Vòng bi cầu', '8482.10', 'Cái', '45.5', '4,550']) {
      await expect(line).toContainText(text);
    }
    await expect(detailOf(page).getByRole('row').filter({ hasText: 'Tổng tiền' })).toContainText('4,550 USD');
  });

  test('mã đơn không tồn tại thì báo lỗi, không có nút thao tác', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/orders/khong-co');
    await expect(detailOf(page).getByRole('alert')).toHaveText('Không tải được đơn hàng. Thử lại sau.');
    await expect(actionsOf(page)).toHaveCount(0);
  });
});

test.describe('Khối thuế trong chi tiết đơn', () => {
  test('thuế ước tính ghi rõ là chưa chốt', async ({ page, vaoVai }) => {
    await vaoVai('KE_TOAN', detailPath('approved'));
    const panel = taxPanel(page);
    await expect(panel.getByRole('heading')).toHaveText('Thuế ước tính');
    await expect(panel).toContainText('Chưa phải số thuế phải nộp.');
    const duty = panel.getByRole('row').filter({ hasText: 'Thuế nhập khẩu' });
    await expect(duty).toContainText(/5\s?%/);
    await expect(duty).toContainText('100,000,000 VND');
    await expect(duty).toContainText('Ước tính');
    await expect(panel.getByRole('row').filter({ hasText: 'Thuế GTGT (VAT)' })).toContainText('210,000,000 VND');
  });

  test('thuế đã chốt hiện tiêu đề và giai đoạn đã chốt', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('submitted'));
    const panel = taxPanel(page);
    await expect(panel.getByRole('heading')).toHaveText('Thuế đã chốt');
    const duty = panel.getByRole('row').filter({ hasText: '8537.10' });
    await expect(duty).toContainText('15,252,000 VND');
    await expect(duty).toContainText('Đã chốt');
  });

  test('đơn chưa duyệt chưa có thuế', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', '/orders', DIRECTOR_AND_SALES);
    await createDraft(page);
    await expect(taxPanel(page)).toContainText('Chưa có thuế cho đơn này.');
  });
});

test.describe('Lập và sửa đơn hàng', () => {
  test('bỏ trống trường bắt buộc và số lượng bằng 0 thì báo lỗi, không lưu', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/orders/new');
    const save = page.getByRole('button', { name: 'Lưu nháp' });
    await save.click();
    for (const error of ['Chọn hợp đồng đã duyệt.', 'Chọn hàng hóa.', 'Số lượng lớn hơn 0.', 'Đơn giá không âm.']) {
      await expect(page.getByText(error, { exact: true })).toBeVisible();
    }
    await page.getByLabel('Số lượng dòng 1').fill('0');
    await expect(page.getByText('Số lượng lớn hơn 0.')).toBeVisible();
    await page.getByLabel('Số lượng dòng 1').fill('1');
    await expect(page.getByText('Số lượng lớn hơn 0.')).toHaveCount(0);
    await expect(page).toHaveURL(/\/orders\/new$/);
  });

  test('chỉ chọn được hợp đồng đã duyệt', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/orders/new');
    await page.locator('nz-select[aria-label="Hợp đồng đã duyệt"]').click();
    await expect(page.locator('.ant-select-item-option')).toHaveText([`${CONTRACT_NO} · USD`]);
  });

  test('tạo đơn từ hợp đồng: kế thừa hợp đồng, tính tiền nhiều dòng, rồi nộp', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/contracts/40000000-0000-4000-8000-000000000001');
    await modalOf(page, 'Chi tiết hợp đồng').getByRole('link', { name: 'Tạo đơn hàng' }).click();
    const form = modalOf(page, 'Tạo đơn hàng');
    await expect(form.locator('nz-select[aria-label="Hợp đồng đã duyệt"]')).toContainText(`${CONTRACT_NO} · USD`);
    await expect(form.getByText('Nhập · USD')).toBeVisible();
    await expect(form.getByRole('button', { name: 'Xóa' })).toBeDisabled();

    await fillLine(page, 1, BEARING, '3', '10.5');
    await form.getByRole('button', { name: 'Thêm dòng hàng' }).click();
    await fillLine(page, 2, PLC, '1.5', '240');
    await form.getByRole('button', { name: 'Thêm dòng hàng' }).click();
    await expect(form.locator('.total')).toContainText('—');
    await form.getByRole('button', { name: 'Xóa' }).last().click();
    await expect(form.locator('.total')).toContainText('391.5 USD');
    await form.getByRole('button', { name: 'Lưu nháp' }).click();

    await expect(page.getByText('Đã lưu đơn hàng.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Nháp');
    await expect(detailOf(page)).toContainText('Shenzhen Lotus Trading (DT-A)');
    await expect(detailOf(page).getByRole('row').filter({ hasText: 'Tổng tiền' })).toContainText('391.5 USD');
    await expect(actionsOf(page)).toHaveText(['Sửa', 'Nộp duyệt']);

    await action(page, 'Nộp duyệt').click();
    await expect(page.getByText('Đã nộp đơn hàng.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Chờ duyệt');
    await expect(actionsOf(page)).toHaveCount(0);
  });

  test('sửa đơn nháp từ danh sách và thấy số mới', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/orders');
    await createDraft(page);
    await detailOf(page).getByRole('button', { name: 'Close' }).click();
    await expect(orderRows(page)).toHaveCount(3);
    await page.getByRole('link', { name: 'Sửa đơn hàng' }).click();
    await page.getByLabel('Số lượng dòng 1').fill('12');
    await page.getByRole('button', { name: 'Lưu nháp' }).click();
    await expect(detailOf(page).getByRole('row').filter({ hasText: 'Tổng tiền' })).toContainText('240 USD');
  });

  test('sửa đơn không cho đổi sang hợp đồng khác', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/orders');
    await createDraft(page);
    await action(page, 'Sửa').click();
    await expect(page.getByLabel('Số lượng dòng 1')).toBeEditable();
    // Backend trả lỗi "Không đổi hợp đồng của đơn hàng đã lập" (OrderService.update).
    await expect(page.locator('nz-select[aria-label="Hợp đồng đã duyệt"]')).toHaveClass(/ant-select-disabled/);
  });

  test('đơn đang chờ duyệt mở biểu mẫu sửa chỉ để xem', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', `${detailPath('submitted')}/edit`);
    await expect(page.getByText('Đơn ở trạng thái này không sửa được.')).toBeVisible();
    await expect(page.getByLabel('Số lượng dòng 1')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Thêm dòng hàng' })).toHaveCount(0);
  });
});

test.describe('Duyệt, từ chối, hủy đơn hàng', () => {
  test('Giám đốc XNK duyệt đơn sau khi xác nhận', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('submitted'));
    await action(page, 'Duyệt').click();
    await expect(confirmBox(page)).toContainText('Duyệt đơn hàng này?');
    await confirmBox(page).getByRole('button', { name: 'Hủy' }).click();
    await expect(confirmBox(page)).toHaveCount(0);
    await expect(statusOf(page)).toHaveText('Chờ duyệt');

    await action(page, 'Duyệt').click();
    await confirmBox(page).getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByText('Đã duyệt đơn hàng.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Đã duyệt');
    await expect(actionsOf(page)).toHaveCount(0);
  });

  test('từ chối phải có lý do; đơn bị từ chối sửa và nộp lại được', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('submitted'), DIRECTOR_AND_SALES);
    await action(page, 'Từ chối').click();
    await page.getByRole('button', { name: 'Xác nhận từ chối' }).click();
    await expect(page.getByText('Nhập lý do từ chối.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Chờ duyệt');
    await page.getByRole('textbox', { name: 'Lý do từ chối' }).fill('Sai đơn giá');
    await page.getByRole('button', { name: 'Xác nhận từ chối' }).click();
    await expect(page.getByText('Đã từ chối đơn hàng.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Bị từ chối');

    await action(page, 'Sửa').click();
    await page.getByLabel('Đơn giá dòng 1').fill('230');
    await page.getByRole('button', { name: 'Lưu nháp' }).click();
    await expect(detailOf(page).getByRole('row').filter({ hasText: 'Tổng tiền' })).toContainText('2,300 USD');
    await action(page, 'Nộp duyệt').click();
    await expect(statusOf(page)).toHaveText('Chờ duyệt');
  });

  test('lý do từ chối chỉ có khoảng trắng thì báo lỗi', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('submitted'));
    await action(page, 'Từ chối').click();
    await page.getByRole('textbox', { name: 'Lý do từ chối' }).fill('   ');
    await page.getByRole('button', { name: 'Xác nhận từ chối' }).click();
    await expect(statusOf(page)).toHaveText('Chờ duyệt');
    await expect(page.getByText('Nhập lý do từ chối.')).toBeVisible();
  });

  test('hủy đơn đã duyệt sau khi xác nhận', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', detailPath('approved'));
    await action(page, 'Hủy đơn').click();
    await expect(confirmBox(page)).toContainText('Đơn đã hủy không khôi phục được.');
    await confirmBox(page).getByRole('button', { name: 'Hủy đơn' }).click();
    await expect(page.getByText('Đã hủy đơn hàng.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Đã hủy');
    await expect(actionsOf(page)).toHaveCount(0);
  });
});

test.describe('Nhập đơn hàng từ XLSX', () => {
  test('từ chối tệp sai loại, tệp trống, tệp quá 20 MB', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/orders/import');
    const file = page.getByLabel('Chọn tệp XLSX');
    const upload = page.getByRole('button', { name: 'Tải lên và nhập' });
    await expect(upload).toBeDisabled();
    for (const { name, size, error } of [
      { name: 'don.csv', size: 10, error: /Chỉ nhận tệp \.xlsx/ },
      { name: 'don.xlsx', size: 0, error: 'Tệp trống. Chọn tệp khác.' },
      { name: 'don.xlsx', size: 20 * 1024 * 1024 + 1, error: /Tệp vượt quá 20 MB/ },
    ]) {
      await file.setInputFiles({ name, mimeType: XLSX_TYPE, buffer: Buffer.alloc(size) });
      await expect(page.getByRole('alert')).toHaveText(error);
      await expect(upload).toBeDisabled();
    }
  });

  test('tải tệp hợp lệ, theo dõi tới khi xong, xem lỗi theo dòng', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/orders');
    await page.getByRole('link', { name: 'Nhập từ XLSX' }).click();
    await expect(page.getByText('Chưa có lần nhập nào.')).toBeVisible();
    await page.getByLabel('Chọn tệp XLSX').setInputFiles({ name: 'don.xlsx', mimeType: XLSX_TYPE, buffer: Buffer.alloc(2048) });
    await expect(page.getByText('don.xlsx')).toBeVisible();
    await page.getByRole('button', { name: 'Tải lên và nhập' }).click();

    const job = page.getByRole('region', { name: 'Lần nhập hiện tại' });
    await expect(job).toContainText('Đang chờ');
    await expect(job).toContainText('Hoàn tất', { timeout: 15_000 });
    await expect(job.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    await expect(job).toContainText('Hợp lệ 4950 · Lỗi 50 · Tổng 5000');

    const errors = page.getByRole('region', { name: 'Dòng lỗi' });
    const errorRows = errors.locator('tbody tr').filter({ hasText: /\d/ });
    await expect(errorRows).toHaveCount(20);
    await expect(errorRows.first()).toHaveText(/100\s*Mã đối tác\s*Mã đối tác không tồn tại/);
    await errors.getByRole('button', { name: 'Sau' }).click();
    await expect(errorRows.first()).toContainText('2100');
    await errors.getByRole('button', { name: 'Sau' }).click();
    await expect(errorRows).toHaveCount(10);
    await expect(errors.getByRole('button', { name: 'Sau' })).toBeDisabled();

    const history = page.getByRole('region', { name: 'Các lần nhập gần đây' });
    await expect(history.getByRole('row').filter({ hasText: 'Hoàn tất' })).toContainText(/4[.,]950/);
  });
});
