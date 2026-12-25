import type { Locator, Page } from '@playwright/test';
import { can, expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Màn hình AI tự duyệt đơn. Kỳ vọng: docs/superpowers/specs/2026-12-20-ai-auto-approve-design.md và ai-approval.yaml. */
const PATH = '/ai-approval';
const READERS = rolesWith('ai_approval:read');
const MANAGER = rolesWith('ai_approval:read', 'ai_approval:manage')[0];

const DA_DUYET = 'DH-2026-000102';
const CHUYEN_NGUOI = 'DH-2026-000103';

const branches = (page: Page): Locator => page.getByRole('region', { name: '1. Bật theo chi nhánh' }).getByRole('article');
/** nz-switch là button thường, không có role switch. */
const toggle = (card: Locator): Locator => card.locator('button.ant-switch');
const bands = (page: Page): Locator => page.getByRole('region', { name: '3. Khung giá sản phẩm' }).getByRole('article');
const bandForm = (page: Page): Locator => page.getByRole('group', { name: 'Thêm hoặc sửa khung giá' });
const decisions = (page: Page): Locator => page.getByRole('table', { name: 'Quyết định của AI' });
const row = (page: Page, text: string): Locator => decisions(page).getByRole('row').filter({ hasText: text });
const kpi = (page: Page, label: string): Locator =>
  page.getByRole('list', { name: 'Tóm tắt hôm nay' }).getByRole('listitem').filter({ hasText: label }).locator('strong');

async function pickOption(page: Page, select: Locator, title: string): Promise<void> {
  await select.click();
  await page.locator(`.ant-select-item-option[title="${title}"]`).click();
}

async function revoke(page: Page, orderNo: string, reason: string): Promise<void> {
  await row(page, orderNo).getByRole('button', { name: 'Hủy duyệt' }).click();
  const form = page.getByRole('region', { name: 'Hủy duyệt đơn' });
  await form.getByLabel('Lý do (bắt buộc)').fill(reason);
  await form.getByRole('button', { name: 'Hủy duyệt' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(`Hủy duyệt đơn ${orderNo}?`);
  await dialog.getByRole('button', { name: 'Hủy duyệt' }).click();
}

/** Harness luôn bật dữ liệu mẫu; đổi thẻ meta về "api" trước khi ứng dụng khởi động để thử lỗi HTTP thật. */
async function dungApiThat(page: Page): Promise<void> {
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      document.querySelector('meta[name="xnk-data-source"]')?.setAttribute('content', 'api');
    });
  });
}

test.describe('AI tự duyệt: quyền', () => {
  for (const role of READERS) {
    const manage = can(role, 'ai_approval:manage');
    test(`${role} ${manage ? 'thấy' : 'không thấy'} các nút sửa và hủy duyệt`, async ({ page, vaoVai }) => {
      await vaoVai(role, PATH);
      await expect(row(page, DA_DUYET)).toBeVisible();
      const n = (count: number): number => (manage ? count : 0);
      await expect(branches(page).getByRole('button', { name: 'Lưu' })).toHaveCount(n(2));
      await expect(row(page, DA_DUYET).getByRole('button', { name: 'Hủy duyệt' })).toHaveCount(n(1));
      await expect(bands(page).getByRole('button', { name: 'Xóa' })).toHaveCount(n(1));
      await expect(bandForm(page)).toHaveCount(n(1));
      // Thiết kế mục 10: không có nút cho người dùng kích hoạt AI duyệt.
      await expect(page.getByRole('button', { name: /AI duyệt|Duyệt ngay/ })).toHaveCount(0);
    });
  }

  test('chỉ có ai_approval:read thì xem được nhưng không sửa được', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH, { permissions: ['ai_approval:read', 'product:read', 'notification:read'] });
    await expect(row(page, DA_DUYET)).toBeVisible();
    await expect(branches(page)).toHaveCount(2);
    for (const control of ['Lưu', 'Hủy duyệt', 'Sửa', 'Xóa', 'Lưu khung giá']) {
      await expect(page.getByRole('main').getByRole('button', { name: control, exact: true }), control).toHaveCount(0);
    }
    for (const card of await branches(page).all()) {
      await expect(toggle(card)).toBeDisabled();
      await expect(card.getByLabel('Trần tiền một đơn')).toBeDisabled();
      await expect(card.getByLabel('Trần số đơn mỗi ngày')).toBeDisabled();
    }
  });
});

test.describe('AI tự duyệt: cấu hình chi nhánh', () => {
  test('hiện trạng thái chạy và số liệu tóm tắt', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    await expect(page.getByText('AI tự duyệt đang chạy ở 1 chi nhánh.')).toBeVisible();
    await expect(kpi(page, 'Đã AI duyệt hôm nay')).toHaveText('2');
    await expect(kpi(page, 'Chi nhánh đang bật')).toHaveText('1 / 2');
    await expect(kpi(page, 'Chuyển người duyệt')).toHaveText('1');
    await expect(kpi(page, 'Khung giá sản phẩm')).toHaveText('1');
  });

  test('chưa đặt trần tiền thì không bật được, đặt rồi thì lưu và chạy', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    const card = branches(page).nth(1);
    const save = card.getByRole('button', { name: 'Lưu' });
    await toggle(card).click();
    await expect(card.getByRole('alert')).toContainText('Bật AI tự duyệt cần đặt trần tiền một đơn');
    await expect(save).toBeDisabled();

    await card.getByLabel('Trần tiền một đơn').fill('25000');
    await card.getByLabel('Trần số đơn mỗi ngày').fill('5');
    await expect(card.getByRole('alert')).toHaveCount(0);
    await save.click();
    await expect(page.getByText('Đã lưu cấu hình chi nhánh.')).toBeVisible();
    await expect(page.getByText('AI tự duyệt đang chạy ở 2 chi nhánh.')).toBeVisible();
    await expect(kpi(page, 'Chi nhánh đang bật')).toHaveText('2 / 2');
    await expect(card.getByLabel('Trần tiền một đơn')).toHaveValue('25,000');
    await expect(card).toContainText('0 / 5');
  });

  test('tắt chi nhánh cuối cùng thì báo chưa chi nhánh nào được bật', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    const card = branches(page).first();
    await toggle(card).click();
    await card.getByRole('button', { name: 'Lưu' }).click();
    await expect(page.getByText('chưa chi nhánh nào được bật')).toBeVisible();
    await expect(toggle(card)).not.toHaveClass(/ant-switch-checked/);
  });

  test('trần tiền và trần số đơn sai thì báo lỗi, khóa nút Lưu', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    const card = branches(page).first();
    const max = card.getByLabel('Trần tiền một đơn');
    const cap = card.getByLabel('Trần số đơn mỗi ngày');
    const cases: [Locator, string, string][] = [
      [max, '0', 'phải lớn hơn 0'],
      [max, '1.23456', 'tối đa 4 chữ số thập phân'],
      [cap, '1001', 'số nguyên từ 0 đến 1000'],
      [cap, '2.5', 'số nguyên từ 0 đến 1000'],
    ];
    for (const [input, wrong, message] of cases) {
      const before = await input.inputValue();
      await input.fill(wrong);
      await expect(card.getByRole('alert')).toContainText(message);
      await expect(card.getByRole('button', { name: 'Lưu' })).toBeDisabled();
      await input.fill(before);
      await expect(card.getByRole('alert')).toHaveCount(0);
    }
  });
});

test.describe('AI tự duyệt: quyết định', () => {
  test('nêu lý do đơn bị chuyển người duyệt và lọc theo kết quả', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    await expect(row(page, CHUYEN_NGUOI)).toContainText('Chuyển người duyệt');
    await expect(row(page, CHUYEN_NGUOI)).toContainText('Dòng 1: đơn giá ngoài khung giá');
    await expect(row(page, CHUYEN_NGUOI)).toContainText('✗ Đơn giá trong khung giá');
    await expect(row(page, CHUYEN_NGUOI).getByRole('button', { name: 'Hủy duyệt' })).toHaveCount(0);

    const filter = page.getByRole('search', { name: 'Lọc quyết định' }).locator('nz-select');
    await pickOption(page, filter, 'AI đã duyệt');
    await expect(row(page, 'DH-')).toHaveCount(2);
    await expect(row(page, CHUYEN_NGUOI)).toHaveCount(0);
    await pickOption(page, filter, 'Đã hủy duyệt');
    await expect(page.getByText('AI chưa có quyết định nào.')).toBeVisible();
    await pickOption(page, filter, 'Tất cả');
    await expect(row(page, 'DH-')).toHaveCount(3);
  });

  test('hủy duyệt bắt buộc có lý do, có xác nhận và ghi thêm nhật ký', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    await row(page, DA_DUYET).getByRole('button', { name: 'Hủy duyệt' }).click();
    const form = page.getByRole('region', { name: 'Hủy duyệt đơn' });
    const submit = form.getByRole('button', { name: 'Hủy duyệt' });
    await expect(submit).toBeDisabled();
    await form.getByLabel('Lý do (bắt buộc)').fill('   ');
    await expect(submit).toBeDisabled();

    // Bấm Đóng ở hộp xác nhận thì chưa hủy gì.
    await form.getByLabel('Lý do (bắt buộc)').fill('Sai đối tác');
    await submit.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(row(page, DA_DUYET)).toHaveCount(1);
    await form.getByRole('button', { name: 'Đóng' }).click();
    await expect(form).toHaveCount(0);

    await revoke(page, DA_DUYET, 'Sai đối tác');
    await expect(page.getByText('Đã hủy duyệt đơn.')).toBeVisible();
    // Không xóa bản ghi cũ: đơn có thêm dòng "Đã hủy duyệt" và không hủy lần hai được.
    await expect(row(page, DA_DUYET)).toHaveCount(2);
    await expect(row(page, DA_DUYET).first()).toContainText('Sai đối tác');
    await expect(row(page, DA_DUYET).getByRole('button', { name: 'Hủy duyệt' })).toHaveCount(0);
  });

  test('đơn đã hủy duyệt vẫn không có nút Hủy duyệt khi lọc "AI đã duyệt"', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    await revoke(page, DA_DUYET, 'Sai đối tác');
    await expect(row(page, DA_DUYET)).toHaveCount(2);
    await pickOption(page, page.getByRole('search', { name: 'Lọc quyết định' }).locator('nz-select'), 'AI đã duyệt');
    await expect(row(page, DA_DUYET)).toHaveCount(1);
    await expect(row(page, DA_DUYET).getByRole('button', { name: 'Hủy duyệt' })).toHaveCount(0);
  });
});

test.describe('AI tự duyệt: khung giá', () => {
  test('kiểm tra dữ liệu rồi thêm, sửa khung giá', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    const form = bandForm(page);
    const save = form.getByRole('button', { name: 'Lưu khung giá' });
    await expect(save).toBeDisabled();
    await pickOption(page, form.locator('nz-select'), 'SP-001 · Vòng bi cầu');
    await expect(form.getByRole('alert')).toContainText('Giá phải là số không âm');
    await form.getByLabel('Giá tối thiểu').fill('20');
    await form.getByLabel('Giá tối đa').fill('10');
    await expect(form.getByRole('alert')).toContainText('Giá tối đa phải không nhỏ hơn giá tối thiểu.');
    await form.getByLabel('Đồng tiền').fill('US');
    await expect(form.getByRole('alert')).toContainText('Đồng tiền gồm 3 chữ cái in hoa');
    await expect(save).toBeDisabled();

    await form.getByLabel('Đồng tiền').fill('eur');
    await form.getByLabel('Giá tối đa').fill('30');
    await expect(form.getByRole('alert')).toHaveCount(0);
    await save.click();
    await expect(page.getByText('Đã lưu khung giá.')).toBeVisible();
    const card = bands(page).filter({ hasText: 'SP-001 · Vòng bi cầu' });
    await expect(card).toContainText('EUR');
    await expect(card).toContainText('20');
    await expect(card).toContainText('30');
    await expect(kpi(page, 'Khung giá sản phẩm')).toHaveText('2');

    // Cùng sản phẩm và đồng tiền thì ghi đè, không thêm dòng.
    await card.getByRole('button', { name: 'Sửa' }).click();
    await expect(form.getByLabel('Giá tối đa')).toHaveValue('30');
    await form.getByLabel('Giá tối đa').fill('45');
    await save.click();
    await expect(card).toContainText('45');
    await expect(bands(page)).toHaveCount(2);
  });

  test('xóa khung giá phải xác nhận', async ({ page, vaoVai }) => {
    await vaoVai(MANAGER, PATH);
    await bands(page).getByRole('button', { name: 'Xóa' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('AI sẽ không duyệt đơn có sản phẩm này');
    await dialog.getByRole('button', { name: 'Đóng' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(bands(page)).toHaveCount(1);

    await bands(page).getByRole('button', { name: 'Xóa' }).click();
    await dialog.getByRole('button', { name: 'Xóa' }).click();
    await expect(page.getByText('Đã xóa khung giá.')).toBeVisible();
    await expect(page.getByText('Chưa có khung giá nào.')).toBeVisible();
  });
});

test.describe('AI tự duyệt: lỗi từ API', () => {
  const BASE = '/api/trade/v1/ai-approval';
  const BRANCH = { branchId: 'aaaaaaaa-0000-4000-8000-000000000001', enabled: true, maxOrderAmount: '50000', dailyCap: 20, approvedToday: 1 };
  const DECISION = {
    id: 'd1', orderId: 'bbbbbbbb-0000-4000-8000-000000000001', orderNo: DA_DUYET, branchId: BRANCH.branchId, outcome: 'APPROVED',
    summary: 'AI đã duyệt', checks: [], decidedBy: 'svc-ai-approver', decidedAt: '2026-12-20T02:00:00Z',
  };

  test.beforeEach(async ({ page, giaLapApi }) => {
    await dungApiThat(page);
    giaLapApi('GET', /^\/api\/platform\/v1\/notifications/, () => ({ json: { items: [], nextCursor: null, unreadCount: 0 } }));
    giaLapApi('GET', '/api/master/v1/products', () => ({ json: { items: [], nextCursor: null } }));
    giaLapApi('GET', '/api/master/v1/branches', () => ({ json: { items: [], page: 0, size: 50, totalItems: 0 } }));
    giaLapApi('GET', `${BASE}/overview`, () => ({ json: { globalEnabled: true, branches: [BRANCH] } }));
    giaLapApi('GET', `${BASE}/decisions`, () => ({ json: { items: [DECISION], nextCursor: null } }));
    giaLapApi('GET', `${BASE}/price-bands`, () => ({ json: { items: [], nextCursor: null } }));
  });

  test('tải dữ liệu lỗi 500 thì báo không tải được', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('GET', `${BASE}/overview`, () => ({ status: 500, json: { title: 'Lỗi máy chủ', status: 500 } }));
    await vaoVai(MANAGER, PATH);
    await expect(page.getByRole('alert').filter({ hasText: 'Không tải được dữ liệu AI tự duyệt. Thử lại sau.' })).toBeVisible();
  });

  test('công tắc tổng tắt thì cảnh báo dù chi nhánh đang bật', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('GET', `${BASE}/overview`, () => ({ json: { globalEnabled: false, branches: [BRANCH] } }));
    await vaoVai(MANAGER, PATH);
    await expect(page.getByText('AI tự duyệt đang TẮT ở cấp ứng dụng')).toBeVisible();
  });

  test('lưu cấu hình bị từ chối thì hiện lý do của máy chủ', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('PUT', `${BASE}/branches/${BRANCH.branchId}/config`, () => ({
      status: 422,
      json: { title: 'Dữ liệu không hợp lệ', status: 422, errors: [{ field: 'dailyCap', message: 'Trần vượt mức cho phép' }] },
    }));
    await vaoVai(MANAGER, PATH);
    await branches(page).getByRole('button', { name: 'Lưu' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Trần vượt mức cho phép' })).toBeVisible();
  });

  test('hủy duyệt gặp 409 thì báo đơn đã đổi và giữ biểu mẫu', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('GET', `/api/trade/v1/orders/${DECISION.orderId}`, () => ({ json: { id: DECISION.orderId, version: 2 } }));
    giaLapApi('POST', `${BASE}/orders/${DECISION.orderId}/revoke`, () => ({ status: 409, json: { title: 'Xung đột', status: 409, code: 'VERSION_CONFLICT' } }));
    await vaoVai(MANAGER, PATH);
    await revoke(page, DA_DUYET, 'Sai giá');
    await expect(page.getByText('Không hủy duyệt được. Đơn có thể đã đổi hoặc đã được xử lý.')).toBeVisible();
    await expect(page.getByLabel('Lý do (bắt buộc)')).toHaveValue('Sai giá');
  });
});
