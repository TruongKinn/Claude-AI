import type { Locator, Page } from '@playwright/test';
import { can, expect, permissionsOf, rolesWith, rolesWithout, test, type CurrentUser, type Role } from '../ho-tro/kich-ban';

/** Hợp đồng trong dữ liệu mẫu (fixture-trade.api.ts). Ngưỡng cần Giám đốc XNK: từ 100.000 USD. */
const CONTRACTS = {
  approved: { id: '40000000-0000-4000-8000-000000000001', no: 'HD-2026-0001' },
  overThreshold: { id: '40000000-0000-4000-8000-000000000002', no: 'HD-2026-0002' },
  draft: { id: '40000000-0000-4000-8000-000000000003', no: 'HD-2026-0003' },
  underThreshold: { id: '40000000-0000-4000-8000-000000000004', no: 'HD-2026-0004' },
} as const;
/** Người đã nộp các hợp đồng mẫu đang chờ duyệt. */
const SEED_SUBMITTER = '20000000-0000-4000-8000-000000000001';

const NEEDS_DIRECTOR = 'Hợp đồng này cần Giám đốc XNK duyệt vì giá trị đã vượt ngưỡng.';
const NOT_DIRECTOR = /Tài khoản của bạn không có vai trò này nên không duyệt được/;
const OWN_SUBMISSION = 'Bạn là người nộp hợp đồng này, nên không được tự duyệt.';

/** Người kiêm hai vai trò: lập được và duyệt được, để kiểm quy tắc không tự duyệt. */
const DIRECTOR_AND_SALES: Partial<CurrentUser> = {
  roles: ['GIAM_DOC_XNK', 'NV_KINH_DOANH'],
  permissions: [...new Set([...permissionsOf('GIAM_DOC_XNK'), ...permissionsOf('NV_KINH_DOANH')])],
};

/** Hộp nổi chứa chi tiết hoặc biểu mẫu (modalRoute). nz-modal không gắn tên cho role dialog nên tìm theo tiêu đề. */
const modalOf = (page: Page, title: string) =>
  page.locator('.ant-modal').filter({ has: page.locator('.ant-modal-title').getByText(title, { exact: true }) });
const detailPath = (key: keyof typeof CONTRACTS) => `/contracts/${CONTRACTS[key].id}`;
const detailOf = (page: Page) => modalOf(page, 'Chi tiết hợp đồng');
const actionsOf = (page: Page) => detailOf(page).locator('.xnk-topbar__actions').locator('a, button');
const statusOf = (page: Page) => detailOf(page).locator('.xnk-topbar__status');
const confirmBox = (page: Page) => page.locator('.ant-modal-confirm');
const rowOf = (page: Page, no: string) => page.getByRole('row').filter({ hasText: no });
const contractRows = (page: Page) => page.locator('tbody tr').filter({ hasText: /HD-\d{4}-/ });

async function choose(page: Page, select: Locator, option: string): Promise<void> {
  await select.click();
  await page.locator(`.ant-select-item-option[title="${option}"]`).click();
  // Chờ danh sách đóng hẳn, để lần chọn kế tiếp không thấy hai danh sách cùng lúc.
  await expect(page.locator('.ant-select-item-option')).toHaveCount(0);
}

const chooseField = (page: Page, label: string, option: string) =>
  choose(page, page.locator(`nz-select[aria-label="${label}"]`), option);

async function pickDate(page: Page, label: string, value: string): Promise<void> {
  const input = page.locator(`nz-date-picker[aria-label="${label}"] input`);
  await input.click();
  await input.fill(value);
  await input.press('Enter');
  await expect(input).toHaveValue(value);
}

/** Điền các trường bắt buộc của biểu mẫu tạo hợp đồng. */
async function fillContract(page: Page, currency: string, value: string): Promise<void> {
  await chooseField(page, 'Đối tác', 'Shenzhen Lotus Trading (DT-A)');
  await chooseField(page, 'Chi nhánh', 'Hà Nội');
  await chooseField(page, 'Đồng tiền', currency);
  await page.getByLabel('Giá trị hợp đồng').fill(value);
  await pickDate(page, 'Ngày ký', '01/12/2026');
}

/** Các nút phải có trên chi tiết hợp đồng, theo quyền và trạng thái (permissions.md mục 3, data-model.md mục 2). */
function expectedActions(role: Role, key: keyof typeof CONTRACTS): string[] {
  const pending = key === 'overThreshold' || key === 'underThreshold';
  const approve = pending && can(role, 'contract:approve') && (key !== 'overThreshold' || role === 'GIAM_DOC_XNK');
  const buttons: [string, boolean][] = [
    ['Sửa', !pending && can(role, 'contract:update')],
    ['Nộp duyệt', key === 'draft' && can(role, 'contract:submit')],
    ['Duyệt', approve],
    ['Từ chối', pending && can(role, 'contract:approve')],
    ['Hủy hợp đồng', can(role, 'contract:update')],
    ['Tạo đơn hàng', key === 'approved' && can(role, 'order:create')],
  ];
  return buttons.filter(([, shown]) => shown).map(([label]) => label);
}

for (const role of rolesWith('contract:read')) {
  test.describe(`Hợp đồng theo quyền: ${role}`, () => {
    test('danh sách chỉ hiện nút tạo, sửa khi có quyền', async ({ page, vaoVai }) => {
      await vaoVai(role, '/contracts');
      await expect(contractRows(page)).toHaveCount(4);
      await expect(page.getByRole('link', { name: 'Tạo hợp đồng' })).toHaveCount(can(role, 'contract:create') ? 1 : 0);
      for (const [key, { no }] of Object.entries(CONTRACTS)) {
        const row = rowOf(page, no);
        const editable = key === 'draft' || key === 'approved';
        await expect(row.getByRole('link', { name: 'Xem hợp đồng' })).toBeVisible();
        await expect(row.getByRole('link', { name: 'Sửa hợp đồng' })).toHaveCount(
          editable && can(role, 'contract:update') ? 1 : 0,
        );
      }
    });

    for (const key of Object.keys(CONTRACTS) as (keyof typeof CONTRACTS)[]) {
      const expected = expectedActions(role, key);
      test(`chi tiết ${CONTRACTS[key].no} có nút: ${expected.join(', ') || 'không có'}`, async ({ page, vaoVai }) => {
        await vaoVai(role, detailPath(key));
        await expect(detailOf(page).getByRole('heading', { name: 'Điều khoản' })).toBeVisible();
        await expect(actionsOf(page)).toHaveText(expected);
      });
    }
  });
}

for (const role of rolesWithout('contract:read')) {
  test(`${role} không mở được chi tiết hợp đồng bằng đường dẫn`, async ({ page, vaoVai }) => {
    await vaoVai(role, detailPath('approved'));
    await expect(page).toHaveURL(/\/forbidden$/);
    await expect(page.getByText(CONTRACTS.approved.no)).toHaveCount(0);
  });
}

test.describe('Danh sách và chi tiết hợp đồng', () => {
  test('lọc theo trạng thái, hướng, đồng tiền và xóa lọc', async ({ page, vaoVai }) => {
    await vaoVai('KE_TOAN', '/contracts');
    const filterBar = page.locator('xnk-filter-bar');
    const apply = page.getByRole('button', { name: 'Lọc', exact: true });
    const clear = page.getByRole('button', { name: 'Xóa lọc' });
    await expect(contractRows(page)).toHaveCount(4);

    await choose(page, filterBar.locator('nz-select').filter({ hasText: 'Trạng thái' }), 'Chờ duyệt');
    await apply.click();
    await expect(contractRows(page)).toHaveCount(2);
    await expect(rowOf(page, CONTRACTS.overThreshold.no)).toContainText('150,000 USD');
    await expect(rowOf(page, CONTRACTS.underThreshold.no)).toContainText('40,000 EUR');

    await clear.click();
    await expect(contractRows(page)).toHaveCount(4);
    await choose(page, filterBar.locator('nz-select').filter({ hasText: 'Hướng' }), 'Xuất');
    await apply.click();
    await expect(contractRows(page)).toHaveCount(1);
    await expect(rowOf(page, CONTRACTS.draft.no)).toContainText('Kyoto Precision Parts');

    await clear.click();
    await choose(page, filterBar.locator('nz-select').filter({ hasText: 'Đối tác' }), 'Kyoto Precision Parts');
    await filterBar.getByPlaceholder('Đồng tiền (ISO)').fill('USD');
    await apply.click();
    await expect(page.getByText('Không có hợp đồng phù hợp.')).toBeVisible();
  });

  test('bộ lọc trạng thái nhận từ đường dẫn', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', '/contracts?status=PENDING_APPROVAL');
    await expect(contractRows(page)).toHaveCount(2);
    await expect(page.locator('xnk-filter-bar')).toContainText('Chờ duyệt');
  });

  test('mở chi tiết từ danh sách, xem điều khoản và đơn hàng thuộc hợp đồng', async ({ page, vaoVai }) => {
    await vaoVai('NV_CHUNG_TU', '/contracts');
    await rowOf(page, CONTRACTS.approved.no).getByRole('link', { name: 'Xem hợp đồng' }).click();
    const detail = detailOf(page);
    for (const text of ['Shenzhen Lotus Trading (DT-A)', 'Hà Nội', 'FOB Shenzhen', '02/11/2026 – 30/06/2027', '80,000 USD']) {
      await expect(detail.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(statusOf(page)).toHaveText('Đã duyệt');
    await detail.getByRole('row').filter({ hasText: 'DH-2026-0002' }).getByRole('link', { name: 'Mở' }).click();
    await expect(modalOf(page, 'Chi tiết đơn hàng')).toContainText('DH-2026-0002');
  });

  test('mã hợp đồng không tồn tại thì báo lỗi, không có nút thao tác', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/contracts/khong-co');
    await expect(detailOf(page).getByRole('alert')).toHaveText('Không tải được hợp đồng. Thử lại sau.');
    await expect(actionsOf(page)).toHaveCount(0);
  });
});

test.describe('Lập và sửa hợp đồng', () => {
  test('bỏ trống trường bắt buộc thì báo lỗi và không lưu', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/contracts/new');
    const form = modalOf(page, 'Tạo hợp đồng');
    await form.getByRole('button', { name: 'Lưu nháp' }).click();
    for (const error of ['Chọn đối tác.', 'Chọn chi nhánh.', 'Chọn đồng tiền.', 'Chọn ngày ký.', /Nhập số lớn hơn 0/]) {
      await expect(form.getByText(error)).toBeVisible();
    }
    await expect(page).toHaveURL(/\/contracts\/new$/);
  });

  test('giá trị bằng 0 và ngày hết hiệu lực trước ngày bắt đầu bị từ chối', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/contracts/new');
    await fillContract(page, 'USD', '0');
    await pickDate(page, 'Hiệu lực từ', '10/12/2026');
    await pickDate(page, 'Hiệu lực đến', '09/12/2026');
    await page.getByRole('button', { name: 'Lưu nháp' }).click();
    await expect(page.getByText(/Nhập số lớn hơn 0/)).toBeVisible();
    await expect(page.getByText('Ngày hết hiệu lực phải sau ngày bắt đầu.')).toBeVisible();
    await expect(page).toHaveURL(/\/contracts\/new$/);
  });

  test('chỉ chọn được chi nhánh trong phạm vi của mình', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/contracts/new');
    await page.locator('nz-select[aria-label="Chi nhánh"]').click();
    await expect(page.locator('.ant-select-item-option')).toHaveText(['Hà Nội']);
  });

  test('cảnh báo cần Giám đốc XNK hiện đúng từ ngưỡng 100.000 USD', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/contracts/new');
    const warning = page.getByText('Hợp đồng này cần Giám đốc XNK duyệt.');
    const value = page.getByLabel('Giá trị hợp đồng');
    await chooseField(page, 'Đồng tiền', 'USD');
    await value.fill('100000');
    await expect(value).toHaveValue('100,000');
    await expect(warning).toBeVisible();
    await expect(page.getByText('100,000 USD')).toBeVisible();
    await value.fill('99999.99');
    await expect(warning).toHaveCount(0);
    // Ngưỡng theo từng đồng tiền: EUR không cấu hình ngưỡng.
    await value.fill('500000');
    await expect(warning).toBeVisible();
    await chooseField(page, 'Đồng tiền', 'EUR');
    await expect(warning).toHaveCount(0);
  });

  for (const { value, shown, director } of [
    { value: '99999.99', shown: '99,999.99 USD', director: false },
    { value: '100000', shown: '100,000 USD', director: true },
  ]) {
    test(`tạo hợp đồng ${shown} rồi nộp: ${director ? 'cần' : 'không cần'} Giám đốc XNK`, async ({ page, vaoVai }) => {
      await vaoVai('NV_KINH_DOANH', '/contracts');
      await page.getByRole('link', { name: 'Tạo hợp đồng' }).click();
      await fillContract(page, 'USD', value);
      await page.getByRole('button', { name: 'Lưu nháp' }).click();

      await expect(page.getByText('Đã lưu hợp đồng.')).toBeVisible();
      await expect(statusOf(page)).toHaveText('Nháp');
      await expect(detailOf(page).getByText(shown, { exact: true })).toBeVisible();

      await actionsOf(page).filter({ hasText: 'Nộp duyệt' }).click();
      await expect(page.getByText('Đã nộp hợp đồng.')).toBeVisible();
      await expect(statusOf(page)).toHaveText('Chờ duyệt');
      await expect(detailOf(page).getByText(NEEDS_DIRECTOR)).toHaveCount(director ? 1 : 0);
      await expect(detailOf(page).getByText(OWN_SUBMISSION)).toBeVisible();
      await expect(actionsOf(page)).toHaveText(['Hủy hợp đồng']);

      await detailOf(page).getByRole('button', { name: 'Close' }).click();
      await expect(contractRows(page)).toHaveCount(5);
      await expect(contractRows(page).first()).toContainText(shown);
    });
  }

  test('sửa hợp đồng nháp giữ nguyên trạng thái nháp', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/contracts');
    await rowOf(page, CONTRACTS.draft.no).getByRole('link', { name: 'Sửa hợp đồng' }).click();
    const place = page.getByLabel('Địa điểm Incoterms');
    await expect(page.getByLabel('Giá trị hợp đồng')).toHaveValue(/^12,000,000/);
    await place.fill('Osaka');
    await page.getByRole('button', { name: 'Lưu nháp' }).click();
    await expect(detailOf(page).getByText('DAP Osaka')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Nháp');
  });

  test('ô giá trị khi sửa hiện số tròn không thừa dấu chấm và sửa tiếp được', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', `${detailPath('draft')}/edit`);
    const value = page.getByLabel('Giá trị hợp đồng');
    await expect(value).toHaveValue(/^12,000,000/);
    await expect.soft(value).toHaveValue('12,000,000');
    // Sửa chữ số đầu như người dùng: 12 triệu thành 32 triệu.
    await value.press('Home');
    await value.press('Delete');
    await value.press('3');
    await page.getByRole('button', { name: 'Lưu nháp' }).click();
    await expect(detailOf(page).getByText('32,000,000 JPY', { exact: true })).toBeVisible();
  });

  test('sửa giá trị hợp đồng đã duyệt đưa hợp đồng về chờ duyệt', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', detailPath('approved'));
    await actionsOf(page).filter({ hasText: 'Sửa' }).click();
    await page.getByLabel('Giá trị hợp đồng').fill('90000');
    await page.getByRole('button', { name: 'Lưu nháp' }).click();
    await expect(statusOf(page)).toHaveText('Chờ duyệt');
    await expect(detailOf(page).getByText('90,000 USD', { exact: true })).toBeVisible();
    // Chờ duyệt lại thì không lập thêm đơn được.
    await expect(actionsOf(page)).toHaveText(['Hủy hợp đồng']);
  });

  test('hợp đồng đang chờ duyệt mở biểu mẫu sửa chỉ để xem', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', `${detailPath('overThreshold')}/edit`);
    await expect(page.getByText('Hợp đồng ở trạng thái này không sửa được.')).toBeVisible();
    await expect(page.getByLabel('Giá trị hợp đồng')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Lưu nháp' })).toHaveCount(0);
  });
});

test.describe('Duyệt, từ chối, hủy hợp đồng', () => {
  test('Giám đốc XNK duyệt hợp đồng vượt ngưỡng sau khi xác nhận', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('overThreshold'));
    await expect(detailOf(page).getByText(NEEDS_DIRECTOR)).toBeVisible();
    const approve = actionsOf(page).filter({ hasText: /^\s*Duyệt\s*$/ });

    await approve.click();
    await expect(confirmBox(page)).toContainText('Duyệt hợp đồng này?');
    await confirmBox(page).getByRole('button', { name: 'Hủy' }).click();
    await expect(confirmBox(page)).toHaveCount(0);
    await expect(statusOf(page)).toHaveText('Chờ duyệt');

    await approve.click();
    await confirmBox(page).getByRole('button', { name: 'Duyệt' }).click();
    await expect(page.getByText('Đã duyệt hợp đồng.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Đã duyệt');
    await expect(actionsOf(page)).toHaveCount(0);
  });

  // Ma trận hiện chỉ cho Giám đốc quyền duyệt; giả một người được cấp thêm quyền để kiểm riêng quy tắc ngưỡng.
  const approverNotDirector: Partial<CurrentUser> = {
    permissions: [...permissionsOf('KE_TOAN'), 'contract:approve'],
  };

  test('có quyền duyệt nhưng không phải Giám đốc: không duyệt được hợp đồng vượt ngưỡng', async ({ page, vaoVai }) => {
    await vaoVai('KE_TOAN', detailPath('overThreshold'), approverNotDirector);
    await expect(detailOf(page).getByText(NOT_DIRECTOR)).toBeVisible();
    await expect(actionsOf(page)).toHaveText(['Từ chối']);
  });

  test('có quyền duyệt nhưng không phải Giám đốc: duyệt được hợp đồng dưới ngưỡng', async ({ page, vaoVai }) => {
    await vaoVai('KE_TOAN', detailPath('underThreshold'), approverNotDirector);
    await expect(actionsOf(page)).toHaveText(['Duyệt', 'Từ chối']);
    await actionsOf(page).first().click();
    await confirmBox(page).getByRole('button', { name: 'Duyệt' }).click();
    await expect(statusOf(page)).toHaveText('Đã duyệt');
  });

  test('người nộp không tự duyệt được, kể cả khi là Giám đốc XNK', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('overThreshold'), { id: SEED_SUBMITTER });
    await expect(detailOf(page).getByText(OWN_SUBMISSION)).toBeVisible();
    await expect(actionsOf(page)).toHaveCount(0);
  });

  test('kiêm Giám đốc và kinh doanh: vừa nộp xong thì không có nút duyệt', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('draft'), DIRECTOR_AND_SALES);
    await expect(actionsOf(page)).toHaveText(['Sửa', 'Nộp duyệt', 'Hủy hợp đồng']);
    await actionsOf(page).filter({ hasText: 'Nộp duyệt' }).click();
    await expect(detailOf(page).getByText(OWN_SUBMISSION)).toBeVisible();
    await expect(actionsOf(page)).toHaveText(['Hủy hợp đồng']);
  });

  test('từ chối phải có lý do; hợp đồng về nháp và hiện lý do', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('overThreshold'));
    await actionsOf(page).filter({ hasText: 'Từ chối' }).click();
    await page.getByRole('button', { name: 'Xác nhận từ chối' }).click();
    await expect(page.getByText('Nhập lý do từ chối.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Chờ duyệt');

    await page.getByRole('textbox', { name: 'Lý do từ chối' }).fill('Thiếu phụ lục giá');
    await page.getByRole('button', { name: 'Xác nhận từ chối' }).click();
    await expect(page.getByText('Đã từ chối hợp đồng.')).toBeVisible();
    await expect(statusOf(page)).toHaveText('Nháp');
    await expect(detailOf(page).getByText('Lý do từ chối gần nhất: Thiếu phụ lục giá')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xác nhận từ chối' })).toHaveCount(0);
  });

  test('lý do từ chối chỉ có khoảng trắng thì báo lỗi', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', detailPath('overThreshold'));
    await actionsOf(page).filter({ hasText: 'Từ chối' }).click();
    await page.getByRole('textbox', { name: 'Lý do từ chối' }).fill('   ');
    await page.getByRole('button', { name: 'Xác nhận từ chối' }).click();
    await expect(statusOf(page)).toHaveText('Chờ duyệt');
    await expect(page.getByText('Nhập lý do từ chối.')).toBeVisible();
  });

  for (const key of ['draft', 'underThreshold', 'approved'] as const) {
    test(`hủy hợp đồng ${CONTRACTS[key].no} sau khi xác nhận`, async ({ page, vaoVai }) => {
      await vaoVai('NV_KINH_DOANH', detailPath(key));
      const cancel = actionsOf(page).filter({ hasText: 'Hủy hợp đồng' });
      await cancel.click();
      await confirmBox(page).getByRole('button', { name: 'Đóng' }).click();
      await expect(confirmBox(page)).toHaveCount(0);
      await expect(statusOf(page)).not.toHaveText('Đã hủy');

      await cancel.click();
      await confirmBox(page).getByRole('button', { name: 'Hủy hợp đồng' }).click();
      await expect(page.getByText('Đã hủy hợp đồng.')).toBeVisible();
      await expect(statusOf(page)).toHaveText('Đã hủy');
      await expect(actionsOf(page)).toHaveCount(0);
    });
  }
});
