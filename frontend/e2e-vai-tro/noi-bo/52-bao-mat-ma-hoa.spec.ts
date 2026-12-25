import type { Locator, Page } from '@playwright/test';
import { expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Bảo mật đăng nhập (OTP) và mã hóa dữ liệu. Hai màn hình gọi HTTP thẳng nên API được giả lập, có trạng thái. */
const ADMINS = rolesWith('user:manage');
const ADMIN = ADMINS[0];

const OTP = '/api/master/v1/security/otp';

function otpStatus(internal: boolean, partner: boolean): object {
  const realm = (name: string, on: boolean): object => ({
    realm: name, otpRequirement: on ? 'REQUIRED' : 'DISABLED', requiredActionEnabled: on, defaultAction: on,
  });
  return { enabled: internal && partner, consistent: internal === partner, realms: [realm('xnk-internal', internal), realm('xnk-partner', partner)] };
}

test.describe('Bảo mật đăng nhập (OTP)', () => {
  const otpSwitch = (page: Page): Locator => page.getByRole('switch', { name: /Xác thực hai lớp/ });

  for (const role of ADMINS) {
    test(`${role} tắt rồi bật lại OTP, mỗi lần đều phải xác nhận`, async ({ page, giaLapApi, vaoVai }) => {
      let on = true;
      const sent: unknown[] = [];
      giaLapApi('GET', OTP, () => ({ json: otpStatus(on, on) }));
      giaLapApi('PUT', OTP, ({ body }) => {
        sent.push(body);
        on = (body as { enabled: boolean }).enabled;
        return { json: otpStatus(on, on) };
      });
      await vaoVai(role, '/security');
      await expect(otpSwitch(page)).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('row', { name: /xnk-internal/ })).toContainText('Bắt buộc');

      await otpSwitch(page).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Tắt OTP làm yếu bảo mật');
      await dialog.getByRole('button', { name: 'Hủy' }).click();
      await expect(dialog).toHaveCount(0);
      expect(sent).toEqual([]);
      await expect(otpSwitch(page)).toHaveAttribute('aria-checked', 'true');

      await otpSwitch(page).click();
      await dialog.getByRole('button', { name: 'Tắt OTP' }).click();
      await expect(page.getByText('Đã tắt OTP ở mọi realm.')).toBeVisible();
      await expect(otpSwitch(page)).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByRole('row', { name: /xnk-partner/ })).toContainText('OTP tắt');

      await otpSwitch(page).click();
      await dialog.getByRole('button', { name: 'Bật OTP' }).click();
      await expect(page.getByText('Đã bật OTP ở mọi realm.')).toBeVisible();
      expect(sent).toEqual([{ enabled: false }, { enabled: true }]);
    });
  }

  test('hai realm lệch nhau thì cảnh báo và bấm công tắc để bật đồng bộ', async ({ page, giaLapApi, vaoVai }) => {
    let partner = false;
    giaLapApi('GET', OTP, () => ({ json: otpStatus(true, partner) }));
    giaLapApi('PUT', OTP, ({ body }) => {
      partner = (body as { enabled: boolean }).enabled;
      return { json: otpStatus(true, partner) };
    });
    await vaoVai(ADMIN, '/security');
    await expect(page.getByRole('alert')).toContainText('Cấu hình OTP chưa đồng bộ');
    await otpSwitch(page).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Bật OTP' }).click();
    await expect(otpSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  for (const status of [403, 500]) {
    test(`đọc trạng thái lỗi ${status} thì báo lỗi và không hiện công tắc`, async ({ page, giaLapApi, vaoVai }) => {
      giaLapApi('GET', OTP, () => ({ status, json: { title: 'Lỗi', status } }));
      await vaoVai(ADMIN, '/security');
      await expect(page.getByRole('alert')).toContainText('Không đọc được trạng thái OTP từ Keycloak. Thử lại sau.');
      await expect(otpSwitch(page)).toHaveCount(0);
    });
  }

  test('đổi OTP thất bại thì báo lỗi và giữ trạng thái thật', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('GET', OTP, () => ({ json: otpStatus(true, true) }));
    giaLapApi('PUT', OTP, () => ({ status: 500, json: { title: 'Lỗi máy chủ', status: 500 } }));
    await vaoVai(ADMIN, '/security');
    await otpSwitch(page).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Tắt OTP' }).click();
    await expect(page.getByRole('status')).toContainText('Không cập nhật được OTP.');
    await expect(otpSwitch(page)).toHaveAttribute('aria-checked', 'true');
    await expect(otpSwitch(page)).toBeEnabled();
  });

  test('đổi OTP thất bại thì hiện lý do (detail) máy chủ trả về', async ({ page, giaLapApi, vaoVai }) => {
    const detail = 'Keycloak từ chối thay đổi ở realm xnk-partner';
    giaLapApi('GET', OTP, () => ({ json: otpStatus(true, true) }));
    giaLapApi('PUT', OTP, () => ({ status: 503, json: { title: 'Không khả dụng', status: 503, code: 'DEPENDENCY_UNAVAILABLE', detail } }));
    await vaoVai(ADMIN, '/security');
    await otpSwitch(page).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Tắt OTP' }).click();
    await expect(page.getByRole('status')).toContainText(detail);
  });
});

interface FakeKey { version: number; status: 'ACTIVE' | 'RETIRED'; algorithm: string; storage: 'kek' | 'raw'; createdAt: string; retiredAt: string | null }

const SERVICES = [
  { code: 'finance', label: 'Tài chính' },
  { code: 'trade', label: 'Hợp đồng và đơn hàng' },
  { code: 'master', label: 'Danh mục và phân quyền' },
];
const base = (code: string): string => `/api/${code}/v1/admin/crypto`;
const key = (version: number, status: FakeKey['status']): FakeKey => ({
  version, status, algorithm: 'AES-256-GCM', storage: 'kek', createdAt: '2026-12-01T00:00:00Z', retiredAt: null,
});

test.describe('Mã hóa dữ liệu', () => {
  const card = (page: Page, code: string): Locator => page.locator('section.card').filter({ hasText: `${code}` }).filter({ has: page.getByRole('button', { name: 'Xoay khóa' }) });

  test.beforeEach(({ giaLapApi }) => {
    for (const { code } of SERVICES) {
      let keys = [key(1, 'ACTIVE')];
      let encrypted = code === 'trade' ? 6 : 10;
      giaLapApi('GET', `${base(code)}/keys`, () => ({ json: keys }));
      giaLapApi('GET', `${base(code)}/fields`, () => ({
        json: code === 'master' ? [] : [{ entity: 'E', table: `${code}_table`, column: 'amount', rows: 12, withValue: 10, encrypted, plaintext: 10 - encrypted }],
      }));
      giaLapApi('POST', `${base(code)}/keys/rotate`, () => {
        const converted = 10;
        keys = [key(2, 'ACTIVE'), key(1, 'RETIRED')];
        encrypted = 10;
        return { json: { activeVersion: 2, reencrypted: [{ table: `${code}_table`, column: 'amount', converted }] } };
      });
    }
  });

  for (const role of ADMINS) {
    test(`${role} thấy khóa và tiến độ từng service, xoay khóa có xác nhận`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/encryption');
      for (const { label } of SERVICES) await expect(card(page, label)).toContainText('v1 · Đang dùng');
      await expect(card(page, 'Tài chính')).toContainText('Đã mã hóa đủ');
      await expect(card(page, 'Danh mục và phân quyền')).toContainText('Service này không có cột tiền.');
      const trade = card(page, 'Hợp đồng và đơn hàng');
      await expect(trade).toContainText('Còn 4 bản rõ');
      await expect(trade).toContainText('6/10');

      await trade.getByRole('button', { name: 'Xoay khóa' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Xoay khóa mã hóa? (Hợp đồng và đơn hàng)');
      await dialog.getByRole('button', { name: 'Hủy' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(trade).toContainText('v1 · Đang dùng');

      await trade.getByRole('button', { name: 'Xoay khóa' }).click();
      await dialog.getByRole('button', { name: 'Xoay khóa' }).click();
      await expect(page.getByText('đã chuyển sang khóa phiên bản 2, mã hóa lại 10 giá trị.')).toBeVisible();
      await expect(trade).toContainText('v2 · Đang dùng');
      await expect(trade).toContainText('v1 · Đã xoay vòng');
      await expect(trade).toContainText('Đã mã hóa đủ');
      await expect(card(page, 'Tài chính')).toContainText('v1 · Đang dùng');
    });
  }

  test('một service lỗi thì chỉ thẻ đó báo không đọc được; Tải lại thì hết', async ({ page, giaLapApi, vaoVai }) => {
    let down = true;
    giaLapApi('GET', `${base('finance')}/keys`, () =>
      down ? { status: 503, json: { title: 'Không khả dụng', status: 503 } } : { json: [key(1, 'ACTIVE')] });
    await vaoVai(ADMIN, '/encryption');
    await expect(page.getByText('Một số service không trả lời')).toBeVisible();
    await expect(card(page, 'Tài chính')).toContainText('Không đọc được');
    await expect(card(page, 'Tài chính').getByRole('button', { name: 'Xoay khóa' })).toBeDisabled();
    await expect(card(page, 'Hợp đồng và đơn hàng')).toContainText('v1 · Đang dùng');
    down = false;
    await page.getByRole('button', { name: 'Tải lại' }).click();
    await expect(card(page, 'Tài chính')).toContainText('v1 · Đang dùng');
    await expect(page.getByText('Một số service không trả lời')).toHaveCount(0);
  });

  test('thử mã hóa rồi giải mã đúng service đã chọn', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('POST', `${base('trade')}/test/encrypt`, ({ body }) => ({
      json: { keyVersion: 1, cipher: `enc:v1:${Buffer.from((body as { plain: string }).plain).toString('base64')}` },
    }));
    giaLapApi('POST', `${base('trade')}/test/decrypt`, ({ body }) => ({
      json: { plain: Buffer.from((body as { cipher: string }).cipher.slice('enc:v1:'.length), 'base64').toString() },
    }));
    await vaoVai(ADMIN, '/encryption');
    const encrypt = page.getByRole('button', { name: 'Mã hóa', exact: true });
    const decrypt = page.getByRole('button', { name: 'Giải mã', exact: true });
    await expect(encrypt).toBeDisabled();
    await expect(decrypt).toBeDisabled();
    await page.locator('nz-radio-group').getByText('Hợp đồng và đơn hàng').click();
    await page.getByLabel('Nội dung cần mã hóa').fill('125000.50');
    await encrypt.click();
    await expect(page.getByText(/^Khóa phiên bản 1: enc:v1:/)).toBeVisible();
    await expect(page.getByLabel('Chuỗi đã mã hóa')).toHaveValue(/^enc:v1:/);
    await decrypt.click();
    await expect(page.getByText('Nội dung giải mã: 125000.50')).toBeVisible();
  });

  test('xoay khóa lỗi thì báo lỗi, khóa cũ giữ nguyên', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('POST', `${base('finance')}/keys/rotate`, () => ({ status: 500, json: { title: 'Lỗi', status: 500 } }));
    await vaoVai(ADMIN, '/encryption');
    await card(page, 'Tài chính').getByRole('button', { name: 'Xoay khóa' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Xoay khóa' }).click();
    await expect(page.getByText('Tài chính: không xoay được khóa. Thử lại sau.')).toBeVisible();
    await expect(card(page, 'Tài chính')).toContainText('v1 · Đang dùng');
    await expect(card(page, 'Tài chính').getByRole('button', { name: 'Xoay khóa' })).toBeEnabled();
  });

  test('giải mã thất bại thì hiện lý do (detail) máy chủ trả về', async ({ page, giaLapApi, vaoVai }) => {
    const detail = 'Chuỗi mã hóa không đúng định dạng enc:v1';
    giaLapApi('POST', `${base('finance')}/test/decrypt`, () => ({
      status: 422, json: { title: 'Dữ liệu không hợp lệ', status: 422, code: 'VALIDATION_ERROR', detail },
    }));
    await vaoVai(ADMIN, '/encryption');
    await page.getByLabel('Chuỗi đã mã hóa').fill('sai-dinh-dang');
    await page.getByRole('button', { name: 'Giải mã', exact: true }).click();
    await expect(page.locator('nz-alert')).toContainText(detail);
  });
});
