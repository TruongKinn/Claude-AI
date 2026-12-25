import type { Page } from '@playwright/test';
import { BRANCH_HN, INTERNAL_ROLES, can, expect, rolesWith, rolesWithout, test } from '../ho-tro/kich-ban';

const ASSISTANT_ROLES = rolesWith('report:view');
const TWO_BRANCHES = ['GIAM_DOC_XNK', 'KE_TOAN', 'QUAN_TRI'];
const nav = (page: Page) => page.getByRole('navigation', { name: 'Điều hướng chính' });

/**
 * Trả thẻ meta về "api" trước khi ứng dụng khởi động, cho các ca mà dữ liệu mẫu không tạo ra được
 * (lỗi máy chủ, nháp đơn của trợ lý, thông báo thời gian thực). API khi đó phải giả lập bằng giaLapApi.
 */
const useHttpApi = (page: Page) =>
  page.addInitScript(() => {
    new MutationObserver((_records, observer) => {
      const meta = document.querySelector('meta[name="xnk-data-source"]');
      if (!meta) return;
      meta.setAttribute('content', 'api');
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });

const BRANCHES = {
  items: [{ id: BRANCH_HN, code: 'HN', name: 'Hà Nội', timezone: 'Asia/Ho_Chi_Minh', status: 'ACTIVE', version: 1 }],
  page: 0,
  size: 100,
  totalElements: 1,
  totalPages: 1,
};
const PROVIDERS = {
  providers: [{ id: 'claude', label: 'Claude', model: 'mau', available: true }],
  defaultProvider: 'claude',
};

test.describe('Trợ lý XNK', () => {
  for (const role of ASSISTANT_ROLES) {
    test(`${role}: hỏi trên trang và nhận câu trả lời`, async ({ page, vaoVai }) => {
      await vaoVai(role, '/assistant');
      const main = page.getByRole('main');
      const send = main.getByRole('button', { name: 'Gửi' });
      await expect(send).toBeDisabled();
      const question = main.getByRole('textbox', { name: 'Câu hỏi cho Trợ lý XNK' });
      await question.fill('   ');
      await expect(send).toBeDisabled();
      await question.fill('Đơn nào đang chờ?');
      await question.press('Enter');
      await expect(main.locator('.msg--user')).toHaveText('Đơn nào đang chờ?');
      await expect(main.locator('.msg--assistant')).toContainText('"Đơn nào đang chờ?"');
      await expect(main.locator('.msg--assistant')).toContainText('Trả lời bởi Claude');
      await expect(question).toHaveValue('');
      await main.getByRole('button', { name: 'Cuộc trò chuyện mới' }).click();
      await expect(main.locator('.msg')).toHaveCount(0);
    });

    test(`${role}: khung nổi giữ hội thoại khi chuyển trang và khi đóng mở`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      const launcher = page.getByRole('button', { name: 'Mở Trợ lý XNK' });
      await launcher.click();
      const panel = page.getByRole('dialog', { name: 'Trợ lý XNK', exact: true });
      await expect(panel.getByRole('textbox', { name: 'Câu hỏi cho Trợ lý XNK' })).toBeFocused();
      await panel.getByRole('button', { name: 'Có những hợp đồng nào đang hiệu lực?' }).click();
      await expect(panel.locator('.msg--assistant')).toBeVisible();
      await nav(page).getByRole('link', { name: 'Đơn hàng' }).click();
      await expect(page).toHaveURL(/\/orders$/);
      await expect(panel.locator('.msg')).toHaveCount(2);
      await panel.getByRole('textbox', { name: 'Câu hỏi cho Trợ lý XNK' }).press('Escape');
      await expect(panel).toBeHidden();
      await expect(launcher).toBeFocused();
      await launcher.click();
      await expect(panel.locator('.msg')).toHaveCount(2);
    });
  }

  for (const role of rolesWithout('report:view')) {
    test(`${role}: không thấy khung nổi của trợ lý`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      await expect(page.locator('h1')).toHaveText(`Xin chào, Kiểm thử ${role}`);
      await expect(page.getByRole('button', { name: 'Mở Trợ lý XNK' })).toHaveCount(0);
    });
  }

  test('nhà cung cấp chưa có khóa thì không chọn được', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/assistant');
    await page.getByRole('main').locator('nz-select#assistant-provider').click();
    const gemini = page.locator('.ant-select-item-option[title="Gemini (chưa có khóa)"]');
    await expect(gemini).toHaveClass(/ant-select-item-option-disabled/);
  });

  test('kéo khung nổi thì đổi vị trí mà không mở ra', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH');
    const launcher = page.getByRole('button', { name: 'Mở Trợ lý XNK' });
    const before = await launcher.boundingBox();
    if (!before) throw new Error('Không thấy nút trợ lý');
    await page.mouse.move(before.x + 28, before.y + 28);
    await page.mouse.down();
    await page.mouse.move(before.x - 272, before.y - 172, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => Math.round((await launcher.boundingBox())?.x ?? 0)).toBe(Math.round(before.x - 300));
    await expect(page.getByRole('dialog', { name: 'Trợ lý XNK', exact: true })).toHaveCount(0);
  });

  test.describe('qua API', () => {
    const DRAFT = {
      contractId: '40000000-0000-4000-8000-000000000001',
      contractNo: 'HD-2026-0001',
      orderDate: '2026-12-20',
      currency: 'USD',
      totalAmount: '1000.00',
      missingFields: [],
      lines: [{ productId: '30000000-0000-4000-8000-000000000001', quantity: '100', unitPrice: '10', lineTotal: '1000.00' }],
    };

    test.beforeEach(async ({ page, giaLapApi }) => {
      await useHttpApi(page);
      await page.routeWebSocket(/\/api\/platform\/v1\/ws$/, () => undefined);
      giaLapApi('GET', '/api/master/v1/branches', () => ({ json: BRANCHES }));
      giaLapApi('GET', '/api/platform/v1/assistant/providers', () => ({ json: PROVIDERS }));
    });

    for (const role of ASSISTANT_ROLES) {
      test(`${role}: nháp đơn ${can(role, 'order:create') ? 'có' : 'không có'} nút mở để lưu`, async ({ page, vaoVai, giaLapApi }) => {
        giaLapApi('POST', '/api/platform/v1/assistant/chat', () => ({
          json: { reply: 'Đã soạn nháp.', toolCalls: [], provider: 'claude', draft: DRAFT },
        }));
        await vaoVai(role, '/assistant');
        const main = page.getByRole('main');
        await main.getByRole('textbox', { name: 'Câu hỏi cho Trợ lý XNK' }).fill('Soạn nháp đơn');
        await main.getByRole('button', { name: 'Gửi' }).click();
        const draft = main.getByRole('group', { name: 'Nháp đơn hàng' });
        await expect(draft).toContainText('HD-2026-0001');
        await expect(draft).toContainText('1000.00 USD');
        await expect(draft.getByRole('button', { name: 'Mở để chỉnh và lưu' })).toHaveCount(can(role, 'order:create') ? 1 : 0);
      });
    }

    test('nháp còn thiếu đơn giá thì nêu rõ và khóa nút mở', async ({ page, vaoVai, giaLapApi }) => {
      const lines = [{ ...DRAFT.lines[0], unitPrice: null, lineTotal: null }];
      giaLapApi('POST', '/api/platform/v1/assistant/chat', () => ({
        json: { reply: 'Còn thiếu giá.', toolCalls: [], provider: 'claude', draft: { ...DRAFT, totalAmount: null, missingFields: ['unitPrice'], lines } },
      }));
      await vaoVai('NV_KINH_DOANH', '/assistant');
      const main = page.getByRole('main');
      await main.getByRole('button', { name: /^Soạn nháp đơn hàng/ }).click();
      const draft = main.getByRole('group', { name: 'Nháp đơn hàng' });
      await expect(draft.getByRole('alert')).toHaveText('Nháp còn thiếu:');
      await expect(draft.getByRole('listitem')).toHaveText(['Đơn giá']);
      await expect(draft.getByRole('button', { name: 'Mở để chỉnh và lưu' })).toBeDisabled();
    });

    for (const [status, message] of [
      [403, 'Bạn không có quyền dùng Trợ lý XNK.'],
      [503, 'Trợ lý XNK chưa sẵn sàng. Thử lại sau.'],
    ] as const) {
      test(`lỗi ${status}: báo lý do và trả lại câu hỏi để gửi lại`, async ({ page, vaoVai, giaLapApi }) => {
        giaLapApi('POST', '/api/platform/v1/assistant/chat', () => ({ status, json: { title: 'Lỗi', status } }));
        await vaoVai('NV_KINH_DOANH', '/assistant');
        const main = page.getByRole('main');
        const question = main.getByRole('textbox', { name: 'Câu hỏi cho Trợ lý XNK' });
        await question.fill('Tỷ giá hôm nay?');
        await main.getByRole('button', { name: 'Gửi' }).click();
        await expect(main.getByRole('alert')).toHaveText(message);
        await expect(question).toHaveValue('Tỷ giá hôm nay?');
        await expect(main.locator('.msg')).toHaveCount(0);
      });
    }
  });
});

test.describe('Chuông thông báo', () => {
  for (const role of INTERNAL_ROLES) {
    test(`${role}: thấy thông báo chưa đọc và đánh dấu tất cả đã đọc`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      await page.getByRole('button', { name: 'Thông báo, 1 chưa đọc' }).click();
      const panel = page.getByRole('dialog', { name: 'Thông báo' });
      await expect(panel.getByRole('listitem')).toHaveCount(1);
      await expect(panel).toContainText('Hóa đơn thương mại CI-0042 bị từ chối: thiếu chữ ký');
      const readAll = panel.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' });
      await readAll.click();
      await expect(readAll).toBeDisabled();
      await expect(panel.locator('.dot--unread')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();
    });
  }

  test('bấm thông báo thì đánh dấu đã đọc và mở chứng từ liên quan', async ({ page, vaoVai }) => {
    await vaoVai('NV_CHUNG_TU');
    await page.getByRole('button', { name: 'Thông báo, 1 chưa đọc' }).click();
    await page.getByRole('dialog', { name: 'Thông báo' }).getByRole('button', { name: /CI-0042/ }).click();
    await expect(page).toHaveURL(/\/documents\/50000000-0000-4000-8000-000000000042$/);
    await expect(page.getByRole('dialog', { name: 'Thông báo' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Thông báo', exact: true })).toBeVisible();
  });

  // FR-027: thông báo tới theo thời gian thực qua STOMP trên WebSocket.
  test('thông báo mới tới thì số đếm tăng ngay', async ({ page, vaoVai, giaLapApi }) => {
    await useHttpApi(page);
    const item = {
      id: '90000000-0000-4000-8000-0000000000aa',
      type: 'order.approved',
      title: 'Đơn hàng đã duyệt',
      body: 'Đơn DH-2026-0002 đã được duyệt',
      link: '/orders/50000000-0000-4000-8000-000000000002',
      createdAt: '2026-12-20T02:00:00Z',
      readAt: null,
    };
    await page.routeWebSocket(/\/api\/platform\/v1\/ws$/, (ws) => {
      ws.onMessage((data) => {
        const frame = String(data);
        if (frame.startsWith('CONNECT\n')) ws.send('CONNECTED\nversion:1.2\n\n\u0000');
        if (frame.startsWith('SUBSCRIBE\n')) ws.send(`MESSAGE\nsubscription:sub-notifications\n\n${JSON.stringify(item)}\u0000`);
      });
    });
    giaLapApi('GET', '/api/master/v1/branches', () => ({ json: BRANCHES }));
    // Máy chủ đã tính thông báo vừa tới vào danh sách chưa đọc.
    giaLapApi('GET', '/api/platform/v1/notifications', () => ({ json: { items: [item], unreadCount: 1, nextCursor: null } }));
    giaLapApi('GET', '/api/platform/v1/assistant/providers', () => ({ json: PROVIDERS }));
    await vaoVai('NV_KINH_DOANH', '/assistant');
    await page.getByRole('button', { name: 'Thông báo, 1 chưa đọc' }).click();
    await expect(page.getByRole('dialog', { name: 'Thông báo' }).getByRole('listitem')).toContainText('Đơn DH-2026-0002 đã được duyệt');
  });
});

test.describe('Chi nhánh làm việc', () => {
  for (const role of INTERNAL_ROLES) {
    const many = TWO_BRANCHES.includes(role);
    test(`${role}: ${many ? 'đổi được giữa hai chi nhánh' : 'một chi nhánh thì chỉ hiển thị, không có menu'}`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      const card = page.locator('xnk-branch-switcher .xnk-branch__card');
      await expect(card).toHaveAttribute('aria-label', `Chi nhánh làm việc: ${many ? 'Tất cả chi nhánh' : 'Hà Nội'}`);
      const button = page.getByRole('button', { name: /^Chi nhánh làm việc/ });
      if (!many) {
        await expect(button).toHaveCount(0);
        return;
      }
      await button.click();
      const list = page.getByRole('listbox', { name: 'Chi nhánh làm việc' });
      await expect(list.getByRole('option')).toHaveCount(3);
      await expect(list.getByRole('option', { selected: true })).toContainText('Tất cả chi nhánh');
      await list.getByRole('option', { name: /Hồ Chí Minh/ }).click();
      await expect(list).toHaveCount(0);
      await expect(button).toHaveAttribute('aria-label', 'Chi nhánh làm việc: TP. Hồ Chí Minh');
      await page.locator('xnk-dashboard-charts').getByRole('link', { name: 'Xem tất cả' }).first().click();
      await expect(page).not.toHaveURL(/:\d+\/$/);
      await expect(button).toHaveAttribute('aria-label', 'Chi nhánh làm việc: TP. Hồ Chí Minh');
    });
  }

  // US1 tình huống 3: đổi chi nhánh làm việc thì dữ liệu hiển thị theo chi nhánh vừa chọn.
  for (const role of rolesWith('shipment:read').filter((r) => TWO_BRANCHES.includes(r))) {
    test(`${role}: đổi chi nhánh thì danh sách lô hàng chỉ còn của chi nhánh đó`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      await page.getByRole('button', { name: /^Chi nhánh làm việc/ }).click();
      await page.getByRole('option', { name: /Hồ Chí Minh/ }).click();
      await nav(page).getByRole('link', { name: 'Lô hàng' }).click();
      await expect(page.getByRole('row').filter({ hasText: 'LH-2026-0002' })).toBeVisible();
      await expect(page.getByRole('row').filter({ hasText: 'LH-2026-0001' })).toHaveCount(0);
    });
  }

  test('đang mở danh sách mà đổi chi nhánh thì tải lại ngay, chọn tất cả thì hiện đủ', async ({ page, vaoVai }) => {
    await vaoVai('GIAM_DOC_XNK', '/shipments');
    const button = page.getByRole('button', { name: /^Chi nhánh làm việc/ });
    const links = page.getByRole('link', { name: 'Xem lô hàng' });
    await expect(links).toHaveCount(3);
    for (const [branch, count] of [['Hà Nội', 2], ['Hồ Chí Minh', 1], ['Tất cả chi nhánh', 3]] as const) {
      await button.click();
      await page.getByRole('option', { name: new RegExp(branch) }).click();
      await expect(links).toHaveCount(count);
    }
  });

  for (const [path, row] of [['/contracts', 'HD-2026-0001'], ['/orders', 'DH-2026-0001'], ['/documents', 'CT-'], ['/ledger', 'USD'], ['/inventory', 'Kho Hà Nội']] as const) {
    test(`${path} chỉ còn dữ liệu của chi nhánh đã chọn`, async ({ page, vaoVai }) => {
      await vaoVai('GIAM_DOC_XNK', path);
      const rows = page.getByRole('row').filter({ hasText: row });
      await expect(rows.first()).toBeVisible();
      await page.getByRole('button', { name: /^Chi nhánh làm việc/ }).click();
      await page.getByRole('option', { name: /Hồ Chí Minh/ }).click();
      await expect(rows).toHaveCount(0);
    });
  }

  test('không có chi nhánh trong phạm vi thì không hiện ô chọn', async ({ page, vaoVai }) => {
    await vaoVai('NV_KINH_DOANH', '/', { scopes: { branchIds: [], warehouseIds: [] } });
    await expect(page.locator('xnk-dashboard-charts')).toBeVisible();
    await expect(page.locator('xnk-branch-switcher')).toHaveCount(0);
  });
});

test.describe('Ngôn ngữ', () => {
  for (const role of INTERNAL_ROLES) {
    test(`${role}: đổi sang EN rồi về VI, lựa chọn được nhớ`, async ({ page, vaoVai }) => {
      await vaoVai(role);
      await page.getByRole('group', { name: 'Ngôn ngữ' }).getByRole('button', { name: 'EN' }).click();
      await expect(page.locator('h1')).toHaveText(`Hello, Kiểm thử ${role}`);
      await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Overview' })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await page.reload();
      await expect(page.locator('h1')).toHaveText(`Hello, Kiểm thử ${role}`);
      await page.getByRole('button', { name: 'VI', exact: true }).click();
      await expect(page.locator('h1')).toHaveText(`Xin chào, Kiểm thử ${role}`);
      await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    });
  }

  // FR-036: chọn EN thì không còn nhãn tiếng Việt. Bỏ qua dữ liệu (tên chi nhánh, nội dung lỗi báo cáo).
  const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;
  const DATA = /^(Branch(es)?: Hà Nội.*|Dữ liệu thuế thiếu biểu)$/;
  for (const { path, ready } of [
    { path: '/', ready: 'xnk-dashboard-charts a' },
    { path: '/reports', ready: 'tbody tr td' },
    { path: '/search', ready: '.scope__chip' },
    { path: '/assistant', ready: '.samples button' },
    { path: '/forbidden', ready: 'h1' },
  ]) {
    test(`${path} không còn nhãn tiếng Việt khi chọn EN`, async ({ page, vaoVai }) => {
      await page.addInitScript(() => localStorage.setItem('xnk.ui-locale', 'en'));
      await vaoVai('GIAM_DOC_XNK', path, { fullName: 'Test User' });
      const main = page.getByRole('main');
      await expect(main.locator(ready).first()).toBeVisible();
      const lines = (await main.innerText()).split('\n').map((l) => l.trim());
      expect(lines.filter((l) => VIETNAMESE.test(l) && !DATA.test(l))).toEqual([]);
    });
  }
});

test.describe('Trang không có quyền', () => {
  for (const role of INTERNAL_ROLES) {
    test(`${role}: bị chặn thì vẫn còn khung và quay về được tổng quan`, async ({ page, vaoVai }) => {
      await vaoVai(role, can(role, 'user:manage') ? '/orders' : '/security');
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { name: 'Bạn không có quyền xem màn hình này' })).toBeVisible();
      await expect(main).toContainText('hãy liên hệ quản trị viên để được cấp quyền');
      await expect(nav(page)).toBeVisible();
      await main.getByRole('link', { name: 'Về trang tổng quan' }).click();
      await expect(main.locator('h1')).toHaveText(`Xin chào, Kiểm thử ${role}`);
    });
  }
});
