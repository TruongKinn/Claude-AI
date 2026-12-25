import type { Locator, Page } from '@playwright/test';
import { BRANCH_HN, PARTNER_A, can, expect, rolesWith, rolesWithout, test, type InternalRole } from '../ho-tro/kich-ban';

/** Danh mục: đối tác, chi nhánh, sản phẩm. Nút và biểu mẫu theo quyền, rồi tới các luồng thêm, sửa, lọc. */
const PRODUCT_1 = '30000000-0000-4000-8000-000000000001';
const FORBIDDEN = 'Bạn không có quyền xem màn hình này';

const dongCo = (page: Page, text: string): Locator => page.getByRole('row').filter({ hasText: text });
const bieuMau = (page: Page): Locator => page.getByRole('dialog');
const nutLuu = (page: Page): Locator => bieuMau(page).getByRole('button', { name: 'Lưu', exact: true });

async function chon(page: Page, select: Locator, option: string): Promise<void> {
  await select.click();
  await page.locator(`.ant-select-item-option[title="${option}"]`).click();
}

/**
 * Mở `path` với nguồn dữ liệu API (bỏ dữ liệu mẫu) để kiểm tra yêu cầu gửi đi và cách báo lỗi máy chủ.
 * Mọi API vẫn do giaLapApi trả lời, không tới máy chủ thật.
 */
async function moBangApi(
  page: Page,
  vaoVai: (role: InternalRole, path?: string) => Promise<void>,
  role: InternalRole,
  path: string,
  banGhi?: { version: number },
): Promise<void> {
  await vaoVai(role, path);
  await expect(page.locator('h1').first()).toBeVisible();
  await page.route(
    (url) => url.hostname === 'localhost' && !url.pathname.startsWith('/api/'),
    (route) => (route.request().resourceType() === 'document' ? route.continue() : route.fallback()),
  );
  // giaLapApi không đặt được header; biểu mẫu sửa cần ETag của GET chi tiết.
  await page.route(/\/api\/master\/v1\/(users|partners)\/[^/]+$/, async (route) => {
    const found = route.request().method() === 'GET' ? banGhi : undefined;
    return found ? route.fulfill({ json: found, headers: { ETag: `"${found.version}"` } }) : route.fallback();
  });
  await page.goto(path);
}

test.describe('Đối tác', () => {
  for (const role of rolesWith('partner:read')) {
    const manage = can(role, 'partner:manage');

    test(`${role}: danh sách che số thuế, nút Thêm ${manage ? 'hiện' : 'ẩn'}`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/partners');
      const row = dongCo(page, 'DT-A');
      for (const text of ['Shenzhen Lotus Trading', 'CN', 'Nhà cung cấp', 'Đang hoạt động', '****1234', '****5678']) {
        await expect(row.getByRole('cell', { name: text, exact: true })).toBeVisible();
      }
      await expect(page.getByRole('link', { name: 'Thêm đối tác' })).toHaveCount(manage ? 1 : 0);
    });

    test(`${role}: chi tiết ${manage ? 'sửa được' : 'chỉ xem'}`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/partners');
      await dongCo(page, 'DT-A').getByRole('link').click();
      const form = bieuMau(page);
      await expect(form.getByLabel('Tên đối tác')).toHaveValue('Shenzhen Lotus Trading');
      await expect(form.getByLabel('Mã số thuế')).toHaveValue('****1234');
      for (const label of ['Mã đối tác', 'Tên đối tác', 'Quốc gia', 'Địa chỉ', 'Mã số thuế', 'Tài khoản ngân hàng']) {
        await expect(form.getByLabel(label)).toBeEnabled({ enabled: manage });
      }
      for (const label of ['Loại đối tác', 'Đồng tiền mặc định']) {
        await expect(form.locator(`nz-select[aria-label="${label}"] input`)).toBeEnabled({ enabled: manage });
      }
      await expect(nutLuu(page)).toHaveCount(manage ? 1 : 0);
      await expect(form.getByRole('button', { name: 'Thêm người liên hệ' })).toHaveCount(manage ? 1 : 0);
    });
  }

  for (const role of rolesWithout('partner:read')) {
    test(`${role}: không mở được chi tiết đối tác bằng đường dẫn`, async ({ page, vaoVai }) => {
      await vaoVai(role, `/partners/${PARTNER_A}`);
      await expect(page.getByRole('heading', { name: FORBIDDEN })).toBeVisible();
    });
  }

  for (const role of rolesWith('partner:manage')) {
    test(`${role}: lọc theo từ khóa, loại, quốc gia rồi xóa lọc`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/partners');
      const filter = page.locator('xnk-filter-bar');
      const apply = filter.getByRole('button', { name: 'Lọc', exact: true });
      const reset = filter.getByRole('button', { name: 'Xóa lọc' });

      await filter.getByPlaceholder('Tìm theo mã hoặc tên').fill('kyoto');
      await apply.click();
      await expect(dongCo(page, 'DT-A')).toHaveCount(0);
      await expect(dongCo(page, 'DT-B')).toBeVisible();
      await reset.click();
      await expect(dongCo(page, 'DT-A')).toBeVisible();

      await chon(page, filter.locator('nz-select'), 'Nhà cung cấp');
      await apply.click();
      await expect(dongCo(page, 'DT-B')).toHaveCount(0);
      await expect(dongCo(page, 'DT-A')).toBeVisible();
      await reset.click();

      // Mã quốc gia gõ chữ thường vẫn tìm được.
      await filter.getByPlaceholder('Quốc gia (ISO)').fill('jp');
      await apply.click();
      await expect(dongCo(page, 'DT-A')).toHaveCount(0);
      await expect(dongCo(page, 'DT-B')).toBeVisible();

      await filter.getByPlaceholder('Tìm theo mã hoặc tên').fill('không có');
      await apply.click();
      await expect(page.getByText('Không có đối tác phù hợp.')).toBeVisible();
    });

    test(`${role}: thêm đối tác, báo lỗi ô bắt buộc rồi lưu`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/partners');
      await page.getByRole('link', { name: 'Thêm đối tác' }).click();
      const form = bieuMau(page);
      await nutLuu(page).click();
      await expect(form.getByText('Nhập mã đối tác.')).toBeVisible();
      await expect(form.getByText('Nhập tên đối tác.')).toBeVisible();
      await expect(form.getByText('Quốc gia gồm đúng 2 chữ cái, ví dụ VN.')).toBeVisible();

      await form.getByLabel('Mã đối tác').fill('DT-MOI');
      await form.getByLabel('Tên đối tác').fill('Busan Marine');
      await form.getByLabel('Quốc gia').fill('1');
      await nutLuu(page).click();
      await expect(form.getByText('Quốc gia gồm đúng 2 chữ cái, ví dụ VN.')).toBeVisible();
      await expect(form.getByText('Nhập mã đối tác.')).toHaveCount(0);

      await form.getByLabel('Quốc gia').fill('kr');
      await chon(page, form.locator('nz-select[aria-label="Loại đối tác"]'), 'Cả hai');
      await chon(page, form.locator('nz-select[aria-label="Đồng tiền mặc định"]'), 'USD');
      await form.getByRole('button', { name: 'Thêm người liên hệ' }).click();
      await form.getByLabel('Tên người liên hệ').fill('Kim');
      await form.getByLabel('Email người liên hệ').fill('kim@example.test');
      await nutLuu(page).click();

      await expect(page.getByText('Đã lưu đối tác.')).toBeVisible();
      await expect(page).toHaveURL(/\/partners$/);
      const row = dongCo(page, 'DT-MOI');
      for (const text of ['Busan Marine', 'KR', 'Cả hai']) {
        await expect(row.getByRole('cell', { name: text, exact: true })).toBeVisible();
      }

      await row.getByRole('link').click();
      await expect(form.getByLabel('Tên người liên hệ')).toHaveValue('Kim');
      await expect(form.getByLabel('Email người liên hệ')).toHaveValue('kim@example.test');
      await form.getByRole('button', { name: 'Xóa', exact: true }).click();
      await expect(form.getByLabel('Tên người liên hệ')).toHaveCount(0);
    });

    test(`${role}: sửa đối tác, để nguyên số thuế đã che thì không đổi`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/partners');
      await dongCo(page, 'DT-A').getByRole('link').click();
      const form = bieuMau(page);
      await form.getByLabel('Tên đối tác').fill('Shenzhen Lotus Group');
      await nutLuu(page).click();
      await expect(page.getByText('Đã lưu đối tác.')).toBeVisible();
      const row = dongCo(page, 'DT-A');
      await expect(row).toContainText('Shenzhen Lotus Group');
      await expect(row).toContainText('****1234');
      await expect(row).toContainText('****5678');
    });

    test(`${role}: hủy sửa đối tác thì không lưu`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/partners');
      await dongCo(page, 'DT-A').getByRole('link').click();
      await bieuMau(page).getByLabel('Tên đối tác').fill('Tên bỏ đi');
      await bieuMau(page).getByRole('link', { name: 'Hủy' }).click();
      await expect(page).toHaveURL(/\/partners$/);
      await expect(dongCo(page, 'DT-A')).toContainText('Shenzhen Lotus Trading');
    });
  }

  test('đối tác không tồn tại thì báo lỗi, không hiện biểu mẫu', async ({ page, vaoVai }) => {
    await vaoVai('QUAN_TRI', '/partners/khong-co');
    await expect(bieuMau(page).getByText('Không tải được đối tác. Thử lại sau.')).toBeVisible();
    await expect(nutLuu(page)).toHaveCount(0);
  });
});

test.describe('Chi nhánh', () => {
  for (const role of rolesWith('partner:read')) {
    const manage = can(role, 'branch:manage');

    test(`${role}: danh sách, nút Thêm và Sửa ${manage ? 'hiện' : 'ẩn'}`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/branches');
      const row = page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'HN', exact: true }) });
      await expect(row).toContainText('Hà Nội');
      await expect(row).toContainText('Asia/Ho_Chi_Minh');
      await expect(row).toContainText('Đang hoạt động');
      await expect(page.getByRole('link', { name: 'Thêm chi nhánh' })).toHaveCount(manage ? 1 : 0);
      await expect(row.getByRole('link', { name: 'Sửa chi nhánh' })).toHaveCount(manage ? 1 : 0);
    });
  }

  for (const role of rolesWithout('branch:manage')) {
    test(`${role}: không mở được màn hình sửa chi nhánh bằng đường dẫn`, async ({ page, vaoVai }) => {
      await vaoVai(role, `/branches/${BRANCH_HN}`);
      await expect(page.getByRole('heading', { name: FORBIDDEN })).toBeVisible();
    });
  }

  for (const role of rolesWith('branch:manage')) {
    test(`${role}: thêm chi nhánh, báo lỗi ô bắt buộc rồi lưu`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/branches');
      await page.getByRole('link', { name: 'Thêm chi nhánh' }).click();
      const form = bieuMau(page);
      await expect(form.getByLabel('Múi giờ')).toHaveValue('Asia/Ho_Chi_Minh');
      await form.getByLabel('Múi giờ').fill('');
      await nutLuu(page).click();
      for (const message of ['Nhập mã chi nhánh.', 'Nhập tên chi nhánh.', 'Nhập múi giờ, ví dụ Asia/Ho_Chi_Minh.']) {
        await expect(form.getByText(message)).toBeVisible();
      }
      await form.getByLabel('Mã chi nhánh').fill('dn');
      await form.getByLabel('Tên chi nhánh').fill('Đà Nẵng');
      await form.getByLabel('Múi giờ').fill('Asia/Ho_Chi_Minh');
      await nutLuu(page).click();
      await expect(page.getByText('Đã lưu chi nhánh.')).toBeVisible();
      // Mã được viết hoa khi lưu.
      await expect(dongCo(page, 'Đà Nẵng').getByRole('cell', { name: 'DN', exact: true })).toBeVisible();
    });

    test(`${role}: trùng mã chi nhánh thì báo lỗi và giữ biểu mẫu`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/branches');
      await page.getByRole('link', { name: 'Thêm chi nhánh' }).click();
      const form = bieuMau(page);
      await form.getByLabel('Mã chi nhánh').fill('HN');
      await form.getByLabel('Tên chi nhánh').fill('Hà Nội 2');
      await nutLuu(page).click();
      await expect(page.getByText('Không lưu được. Thử lại sau.')).toBeVisible();
      await expect(form.getByLabel('Tên chi nhánh')).toHaveValue('Hà Nội 2');
    });

    test(`${role}: sửa tên chi nhánh, mã bị khóa`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/branches');
      await dongCo(page, 'TP. Hồ Chí Minh').getByRole('link', { name: 'Sửa chi nhánh' }).click();
      const form = bieuMau(page);
      await expect(form.getByLabel('Mã chi nhánh')).toHaveValue('HCM');
      await expect(form.getByLabel('Mã chi nhánh')).toBeDisabled();
      await form.getByLabel('Tên chi nhánh').fill('Sài Gòn');
      await nutLuu(page).click();
      await expect(page.getByText('Đã lưu chi nhánh.')).toBeVisible();
      await expect(dongCo(page, 'Sài Gòn')).toBeVisible();
    });

    test(`${role}: bấm chuột chọn được trạng thái chi nhánh`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/branches');
      await dongCo(page, 'TP. Hồ Chí Minh').getByRole('link', { name: 'Sửa chi nhánh' }).click();
      const status = bieuMau(page).locator('nz-select[aria-label="Trạng thái"]');
      await chon(page, status, 'Ngừng hoạt động');
      await expect(status).toContainText('Ngừng hoạt động');
    });

    test(`${role}: mở thẳng đường dẫn sửa thì được dẫn về danh sách`, async ({ page, vaoVai }) => {
      await vaoVai(role, `/branches/${BRANCH_HN}`);
      await expect(bieuMau(page).getByText('Không có dữ liệu chi tiết cho chi nhánh này.')).toBeVisible();
      await bieuMau(page).getByRole('link', { name: 'Về danh sách chi nhánh' }).click();
      await expect(page).toHaveURL(/\/branches$/);
    });
  }
});

test.describe('Sản phẩm', () => {
  for (const role of rolesWith('product:read')) {
    const manage = can(role, 'product:manage');

    test(`${role}: danh sách và chi tiết ${manage ? 'sửa được' : 'chỉ xem'}`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/products');
      const row = dongCo(page, 'SP-001');
      for (const text of ['Vòng bi cầu', 'Cái', '8482.10', 'Đang dùng']) {
        await expect(row.getByRole('cell', { name: text, exact: true })).toBeVisible();
      }
      await expect(page.getByRole('link', { name: 'Thêm sản phẩm' })).toHaveCount(manage ? 1 : 0);

      await row.getByRole('link').click();
      const form = bieuMau(page);
      await expect(form.getByLabel('Mã SKU')).toHaveValue('SP-001');
      for (const label of ['Mã SKU', 'Tên sản phẩm', 'Đơn vị tính']) {
        await expect(form.getByLabel(label)).toBeEnabled({ enabled: manage });
      }
      for (const label of ['Mã HS', 'Trạng thái']) {
        await expect(form.locator(`nz-select[aria-label="${label}"] input`)).toBeEnabled({ enabled: manage });
      }
      await expect(nutLuu(page)).toHaveCount(manage ? 1 : 0);
    });
  }

  for (const role of rolesWith('product:manage')) {
    test(`${role}: lọc theo tên và mã HS`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/products');
      const filter = page.locator('xnk-filter-bar');
      await filter.getByPlaceholder('Tìm theo SKU hoặc tên').fill('plc');
      await filter.getByPlaceholder('Tìm theo SKU hoặc tên').press('Enter');
      await expect(dongCo(page, 'SP-001')).toHaveCount(0);
      await expect(dongCo(page, 'SP-002')).toBeVisible();
      await filter.getByPlaceholder('Mã HS').fill('8482');
      await filter.getByRole('button', { name: 'Lọc', exact: true }).click();
      await expect(page.getByText('Không có sản phẩm phù hợp.')).toBeVisible();
      await filter.getByRole('button', { name: 'Xóa lọc' }).click();
      await expect(dongCo(page, 'SP-001')).toBeVisible();
      await expect(dongCo(page, 'SP-002')).toBeVisible();
    });

    test(`${role}: thêm sản phẩm, tìm và chọn mã HS`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/products');
      await page.getByRole('link', { name: 'Thêm sản phẩm' }).click();
      const form = bieuMau(page);
      await nutLuu(page).click();
      for (const message of ['Nhập mã SKU.', 'Nhập tên sản phẩm.', 'Nhập đơn vị tính.', 'Chọn mã HS.']) {
        await expect(form.getByText(message)).toBeVisible();
      }
      await form.getByLabel('Mã SKU').fill('SP-MOI');
      await form.getByLabel('Tên sản phẩm').fill('Cản trước');
      await form.getByLabel('Đơn vị tính').fill('Bộ');
      const hs = form.locator('nz-select[aria-label="Mã HS"]');
      await hs.click();
      await hs.locator('input').fill('thân xe');
      await expect(page.locator('.ant-select-item-option')).toHaveCount(1);
      await page.locator('.ant-select-item-option[title="8708.29 · Bộ phận và phụ kiện thân xe"]').click();
      await nutLuu(page).click();
      await expect(page.getByText('Đã lưu sản phẩm.')).toBeVisible();
      await expect(dongCo(page, 'SP-MOI')).toContainText('8708.29');
    });

    test(`${role}: sửa tên sản phẩm`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/products');
      await dongCo(page, 'SP-001').getByRole('link').click();
      const form = bieuMau(page);
      await form.getByLabel('Tên sản phẩm').fill('Vòng bi đũa');
      await nutLuu(page).click();
      await expect(page.getByText('Đã lưu sản phẩm.')).toBeVisible();
      await expect(dongCo(page, 'SP-001')).toContainText('Vòng bi đũa');
    });

    test(`${role}: bấm chuột chọn được trạng thái sản phẩm`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/products');
      await dongCo(page, 'SP-001').getByRole('link').click();
      const status = bieuMau(page).locator('nz-select[aria-label="Trạng thái"]');
      await chon(page, status, 'Ngừng dùng');
      await expect(status).toContainText('Ngừng dùng');
    });
  }

  test('mở thẳng đường dẫn chi tiết thì được dẫn về danh sách', async ({ page, vaoVai }) => {
    await vaoVai('QUAN_TRI', `/products/${PRODUCT_1}`);
    await expect(bieuMau(page).getByText('Không có dữ liệu chi tiết cho sản phẩm này.')).toBeVisible();
    await bieuMau(page).getByRole('link', { name: 'Về danh sách sản phẩm' }).click();
    await expect(page).toHaveURL(/\/products$/);
  });
});

test.describe('Danh mục khi nối API', () => {
  const branch = { id: BRANCH_HN, code: 'HN', name: 'Hà Nội', timezone: 'Asia/Ho_Chi_Minh', status: 'ACTIVE', version: 3 };
  const partner = {
    id: PARTNER_A,
    code: 'DT-A',
    name: 'Shenzhen Lotus Trading',
    country: 'CN',
    type: 'SUPPLIER',
    taxNo: '****1234',
    bankAccount: '****5678',
    contacts: [{ name: 'Lin', email: 'lin@example.test', phone: '0900' }],
    status: 'ACTIVE',
    version: 3,
  };

  test.beforeEach(({ giaLapApi }) => {
    giaLapApi('GET', '/api/master/v1/branches', () => ({ json: { items: [branch], page: 0, size: 50, totalItems: 1 } }));
    giaLapApi('GET', '/api/master/v1/partners', () => ({ json: { items: [partner], nextCursor: null } }));
    giaLapApi('GET', `/api/master/v1/partners/${PARTNER_A}`, () => ({ json: partner }));
    giaLapApi('GET', '/api/master/v1/currencies', () => ({ json: [{ code: 'USD', scale: 2 }] }));
  });

  test('sửa chi nhánh gửi đúng nội dung, đổi trạng thái bằng bàn phím', async ({ page, vaoVai, giaLapApi }) => {
    const sent: unknown[] = [];
    giaLapApi('PATCH', `/api/master/v1/branches/${BRANCH_HN}`, ({ body }) => {
      sent.push(body);
      return { json: branch };
    });
    await moBangApi(page, vaoVai, 'QUAN_TRI', '/branches');
    await page.getByRole('link', { name: 'Sửa chi nhánh' }).click();
    await bieuMau(page).getByLabel('Tên chi nhánh').fill('Hà Nội 1');
    await bieuMau(page).locator('nz-select[aria-label="Trạng thái"] input').press('ArrowDown');
    await page.locator('.ant-select-item-option[title="Ngừng hoạt động"]').click();
    await nutLuu(page).click();
    await expect(page.getByText('Đã lưu chi nhánh.')).toBeVisible();
    expect(sent).toEqual([{ code: 'HN', name: 'Hà Nội 1', timezone: 'Asia/Ho_Chi_Minh', status: 'INACTIVE' }]);
  });

  test('sửa đối tác không gửi lại số thuế và tài khoản đang bị che', async ({ page, vaoVai, giaLapApi }) => {
    const sent: unknown[] = [];
    giaLapApi('PATCH', `/api/master/v1/partners/${PARTNER_A}`, ({ body }) => {
      sent.push(body);
      return { json: partner };
    });
    await moBangApi(page, vaoVai, 'QUAN_TRI', `/partners/${PARTNER_A}`, partner);
    await bieuMau(page).getByLabel('Mã số thuế').fill('0101234567');
    await nutLuu(page).click();
    await expect(page.getByText('Đã lưu đối tác.')).toBeVisible();
    // Chỉ gửi số thuế mới; tài khoản ngân hàng để nguyên bản che nên không gửi.
    expect(sent).toEqual([
      {
        code: 'DT-A',
        name: 'Shenzhen Lotus Trading',
        country: 'CN',
        type: 'SUPPLIER',
        taxNo: '0101234567',
        contacts: partner.contacts,
      },
    ]);
  });

  test('sửa chi nhánh gửi If-Match đúng dạng "<version>"', async ({ page, vaoVai, giaLapApi }) => {
    giaLapApi('PATCH', `/api/master/v1/branches/${BRANCH_HN}`, () => ({ json: branch }));
    await moBangApi(page, vaoVai, 'QUAN_TRI', '/branches');
    await page.getByRole('link', { name: 'Sửa chi nhánh' }).click();
    const sent = page.waitForRequest((r) => r.method() === 'PATCH');
    await nutLuu(page).click();
    // api-conventions mục 6: If-Match: "<version>" có dấu nháy.
    expect((await sent).headers()['if-match']).toBe('"3"');
  });

  for (const [status, message] of [
    [403, 'Bạn không có quyền lưu chi nhánh.'],
    [409, 'người khác sửa'],
    [422, 'Mã chi nhánh đã tồn tại'],
  ] as const) {
    test(`lưu chi nhánh bị từ chối ${status} thì nêu lý do`, async ({ page, vaoVai, giaLapApi }) => {
      giaLapApi('POST', '/api/master/v1/branches', () => ({
        status,
        json: { status, code: 'LOI', errors: status === 422 ? [{ field: 'code', message }] : [] },
      }));
      await moBangApi(page, vaoVai, 'QUAN_TRI', '/branches/new');
      await bieuMau(page).getByLabel('Mã chi nhánh').fill('HN');
      await bieuMau(page).getByLabel('Tên chi nhánh').fill('Hà Nội');
      await nutLuu(page).click();
      await expect(page.getByText(message)).toBeVisible();
      await expect(nutLuu(page)).toBeEnabled();
    });
  }

  for (const role of rolesWith('partner:read').filter((r) => !can(r, 'partner:manage'))) {
    test(`${role}: người liên hệ của đối tác cũng chỉ xem`, async ({ page, vaoVai }) => {
      await moBangApi(page, vaoVai, role, `/partners/${PARTNER_A}`);
      const form = bieuMau(page);
      await expect(form.getByLabel('Tên người liên hệ')).toHaveValue('Lin');
      await expect(form.getByRole('button', { name: 'Xóa', exact: true })).toHaveCount(0);
      for (const label of ['Tên người liên hệ', 'Email người liên hệ', 'Điện thoại người liên hệ']) {
        await expect.soft(form.getByLabel(label), label).toBeDisabled({ timeout: 2_000 });
      }
    });
  }

  test('danh sách đối tác chuyển trang bằng cursor và báo lỗi tải', async ({ page, vaoVai, giaLapApi }) => {
    giaLapApi('GET', '/api/master/v1/partners', ({ url }) => {
      if (url.searchParams.get('q')) return { status: 503, json: { status: 503 } };
      return url.searchParams.get('cursor') === 'c2'
        ? { json: { items: [{ ...partner, id: 'p2', code: 'DT-Z' }], nextCursor: null } }
        : { json: { items: [partner], nextCursor: 'c2' } };
    });
    await moBangApi(page, vaoVai, 'QUAN_TRI', '/partners');
    const next = page.getByRole('button', { name: 'Sau', exact: true });
    const previous = page.getByRole('button', { name: 'Trước', exact: true });
    await expect(dongCo(page, 'DT-A')).toBeVisible();
    await expect(previous).toBeDisabled();
    await next.click();
    await expect(dongCo(page, 'DT-Z')).toBeVisible();
    await expect(next).toBeDisabled();
    await previous.click();
    await expect(dongCo(page, 'DT-A')).toBeVisible();

    await page.getByPlaceholder('Tìm theo mã hoặc tên').fill('x');
    await page.getByRole('button', { name: 'Lọc', exact: true }).click();
    await expect(page.getByText('Không tải được danh sách đối tác. Thử lại sau.')).toBeVisible();
  });
});
