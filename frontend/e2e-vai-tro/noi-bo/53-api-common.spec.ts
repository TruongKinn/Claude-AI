import type { Locator, Page } from '@playwright/test';
import { expect, rolesWith, test } from '../ho-tro/kich-ban';

/** Màn quản trị API common và trình soạn API động. Giả lập ApiGatewayAdminController của platform-service, có trạng thái. */
const ADMINS = rolesWith('user:manage');
const ADMIN = ADMINS[0];
const PATH = '/api-common';
const BASE = '/api/platform/v1/admin/common-api';
const NOW = '2026-12-20T02:00:00Z';

interface Client { id: string; code: string; name: string; enabled: boolean; createdAt: string; rotatedAt: string; hasKey: boolean }
interface Endpoint {
  id: string; code: string; decryptColumns: string[]; hasAccessKey: boolean; encryptionClientId: string | null; encryptionClientCode: string | null;
  method: string; path: string; description: string | null; enabled: boolean; rateLimitPerMinute: number; updatedAt: string; custom: boolean;
  sqlData: string | null; sqlCount: string | null; params: string[];
}
interface EndpointDef {
  code: string; description: string; sqlData: string; sqlCount: string; rateLimitPerMinute: number; decryptColumns: string[]; encryptionClientId: string | null;
}
interface Log { id: number; occurredAt: string; apiCode: string; clientCode: string | null; method: string; path: string; status: number; outcome: string; durationMs: number; remoteIp: string }

const id = (n: number): string => `40000000-0000-4000-8000-00000000000${n}`;

function endpoint(n: number, code: string, custom: boolean): Endpoint {
  return {
    id: id(n), code, decryptColumns: [], hasAccessKey: custom, encryptionClientId: null, encryptionClientCode: null, method: custom ? 'POST' : 'GET',
    path: `/api/common/v1/${custom ? id(n) : code}`, description: `Mô tả ${code}`, enabled: true, rateLimitPerMinute: 60, updatedAt: NOW, custom,
    sqlData: custom ? 'SELECT id FROM trade.contract WHERE status = :status' : null, sqlCount: null, params: custom ? ['status'] : [],
  };
}

const log = (n: number, apiCode: string, status: number, outcome: string): Log => ({
  id: n, occurredAt: NOW, apiCode, clientCode: 'doi-tac-abc', method: 'POST', path: `/api/common/v1/${apiCode}`, status, outcome, durationMs: 12, remoteIp: '10.0.0.1',
});

/** Trạng thái phía máy chủ giả lập của một test. */
interface Server { clients: Client[]; endpoints: Endpoint[]; logs: Log[]; saved: EndpointDef[]; keySeq: number }
let server: Server;

const tab = (page: Page, name: string | RegExp): Promise<void> => page.getByRole('tab', { name }).click();
const mainRow = (page: Page, text: string): Locator => page.getByRole('main').getByRole('row').filter({ hasText: text });
const dialogWith = (page: Page, text: string): Locator => page.getByRole('dialog').filter({ hasText: text });
const builder = (page: Page): Locator => page.locator('.api-builder-modal');

test.beforeEach(async ({ page, giaLapApi }) => {
  await page.addInitScript(() => {
    // Ghi lại nội dung sao chép thay vì dùng clipboard của máy.
    const copied: string[] = [];
    Object.assign(window, { copied });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void copied.push(text) } });
  });
  server = {
    clients: [{ id: id(1), code: 'doi-tac-abc', name: 'Đối tác ABC', enabled: true, createdAt: NOW, rotatedAt: NOW, hasKey: true }],
    endpoints: [endpoint(5, 'ping', false), endpoint(6, 'danh-sach-hop-dong', true)],
    logs: [log(1, 'ping', 200, 'OK'), log(2, 'ping', 429, 'RATE_LIMITED'), log(3, 'danh-sach-hop-dong', 401, 'AUTH_FAILED'), log(4, 'danh-sach-hop-dong', 200, 'OK')],
    saved: [],
    keySeq: 1,
  };
  const s = server;
  const segment = (url: URL, back = 1): string => decodeURIComponent(url.pathname.split('/').at(-back) ?? '');
  const find = (code: string): Endpoint => {
    const found = s.endpoints.find((e) => e.code === code);
    if (!found) throw new Error(`Không có API ${code}`);
    return found;
  };
  const newKey = (): string => `khoa-gia-lap-${++s.keySeq}`;

  giaLapApi('GET', `${BASE}/clients`, () => ({ json: s.clients }));
  giaLapApi('POST', `${BASE}/clients`, ({ body }) => {
    const client: Client = { ...(body as { code: string; name: string }), id: id(2), enabled: true, createdAt: NOW, rotatedAt: NOW, hasKey: true };
    s.clients = [...s.clients, client];
    return { json: { client, key: newKey() } };
  });
  giaLapApi('PATCH', new RegExp(`^${BASE}/clients/[^/]+$`), ({ url, body }) => {
    s.clients = s.clients.map((c) => (c.id === segment(url) ? { ...c, ...(body as Partial<Client>) } : c));
    return { json: s.clients.find((c) => c.id === segment(url)) };
  });
  giaLapApi('POST', new RegExp(`^${BASE}/clients/[^/]+/rotate-key$`), ({ url }) => ({
    json: { client: s.clients.find((c) => c.id === segment(url, 2)), key: newKey() },
  }));
  giaLapApi('GET', new RegExp(`^${BASE}/clients/[^/]+/key$`), () => ({ json: { key: 'khoa-gia-lap-1' } }));

  giaLapApi('GET', `${BASE}/schema`, () => ({
    json: [{ schema: 'trade', table: 'contract', columns: [{ name: 'id', type: 'uuid' }, { name: 'total_value', type: 'text' }] }],
  }));
  giaLapApi('GET', `${BASE}/endpoints`, () => ({ json: s.endpoints }));
  const store = (def: EndpointDef, current: Endpoint): Endpoint => ({
    ...current, ...def, encryptionClientCode: s.clients.find((c) => c.id === def.encryptionClientId)?.code ?? null,
  });
  giaLapApi('POST', `${BASE}/endpoints`, ({ body }) => {
    const def = body as EndpointDef;
    s.saved.push(def);
    const created = store(def, endpoint(7, def.code, true));
    s.endpoints = [...s.endpoints, created];
    return { json: created };
  });
  giaLapApi('PUT', new RegExp(`^${BASE}/endpoints/[^/]+$`), ({ url, body }) => {
    s.saved.push(body as EndpointDef);
    const updated = store(body as EndpointDef, find(segment(url)));
    s.endpoints = s.endpoints.map((e) => (e.code === updated.code ? updated : e));
    return { json: updated };
  });
  giaLapApi('PATCH', new RegExp(`^${BASE}/endpoints/[^/]+$`), ({ url, body }) => {
    const updated = { ...find(segment(url)), ...(body as Partial<Endpoint>) };
    s.endpoints = s.endpoints.map((e) => (e.code === updated.code ? updated : e));
    return { json: updated };
  });
  giaLapApi('DELETE', new RegExp(`^${BASE}/endpoints/[^/]+$`), ({ url }) => {
    s.endpoints = s.endpoints.filter((e) => e.code !== segment(url));
    return { json: { deleted: 1 } };
  });
  giaLapApi('GET', new RegExp(`^${BASE}/endpoints/[^/]+/access-key$`), ({ url }) => ({ json: { accessKey: `truy-cap-${segment(url, 2)}` } }));
  giaLapApi('POST', new RegExp(`^${BASE}/endpoints/[^/]+/access-key$`), ({ url }) => {
    const code = segment(url, 2);
    s.endpoints = s.endpoints.map((e) => (e.code === code ? { ...e, hasAccessKey: true } : e));
    return { json: { accessKey: newKey() } };
  });

  giaLapApi('GET', `${BASE}/logs`, ({ url }) => {
    const want = (key: 'apiCode' | 'clientCode' | 'outcome', l: Log): boolean => !url.searchParams.has(key) || url.searchParams.get(key) === l[key];
    return { json: s.logs.filter((l) => want('apiCode', l) && want('clientCode', l) && want('outcome', l)) };
  });
  giaLapApi('GET', `${BASE}/logs/summary`, () => ({
    json: [...new Set(s.logs.map((l) => l.apiCode))].map((apiCode) => {
      const rows = s.logs.filter((l) => l.apiCode === apiCode);
      return { apiCode, total: rows.length, failed: rows.filter((l) => l.outcome !== 'OK').length, lastCalledAt: NOW };
    }),
  }));
  giaLapApi('DELETE', `${BASE}/logs`, ({ url }) => {
    const before = s.logs.length;
    s.logs = s.logs.filter((l) => l.apiCode !== url.searchParams.get('apiCode'));
    return { json: { deleted: before - s.logs.length } };
  });
});

test.describe('API common: khóa mã hóa', () => {
  for (const role of ADMINS) {
    test(`${role} tạo khóa mã hóa với mã hợp lệ, khóa hiện ra để sao chép`, async ({ page, vaoVai }) => {
      await vaoVai(role, PATH);
      const create = page.getByRole('button', { name: 'Tạo khóa mã hóa' });
      const code = page.getByPlaceholder('Mã khóa, vd: doi-tac-abc');
      await expect(create).toBeDisabled();
      await page.getByPlaceholder('Tên đối tác / mô tả').fill('Đối tác XYZ');
      for (const wrong of ['ab', 'Doi-Tac', 'doi_tac', '-doi-tac']) {
        await code.fill(wrong);
        await expect(create, wrong).toBeDisabled();
      }
      await code.fill('doi-tac-xyz');
      await create.click();
      await expect(page.getByText('Đã tạo khóa mã hóa "doi-tac-xyz".')).toBeVisible();
      await expect(mainRow(page, 'doi-tac-xyz')).toContainText('Đối tác XYZ');
      const box = page.getByRole('alert').filter({ hasText: 'Khóa mã hóa của doi-tac-xyz' });
      await expect(box).toContainText('khoa-gia-lap-2');
      await box.getByRole('button', { name: 'Sao chép khóa' }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual(['khoa-gia-lap-2']);
      await box.getByRole('button', { name: 'Đã lưu, ẩn đi' }).click();
      await expect(page.getByText('khoa-gia-lap-2')).toHaveCount(0);
    });
  }

  test('xem, xoay và tắt khóa mã hóa', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    const row = mainRow(page, 'doi-tac-abc');
    await row.getByRole('button', { name: 'Xem khóa' }).click();
    const view = dialogWith(page, 'Khóa mã hóa của "doi-tac-abc"');
    await expect(view).toContainText('khoa-gia-lap-1');
    await view.getByRole('button', { name: 'Đóng' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await row.getByRole('button', { name: 'Xoay khóa' }).click();
    const rotate = dialogWith(page, 'Xoay khóa mã hóa của "doi-tac-abc"?');
    await expect(rotate).toContainText('Khóa cũ không còn giải mã được phản hồi mới');
    await rotate.getByRole('button', { name: 'Xoay khóa' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'khoa-gia-lap-2' })).toBeVisible();

    await row.locator('button.ant-switch').click();
    await expect(page.getByText('Đã tắt client "doi-tac-abc".')).toBeVisible();
    await expect(row).toContainText('Đã tắt');
  });

  test('tắt khóa thất bại thì công tắc trở về đúng trạng thái thật', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('PATCH', new RegExp(`^${BASE}/clients/[^/]+$`), () => ({ status: 500, json: { title: 'Lỗi', status: 500 } }));
    await vaoVai(ADMIN, PATH);
    const row = mainRow(page, 'doi-tac-abc');
    await row.locator('button.ant-switch').click();
    await expect(page.getByText('Không đổi được trạng thái client.')).toBeVisible();
    await expect(row).toContainText('Đang bật');
    await expect(row.locator('button.ant-switch')).toHaveClass(/ant-switch-checked/);
  });
});

test.describe('API common: API và giới hạn', () => {
  test('cấp khóa truy cập, đổi giới hạn, tắt API', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    await tab(page, /API và giới hạn/);
    const row = mainRow(page, 'Mô tả ping').filter({ visible: true });
    await expect(row.getByRole('button', { name: 'Xem khóa' })).toBeDisabled();
    await row.getByRole('button', { name: 'Cấp khóa' }).click();
    await dialogWith(page, 'Cấp khóa truy cập cho "ping"?').getByRole('button', { name: 'Cấp khóa' }).click();
    const secret = dialogWith(page, 'Khóa truy cập mới của "ping"');
    await expect(secret).toContainText('khoa-gia-lap-2');
    await secret.getByRole('button', { name: 'Đóng' }).click();
    await expect(row.getByRole('button', { name: 'Xem khóa' })).toBeEnabled();

    const save = row.getByRole('button', { name: 'Lưu giới hạn' });
    const rate = row.getByRole('spinbutton');
    await expect(save).toBeDisabled();
    await rate.fill('120');
    await rate.press('Tab');
    await save.click();
    await expect(page.getByText('Đã đặt giới hạn 120 lần/phút cho "ping".')).toBeVisible();
    await expect(save).toBeDisabled();
    expect(server.endpoints[0].rateLimitPerMinute).toBe(120);

    await row.locator('button.ant-switch').click();
    await expect(page.getByText('Đã tắt API "ping".')).toBeVisible();
    await expect(row.locator('button.ant-switch')).not.toHaveClass(/ant-switch-checked/);
  });
});

test.describe('API common: soạn API động', () => {
  const openNew = async (page: Page): Promise<Locator> => {
    await tab(page, 'Cấu hình API (SQL)');
    await page.getByRole('button', { name: 'Thêm API' }).click();
    await expect(builder(page)).toContainText('Thêm API động');
    return builder(page);
  };

  test('mã API và SQL sai thì không tạo được', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    const form = await openNew(page);
    const create = form.getByRole('button', { name: 'Tạo API' });
    await expect(create).toBeDisabled();
    await form.getByLabel('Mã API').fill('hop-dong-moi');
    for (const sql of ['DELETE FROM trade.contract', 'SELECT 1; DROP TABLE trade.contract']) {
      await form.getByLabel('SQL dữ liệu').fill(sql);
      await expect(form.getByText('SQL phải bắt đầu bằng SELECT hoặc WITH')).toBeVisible();
      await expect(create, sql).toBeDisabled();
      await expect(form.getByRole('button', { name: 'Chạy thử' }).last(), sql).toBeDisabled();
    }
    await form.getByLabel('SQL dữ liệu').fill('SELECT 1');
    await expect(create).toBeEnabled();
    await form.getByLabel('Mã API').fill('Hợp đồng');
    await expect(create).toBeDisabled();
    await expect(form).toContainText('Cần mã API hợp lệ');
    await form.getByRole('button', { name: 'Đóng', exact: true }).last().click();
    await expect(page.getByRole('main').getByRole('row').filter({ hasText: 'Hợp đồng' })).toHaveCount(0);
  });

  test('chọn bảng, chạy thử, tạo API rồi xem cách gọi', async ({ page, giaLapApi, vaoVai }) => {
    const tested: unknown[] = [];
    giaLapApi('POST', `${BASE}/endpoints/test`, ({ body }) => {
      tested.push(body);
      return { json: { data: [{ id: 'hd-1', total_value: 'enc:v1:abc' }], page: 0, size: 10, total: 37, stillEncrypted: ['total_value'] } };
    });
    await vaoVai(ADMIN, PATH);
    const form = await openNew(page);
    await expect(form.getByRole('tab', { name: '3. Cách gọi (Postman)' })).toHaveAttribute('aria-disabled', 'true');
    await form.getByLabel('Mã API').fill('hop-dong-moi');
    await form.getByLabel('Mô tả').fill('Hợp đồng theo trạng thái');
    await form.locator('nz-select[name="pickTable"]').click();
    await page.locator('.ant-select-item-option[title="trade.contract"]').click();
    await form.getByRole('button', { name: 'Chèn SELECT mẫu' }).click();
    const sql = form.getByLabel('SQL dữ liệu');
    await expect(sql).toHaveValue('SELECT id, total_value FROM trade.contract');
    await sql.fill('SELECT id, total_value FROM trade.contract WHERE status = :status');
    await expect(form).toContainText('Tham số phát hiện: status');
    await form.locator('nz-select[name="encClient"]').click();
    await page.locator('.ant-select-item-option[title="doi-tac-abc · Đối tác ABC"]').click();

    await form.getByRole('tab', { name: '2. Chạy thử' }).click();
    await form.getByLabel('status').fill('APPROVED');
    await form.getByRole('button', { name: 'Chạy thử' }).first().click();
    await expect(form).toContainText('tổng 37 dòng');
    await expect(form.getByRole('cell', { name: 'hd-1' })).toBeVisible();
    await expect(form).toContainText('Cột còn mã hóa, chưa khai báo giải mã: total_value');
    expect(tested).toEqual([expect.objectContaining({ params: { status: 'APPROVED' }, page: 0, size: 10 })]);

    await form.getByRole('button', { name: 'Tạo API' }).click();
    await expect(page.getByText('Đã lưu API "hop-dong-moi".')).toBeVisible();
    expect(server.saved).toEqual([expect.objectContaining({ code: 'hop-dong-moi', rateLimitPerMinute: 60, encryptionClientId: id(1) })]);
    await form.getByRole('tab', { name: '3. Cách gọi (Postman)' }).click();
    await expect(form.getByText(`/api/common/v1/${id(7)}`).first()).toBeVisible();
    await expect(form.locator('pre').filter({ hasText: /^truy-cap-hop-dong-moi$/ })).toBeVisible();
    await expect(form.locator('pre').filter({ hasText: 'curl -X POST' })).toContainText('x-api-key: truy-cap-hop-dong-moi');
    await expect(form).toContainText('Giải mã phản hồi (Node.js)');
    await form.getByRole('button', { name: 'Đóng', exact: true }).last().click();
    await expect(form).toBeHidden();
    await expect(mainRow(page, 'hop-dong-moi').filter({ visible: true })).toContainText('doi-tac-abc');
  });

  test('chạy thử lỗi thì hiện lý do (detail) máy chủ trả về', async ({ page, giaLapApi, vaoVai }) => {
    const detail = 'Bảng trade.khong_co không tồn tại';
    giaLapApi('POST', `${BASE}/endpoints/test`, () => ({ status: 422, json: { title: 'Dữ liệu không hợp lệ', status: 422, code: 'VALIDATION_ERROR', detail } }));
    await vaoVai(ADMIN, PATH);
    const form = await openNew(page);
    await form.getByLabel('SQL dữ liệu').fill('SELECT * FROM trade.khong_co');
    await form.getByRole('button', { name: 'Chạy thử' }).last().click();
    await expect(form.locator('.box-err')).toContainText(detail);
  });

  test('sửa API: không đổi được mã, lưu thay đổi mô tả', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    await tab(page, 'Cấu hình API (SQL)');
    const row = mainRow(page, 'danh-sach-hop-dong').filter({ visible: true });
    await row.getByRole('button', { name: 'Sửa' }).click();
    const form = builder(page);
    await expect(form.getByLabel('Mã API')).toBeDisabled();
    await form.getByLabel('Mô tả').fill('Hợp đồng đang hiệu lực');
    await form.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByText('Đã lưu API "danh-sach-hop-dong".')).toBeVisible();
    await form.getByRole('button', { name: 'Đóng', exact: true }).last().click();
    await expect(row).toContainText('Hợp đồng đang hiệu lực');
  });

  test('xóa API phải xác nhận', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    await tab(page, 'Cấu hình API (SQL)');
    const row = mainRow(page, 'danh-sach-hop-dong').filter({ visible: true });
    await row.getByRole('button', { name: 'Xóa' }).click();
    const ask = dialogWith(page, 'Xóa API "danh-sach-hop-dong"?');
    await ask.getByRole('button', { name: 'Hủy' }).click();
    await expect(ask).toHaveCount(0);
    await expect(row).toHaveCount(1);
    await row.getByRole('button', { name: 'Xóa' }).click();
    await ask.getByRole('button', { name: 'Xóa' }).click();
    await expect(page.getByText('Đã xóa API "danh-sach-hop-dong".')).toBeVisible();
    await expect(page.getByText('Chưa có API động nào')).toBeVisible();
  });
});

test.describe('API common: nhật ký', () => {
  const logRow = (page: Page, text: string): Locator => page.getByRole('main').getByRole('row').filter({ hasText: '10.0.0.1' }).filter({ hasText: text });

  test('tổng hợp, lọc theo API và theo kết quả', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    await tab(page, 'Nhật ký');
    const stat = (label: string): Locator => page.locator('.stat').filter({ hasText: label }).locator('b');
    await expect(stat('Tổng số lần gọi')).toHaveText('4');
    await expect(stat('Không thành công')).toHaveText('2');
    await expect(stat('Tỷ lệ thành công')).toHaveText('50%');

    await mainRow(page, 'ping').getByRole('button', { name: 'Xem nhật ký của API' }).click();
    await expect(logRow(page, '')).toHaveCount(2);
    await expect(logRow(page, 'danh-sach-hop-dong')).toHaveCount(0);

    await page.locator('nz-select[name="fOutcome"]').click();
    await page.locator('.ant-select-item-option[title="Vượt giới hạn"]').click();
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();
    await expect(logRow(page, '')).toHaveCount(1);
    await expect(logRow(page, '')).toContainText('429');

    await page.getByPlaceholder('Mã client').fill('khong-co');
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();
    await expect(page.getByText('Không có lần gọi nào khớp')).toBeVisible();
  });

  test('xóa nhật ký chỉ xóa của API đã chọn', async ({ page, vaoVai }) => {
    await vaoVai(ADMIN, PATH);
    await tab(page, 'Nhật ký');
    await mainRow(page, 'ping').getByRole('button', { name: 'Xóa nhật ký' }).click();
    const ask = dialogWith(page, 'Xóa nhật ký của API "ping"?');
    await expect(ask).toContainText('Thao tác không hoàn tác được');
    await ask.getByRole('button', { name: 'Xóa nhật ký' }).click();
    await expect(page.getByText('Đã xóa 2 dòng nhật ký của "ping".')).toBeVisible();
    await expect(logRow(page, 'ping')).toHaveCount(0);
    await expect(logRow(page, 'danh-sach-hop-dong')).toHaveCount(2);
  });
});

test.describe('API common: lỗi từ API', () => {
  for (const status of [403, 500]) {
    test(`tải danh sách lỗi ${status} thì báo lỗi trên trang`, async ({ page, giaLapApi, vaoVai }) => {
      giaLapApi('GET', `${BASE}/clients`, () => ({ status, json: { title: 'Lỗi', status } }));
      await vaoVai(ADMIN, PATH);
      await expect(page.locator('nz-alert')).toContainText('Không tải được danh sách client.');
    });
  }

  test('tạo khóa trùng mã thì hiện lý do (detail) và giữ dữ liệu đã nhập', async ({ page, giaLapApi, vaoVai }) => {
    giaLapApi('POST', `${BASE}/clients`, () => ({
      status: 400, json: { title: 'Yêu cầu không hợp lệ', status: 400, code: 'BAD_REQUEST', detail: 'Mã client đã tồn tại' },
    }));
    await vaoVai(ADMIN, PATH);
    const code = page.getByPlaceholder('Mã khóa, vd: doi-tac-abc');
    await code.fill('doi-tac-abc');
    await page.getByPlaceholder('Tên đối tác / mô tả').fill('Trùng');
    await page.getByRole('button', { name: 'Tạo khóa mã hóa' }).click();
    await expect(page.locator('.ant-message-error')).toBeVisible();
    await expect(code).toHaveValue('doi-tac-abc');
    await expect(page.locator('.ant-message-error')).toContainText('Mã client đã tồn tại');
  });
});
