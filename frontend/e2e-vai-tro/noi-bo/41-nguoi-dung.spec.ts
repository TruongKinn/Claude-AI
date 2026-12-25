import type { Locator, Page } from '@playwright/test';
import {
  BRANCH_HCM,
  BRANCH_HN,
  PARTNER_A,
  can,
  expect,
  rolesWith,
  rolesWithout,
  test,
  type InternalRole,
} from '../ho-tro/kich-ban';

/** Người dùng: danh sách, thêm, sửa, gán vai trò và phạm vi (FR-002, FR-003, FR-005). */
const USER_KD = '20000000-0000-4000-8000-000000000001';
const FORBIDDEN = 'Bạn không có quyền xem màn hình này';

const dongCo = (page: Page, text: string): Locator => page.getByRole('row').filter({ hasText: text });
const bieuMau = (page: Page): Locator => page.getByRole('dialog');
const nutLuu = (page: Page): Locator => bieuMau(page).getByRole('button', { name: 'Lưu', exact: true });
const oChon = (page: Page, label: string): Locator => bieuMau(page).locator(`nz-select[aria-label="${label}"]`);

async function chon(page: Page, select: Locator, option: string): Promise<void> {
  await select.click();
  await page.locator(`.ant-select-item-option[title="${option}"]`).click();
}

/** Ô chọn nhiều giữ danh sách mở sau khi chọn; bấm lại vào tiêu đề để đóng. */
async function chonNhieu(page: Page, label: string, options: string[]): Promise<void> {
  await oChon(page, label).click();
  for (const option of options) {
    await page.locator(`.ant-select-item-option[title="${option}"]`).click();
  }
  await bieuMau(page).locator('.ant-modal-title').click();
  await expect(page.locator('.ant-select-item-option')).toHaveCount(0);
}

/**
 * Mở `path` với nguồn dữ liệu API (bỏ dữ liệu mẫu) để kiểm tra yêu cầu gửi đi: dữ liệu mẫu không lưu phạm vi.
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

for (const role of rolesWith('user:read')) {
  const manage = can(role, 'user:manage');

  test(`${role}: danh sách người dùng, nút Thêm ${manage ? 'hiện' : 'ẩn'}`, async ({ page, vaoVai }) => {
    await vaoVai(role, '/users');
    const row = dongCo(page, 'kd.hn@example.test');
    for (const text of ['Nhân viên kinh doanh HN', 'Nội bộ', 'NV_KINH_DOANH', 'Đang hoạt động']) {
      await expect(row.getByRole('cell', { name: text, exact: true })).toBeVisible();
    }
    await expect(dongCo(page, 'a.partner@example.test')).toContainText('DOI_TAC');
    await expect(page.getByRole('link', { name: 'Thêm người dùng' })).toHaveCount(manage ? 1 : 0);
  });

  test(`${role}: chi tiết người dùng ${manage ? 'sửa được' : 'chỉ xem'}`, async ({ page, vaoVai }) => {
    await vaoVai(role, '/users');
    await dongCo(page, 'kd.hn@example.test').getByRole('link').click();
    const form = bieuMau(page);
    await expect(form.getByLabel('Họ tên')).toHaveValue('Nhân viên kinh doanh HN');
    await expect(oChon(page, 'Vai trò')).toContainText('Nhân viên kinh doanh (NV_KINH_DOANH)');
    // Email và khu vực không đổi được sau khi tạo, kể cả với người có quyền.
    await expect(form.getByLabel('Email')).toBeDisabled();
    await expect(oChon(page, 'Khu vực').locator('input')).toBeDisabled();
    await expect(form.getByLabel('Họ tên')).toBeEnabled({ enabled: manage });
    for (const label of ['Ngôn ngữ', 'Trạng thái', 'Vai trò']) {
      await expect(oChon(page, label).locator('input')).toBeEnabled({ enabled: manage });
    }
    await expect(form.getByRole('region', { name: 'Phạm vi và hạn mức' })).toHaveCount(manage ? 1 : 0);
    await expect(nutLuu(page)).toHaveCount(manage ? 1 : 0);
  });

  test(`${role}: lọc người dùng theo từ khóa, khu vực, trạng thái`, async ({ page, vaoVai }) => {
    await vaoVai(role, '/users');
    const filter = page.locator('xnk-filter-bar');
    const apply = filter.getByRole('button', { name: 'Lọc', exact: true });
    await filter.getByPlaceholder('Tìm theo tên hoặc email').fill('giám đốc');
    await apply.click();
    await expect(dongCo(page, 'kd.hn@example.test')).toHaveCount(0);
    await expect(dongCo(page, 'gd@example.test')).toBeVisible();
    await filter.getByRole('button', { name: 'Xóa lọc' }).click();
    await expect(dongCo(page, 'kd.hn@example.test')).toBeVisible();

    await chon(page, filter.locator('nz-select').nth(0), 'Đối tác');
    await apply.click();
    await expect(dongCo(page, 'gd@example.test')).toHaveCount(0);
    await expect(dongCo(page, 'a.partner@example.test')).toBeVisible();

    await chon(page, filter.locator('nz-select').nth(1), 'Đã khóa');
    await apply.click();
    await expect(page.getByText('Không có người dùng phù hợp.')).toBeVisible();
  });
}

for (const role of rolesWithout('user:read')) {
  test(`${role}: không mở được chi tiết người dùng bằng đường dẫn`, async ({ page, vaoVai }) => {
    await vaoVai(role, `/users/${USER_KD}`);
    await expect(page.getByRole('heading', { name: FORBIDDEN })).toBeVisible();
  });
}

for (const role of rolesWith('user:manage')) {
  test.describe(`Quản lý người dùng: ${role}`, () => {
    test('thêm người dùng nội bộ có vai trò và phạm vi', async ({ page, vaoVai }) => {
      await vaoVai(role, '/users');
      await page.getByRole('link', { name: 'Thêm người dùng' }).click();
      const form = bieuMau(page);
      await nutLuu(page).click();
      await expect(form.getByText('Email chưa đúng định dạng.')).toBeVisible();
      await expect(form.getByText('Nhập họ tên.')).toBeVisible();

      await form.getByLabel('Email').fill('khong-phai-email');
      await form.getByLabel('Họ tên').fill('Kế toán mới');
      await nutLuu(page).click();
      await expect(form.getByText('Email chưa đúng định dạng.')).toBeVisible();
      await expect(form.getByText('Nhập họ tên.')).toHaveCount(0);

      await form.getByLabel('Email').fill('kt.moi@example.test');
      await chonNhieu(page, 'Vai trò', ['Kế toán (KE_TOAN)', 'Logistics (LOGISTICS)']);
      await chonNhieu(page, 'Chi nhánh trong phạm vi', ['Hà Nội']);
      await nutLuu(page).click();

      await expect(page.getByText('Đã lưu người dùng.')).toBeVisible();
      await expect(page).toHaveURL(/\/users$/);
      const row = dongCo(page, 'kt.moi@example.test');
      await expect(row).toContainText('Kế toán mới');
      await expect(row).toContainText('KE_TOAN, LOGISTICS');
    });

    test('tài khoản đối tác bắt buộc chọn đối tác và chỉ có vai trò đối tác', async ({ page, vaoVai }) => {
      await vaoVai(role, '/users/new');
      const form = bieuMau(page);
      await chonNhieu(page, 'Vai trò', ['Kế toán (KE_TOAN)']);
      await chon(page, oChon(page, 'Khu vực'), 'Đối tác');
      // Đổi khu vực thì vai trò nội bộ đã chọn bị bỏ.
      await expect(oChon(page, 'Vai trò')).not.toContainText('KE_TOAN');
      await form.getByLabel('Email').fill('b.partner@example.test');
      await form.getByLabel('Họ tên').fill('Đối tác B');
      await nutLuu(page).click();
      await expect(form.getByText('Tài khoản đối tác bắt buộc có đối tác.')).toBeVisible();

      await chon(page, oChon(page, 'Đối tác'), 'DT-B · Kyoto Precision Parts');
      await oChon(page, 'Vai trò').click();
      await expect(page.locator('.ant-select-item-option')).toHaveCount(1);
      await page.locator('.ant-select-item-option[title="Đối tác (DOI_TAC)"]').click();
      await form.locator('.ant-modal-title').click();
      await nutLuu(page).click();
      await expect(page.getByText('Đã lưu người dùng.')).toBeVisible();
      await expect(dongCo(page, 'b.partner@example.test')).toContainText('DOI_TAC');
    });

    test('sửa họ tên, đổi vai trò và khóa tài khoản', async ({ page, vaoVai }) => {
      await vaoVai(role, '/users');
      await dongCo(page, 'kd.hn@example.test').getByRole('link').click();
      await bieuMau(page).getByLabel('Họ tên').fill('Nhân viên đã chuyển');
      // Bấm lại vai trò đang chọn để bỏ, rồi chọn vai trò mới.
      await chonNhieu(page, 'Vai trò', ['Nhân viên kinh doanh (NV_KINH_DOANH)', 'Nhân viên chứng từ (NV_CHUNG_TU)']);
      await chon(page, oChon(page, 'Trạng thái'), 'Đã khóa');
      await nutLuu(page).click();
      await expect(page.getByText('Đã lưu người dùng.')).toBeVisible();
      const row = dongCo(page, 'kd.hn@example.test');
      await expect(row.getByRole('cell', { name: 'NV_CHUNG_TU', exact: true })).toBeVisible();
      await expect(row).toContainText('Nhân viên đã chuyển');
      await expect(row).toContainText('Đã khóa');
    });

    test('không cho đổi đối tác của tài khoản đã tạo', async ({ page, vaoVai }) => {
      await vaoVai(role, '/users');
      await dongCo(page, 'a.partner@example.test').getByRole('link').click();
      await expect(oChon(page, 'Đối tác')).toContainText('DT-A');
      // UserUpdate trong contract không có partnerId nên thay đổi ở đây sẽ không được lưu.
      await expect(oChon(page, 'Đối tác').locator('input')).toBeDisabled();
    });

    test('hạn mức hợp đồng: báo lỗi, thêm, thay và xóa', async ({ page, vaoVai }) => {
      await vaoVai(role, '/users/new');
      const form = bieuMau(page);
      const amount = form.getByLabel('Số tiền tối đa');
      const add = form.getByRole('button', { name: 'Thêm hạn mức' });
      const limits = form.locator('ul.limits').getByRole('listitem');

      await amount.fill('1000');
      await add.click();
      await expect(form.getByText('Chọn đồng tiền cho hạn mức.')).toBeVisible();
      await chon(page, oChon(page, 'Đồng tiền của hạn mức'), 'USD');
      await amount.fill('');
      await add.click();
      await expect(form.getByText('Số tiền chỉ gồm chữ số và dấu chấm thập phân.')).toBeVisible();
      await amount.fill('0');
      await add.click();
      await expect(form.getByText('Hạn mức phải lớn hơn 0.')).toBeVisible();
      await amount.fill('10.123');
      await add.click();
      await expect(form.getByText('Số chữ số thập phân vượt quá quy định của đồng tiền.')).toBeVisible();
      await expect(limits).toHaveCount(0);

      await amount.fill('50000');
      await add.click();
      await expect(limits).toHaveText([/USD\s*50,?000/]);
      // Mỗi đồng tiền chỉ có một hạn mức: thêm lại thì thay dòng cũ.
      await amount.fill('70000');
      await add.click();
      await expect(limits).toHaveText([/USD\s*70,?000/]);
      await limits.getByRole('button', { name: 'Xóa' }).click();
      await expect(limits).toHaveCount(0);
    });
  });
}

test('người dùng không tồn tại thì báo lỗi, không hiện biểu mẫu', async ({ page, vaoVai }) => {
  await vaoVai('QUAN_TRI', '/users/khong-co');
  await expect(bieuMau(page).getByText('Không tải được người dùng. Thử lại sau.')).toBeVisible();
  await expect(nutLuu(page)).toHaveCount(0);
});

test.describe('Người dùng khi nối API', () => {
  const scopes = {
    branchIds: [BRANCH_HN],
    partnerIds: [PARTNER_A],
    currencies: ['USD'],
    contractValueLimits: [{ currency: 'USD', maxContractValue: '50000' }],
  };
  const user = {
    id: USER_KD,
    keycloakSub: 'kd-hn',
    realm: 'INTERNAL',
    email: 'kd.hn@example.test',
    fullName: 'Nhân viên kinh doanh HN',
    locale: 'vi',
    status: 'ACTIVE',
    partnerId: null as string | null,
    roles: ['NV_KINH_DOANH'],
    scopes,
    version: 4,
  };
  const partners = ['A', 'B'].map((x) => ({
    id: x === 'A' ? PARTNER_A : '10000000-0000-4000-8000-00000000000b',
    code: `DT-${x}`,
    name: `Đối tác ${x}`,
    country: 'CN',
    type: 'BOTH',
    status: 'ACTIVE',
  }));

  test.beforeEach(({ giaLapApi }) => {
    giaLapApi('GET', '/api/master/v1/users', () => ({ json: { items: [user], nextCursor: null } }));
    giaLapApi('GET', `/api/master/v1/users/${USER_KD}`, () => ({ json: user }));
    giaLapApi('GET', '/api/master/v1/roles', () => ({
      json: [
        { code: 'NV_KINH_DOANH', name: 'Nhân viên kinh doanh', realm: 'INTERNAL', permissions: [] },
        { code: 'KE_TOAN', name: 'Kế toán', realm: 'INTERNAL', permissions: [] },
        { code: 'DOI_TAC', name: 'Đối tác', realm: 'PARTNER', permissions: [] },
      ],
    }));
    giaLapApi('GET', '/api/master/v1/partners', () => ({ json: { items: partners, nextCursor: null } }));
    giaLapApi('GET', '/api/master/v1/currencies', () => ({ json: [{ code: 'USD', scale: 2 }, { code: 'EUR', scale: 2 }] }));
    giaLapApi('GET', '/api/master/v1/branches', () => ({
      json: {
        items: [
          { id: BRANCH_HN, code: 'HN', name: 'Hà Nội', timezone: 'Asia/Ho_Chi_Minh', status: 'ACTIVE' },
          { id: BRANCH_HCM, code: 'HCM', name: 'TP. Hồ Chí Minh', timezone: 'Asia/Ho_Chi_Minh', status: 'ACTIVE' },
        ],
        page: 0,
        size: 100,
        totalItems: 2,
      },
    }));
  });

  test('mở người dùng thì hiện phạm vi đang có; thêm chi nhánh thì gửi lại toàn bộ phạm vi', async ({ page, vaoVai, giaLapApi }) => {
    const sent: unknown[] = [];
    giaLapApi('PUT', `/api/master/v1/users/${USER_KD}/scopes`, ({ body }) => {
      sent.push(body);
      return { status: 204 };
    });
    await moBangApi(page, vaoVai, 'QUAN_TRI', `/users/${USER_KD}`, user);
    await expect(oChon(page, 'Chi nhánh trong phạm vi')).toContainText('Hà Nội');
    await expect(oChon(page, 'Đối tác trong phạm vi')).toContainText('DT-A');
    await expect(bieuMau(page).locator('ul.limits')).toContainText('USD');
    await chonNhieu(page, 'Chi nhánh trong phạm vi', ['TP. Hồ Chí Minh']);
    await nutLuu(page).click();
    await expect(page.getByText('Đã lưu người dùng.')).toBeVisible();
    // PUT thay toàn bộ nên phần không sửa cũng phải gửi lại, nếu không sẽ mất.
    expect(sent).toEqual([{ ...scopes, branchIds: [BRANCH_HN, BRANCH_HCM] }]);
  });

  test('phạm vi đồng tiền: hiện đồng đang có và gửi đúng mã khi thêm', async ({ page, vaoVai, giaLapApi }) => {
    const sent: unknown[] = [];
    giaLapApi('PUT', `/api/master/v1/users/${USER_KD}/scopes`, ({ body }) => {
      sent.push(body);
      return { status: 204 };
    });
    await moBangApi(page, vaoVai, 'QUAN_TRI', `/users/${USER_KD}`, user);
    await expect.soft(oChon(page, 'Đồng tiền trong phạm vi')).toContainText('USD', { timeout: 3_000 });
    await chonNhieu(page, 'Đồng tiền trong phạm vi', ['EUR']);
    await expect.soft(oChon(page, 'Đồng tiền trong phạm vi')).toContainText('EUR', { timeout: 3_000 });
    await nutLuu(page).click();
    await expect(page.getByText('Đã lưu người dùng.')).toBeVisible();
    expect(sent).toEqual([{ ...scopes, currencies: ['USD', 'EUR'] }]);
  });

  test('chỉ đổi vai trò thì chỉ gửi vai trò, không ghi đè phạm vi', async ({ page, vaoVai, giaLapApi }) => {
    const sent: unknown[] = [];
    giaLapApi('PUT', `/api/master/v1/users/${USER_KD}/roles`, ({ body }) => {
      sent.push(body);
      return { status: 204 };
    });
    await moBangApi(page, vaoVai, 'QUAN_TRI', `/users/${USER_KD}`, user);
    await chonNhieu(page, 'Vai trò', ['Kế toán (KE_TOAN)']);
    await nutLuu(page).click();
    await expect(page.getByText('Đã lưu người dùng.')).toBeVisible();
    expect(sent).toEqual([{ roles: ['NV_KINH_DOANH', 'KE_TOAN'] }]);
  });
});
