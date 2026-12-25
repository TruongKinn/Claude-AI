import type { Page } from '@playwright/test';
import { INTERNAL_ROLES, expect, test, type CurrentUser, type Role } from '../ho-tro/kich-ban';

/** Đối tác thứ hai và mã đơn trong dữ liệu mẫu (fixture-partner.api.ts). */
const PARTNER_B = '10000000-0000-4000-8000-00000000000b';
const ORDER_A = '50000000-0000-4000-8000-0000000000a1';
const ORDER_B = '50000000-0000-4000-8000-0000000000b1';

const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;

/** Chọn sẵn tiếng Anh như khi bấm EN; ngôn ngữ mặc định được kiểm ở test riêng. */
const useEnglish = (page: Page) => page.addInitScript(() => localStorage.setItem('xnk.ui-locale', 'en'));

/** Ghi lại địa chỉ mà trang mở ở tab mới thay vì mở thật. */
const recordOpenedUrls = (page: Page) =>
  page.addInitScript(() => {
    const opened: string[] = [];
    Object.assign(window, { openedUrls: opened });
    window.open = (url) => {
      opened.push(String(url));
      return null;
    };
  });
const openedUrls = (page: Page) => page.evaluate(() => (window as unknown as { openedUrls: string[] }).openedUrls);

const row = (page: Page, no: string) => page.getByRole('row').filter({ hasText: no });

async function chooseStatus(page: Page, id: string, label: string): Promise<void> {
  await page.locator(`nz-select#${id}`).click();
  await page.locator(`.ant-select-item-option[title="${label}"]`).click();
}

test.describe('Cổng đối tác: ngôn ngữ', () => {
  // FR-024 và tasks.md T011: cổng đối tác dùng tiếng Anh, mặc định en.
  test('lần đầu vào cổng thì giao diện là tiếng Anh', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('h1')).toHaveText(/^Hello/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  for (const { path, ready } of [
    { path: '/', ready: 'DH-2026-0124' },
    { path: '/orders', ready: 'DH-2026-0101' },
    { path: `/orders/${ORDER_A}`, ready: 'SP-001' },
    { path: '/documents', ready: 'CT-2026-0412' },
  ]) {
    test(`${path} không còn chữ tiếng Việt khi chọn EN`, async ({ page, vaoVai }) => {
      await useEnglish(page);
      await vaoVai('DOI_TAC', path, { fullName: 'Lotus Trading' });
      await expect(page.getByRole('cell', { name: ready }).first()).toBeVisible();
      const texts = await page.locator('main, .ant-modal').allInnerTexts();
      const lines = texts.join('\n').split('\n').map((l) => l.trim());
      // "Sau", "STT" và "trang" là tiếng Việt không dấu.
      expect(lines.filter((l) => VIETNAMESE.test(l) || /\b(Sau|STT|trang)\b/.test(l))).toEqual([]);
    });
  }

  test('mục Chứng từ trên menu và tiêu đề trang dịch là "Documents"', async ({ page, vaoVai }) => {
    await useEnglish(page);
    await vaoVai('DOI_TAC', '/documents');
    await expect(page.locator('h1')).toBeVisible();
    await expect.soft(page.locator('a.xnk-shell__link[href="/documents"]')).toHaveText('Documents');
    await expect.soft(page.locator('h1')).toHaveText('Documents');
  });

  test('tiêu đề trình duyệt cũng là tiếng Anh', async ({ page, vaoVai }) => {
    await useEnglish(page);
    await vaoVai('DOI_TAC', '/orders');
    await expect(page.getByRole('heading', { name: 'Orders', level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(/Orders/);
  });
});

test.describe('Cổng đối tác: vai trò DOI_TAC', () => {
  test.beforeEach(({ page }) => useEnglish(page));

  test('menu chỉ có tổng quan, đơn hàng, chứng từ', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC');
    const links = page.getByRole('navigation', { name: 'Main navigation' }).locator('a.xnk-shell__link');
    await expect(links).toHaveCount(3);
    expect(await links.evaluateAll((items) => items.map((a) => a.getAttribute('href')))).toEqual(['/', '/orders', '/documents']);
  });

  // FR-005: thao tác không có quyền phải ẩn hoặc khóa. DOI_TAC không có report:view.
  test('nút tìm kiếm nội bộ bị ẩn hoặc khóa', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('button[data-xnk-action="search"]:enabled:visible')).toHaveCount(0);
  });

  test('tổng quan chỉ cộng số liệu của chính đối tác', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC');
    const stat = (label: string | RegExp) => page.locator('.stat').filter({ has: page.locator('.stat__label', { hasText: label }) });
    await expect(stat('Total orders').locator('.stat__value')).toHaveText('3');
    await expect(stat('Orders in progress').locator('.stat__value')).toHaveText('3');
    await expect(stat('Total order value').locator('.stat__value')).toHaveText('USD 332,570.00');
    await expect(stat(/^Documents?$/).locator('.stat__value')).toHaveText('2');
    await expect(stat(/^Documents?$/)).toContainText('2 files ready to download');

    const recent = page.getByRole('region', { name: 'Recent orders' }).locator('tbody tr td:first-child');
    await expect(recent).toHaveText(['DH-2026-0124', 'DH-2026-0118', 'DH-2026-0101']);
    await expect(page.getByText('DH-2026-0190')).toHaveCount(0);
    await expect(page.getByText('CT-2026-0500')).toHaveCount(0);
  });

  test('danh sách đơn chỉ có đơn của mình và chỉ để xem', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/orders');
    await expect(page.locator('tbody tr td:first-child')).toHaveText(['DH-2026-0101', 'DH-2026-0118', 'DH-2026-0124']);
    await expect(row(page, 'DH-2026-0118')).toContainText('Export');
    await expect(row(page, 'DH-2026-0118')).toContainText('01/12/2026');
    await expect(row(page, 'DH-2026-0118')).toContainText('USD 92,150.00');
    // Mỗi dòng chỉ có một thao tác là xem chi tiết.
    await expect(page.locator('tbody').getByRole('button')).toHaveCount(0);
    await expect(page.locator('tbody').getByRole('link')).toHaveCount(3);
    await expect(page.locator('tbody').getByRole('link', { name: 'View order details' })).toHaveCount(3);
  });

  test('lọc đơn theo trạng thái, kể cả khi không có kết quả', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/orders');
    await chooseStatus(page, 'order-status', 'Approved');
    await expect(page.locator('tbody tr td:first-child')).toHaveText(['DH-2026-0118']);
    await chooseStatus(page, 'order-status', 'Cancelled');
    await expect(page.getByText('No orders in this status')).toBeVisible();
    await chooseStatus(page, 'order-status', 'All statuses');
    await expect(row(page, 'DH-2026-')).toHaveCount(3);
  });

  test('mở chi tiết đơn từ danh sách rồi đóng lại', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/orders');
    await row(page, 'DH-2026-0101').getByRole('link', { name: 'View order details' }).click();
    const dialog = page.locator('.ant-modal');
    await expect(dialog.locator('.no')).toHaveText('DH-2026-0101');
    await expect(dialog).toContainText('In progress');
    await expect(dialog).toContainText('USD 186,400.00');
    await expect(dialog.getByRole('row').filter({ hasText: 'SP-001' })).toContainText('144,000.00');
    await expect(dialog.getByRole('row').filter({ hasText: 'SP-002' })).toContainText('42,000.00');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page).toHaveURL(/\/orders$/);
    await expect(dialog).toHaveCount(0);
  });

  // US6 tình huống 2: không tiết lộ đơn của đối tác khác có tồn tại hay không.
  for (const [name, id] of [
    ['đơn của đối tác khác', ORDER_B],
    ['đơn không tồn tại', '50000000-0000-4000-8000-00000000ffff'],
  ]) {
    test(`mở ${name}: cùng một thông báo không tìm thấy`, async ({ page, vaoVai }) => {
      await vaoVai('DOI_TAC', `/orders/${id}`);
      const dialog = page.locator('.ant-modal');
      await expect(dialog).toContainText('Order not found');
      await expect(dialog).toContainText("This order is not in your company's list.");
      await expect(page.getByText('DH-2026-0190')).toHaveCount(0);
      await expect(page.getByText('310,780')).toHaveCount(0);
    });
  }

  test('đối tác B chỉ thấy đơn và chứng từ của B', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/orders', { partnerId: PARTNER_B });
    await expect(page.locator('tbody tr td:first-child')).toHaveText(['DH-2026-0190']);
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: /^Documents?$/ }).click();
    await expect(page.locator('tbody tr td:first-child')).toHaveText(['CT-2026-0500']);
  });

  test('chỉ tệp đã quét sạch mới có nút tải', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/documents');
    await expect(page.locator('tbody tr td:first-child')).toHaveText(['CT-2026-0412', 'CT-2026-0411']);
    const file = (name: string) => page.locator('xnk-partner-document-download').filter({ hasText: name });
    const download = { name: 'Download file' };
    await expect(file('commercial-invoice-lot18.pdf').getByRole('button', download)).toBeVisible();
    await expect(file('packing-list-lot17.pdf').getByRole('button', download)).toBeVisible();
    await expect(file('packing-list-lot18.pdf')).toContainText('Checking file');
    await expect(file('packing-list-lot18.pdf').getByRole('button')).toHaveCount(0);
    await expect(file('unknown-attachment.xlsx')).toContainText('Cannot download');
    await expect(file('unknown-attachment.xlsx').getByRole('button')).toHaveCount(0);
  });

  test('bấm tải thì mở đúng địa chỉ của tệp đó', async ({ page, vaoVai }) => {
    await recordOpenedUrls(page);
    await vaoVai('DOI_TAC', '/documents');
    await page
      .locator('xnk-partner-document-download')
      .filter({ hasText: 'packing-list-lot17.pdf' })
      .getByRole('button', { name: 'Download file' })
      .click();
    await expect.poll(() => openedUrls(page)).toEqual(['https://files.invalid/fixture/70000000-0000-4000-8000-0000000000a3']);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('không có quyền document:download thì không có nút tải', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/documents', { permissions: ['order:read', 'document:read'] });
    await expect(page.getByText('commercial-invoice-lot18.pdf')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download file' })).toHaveCount(0);
  });

  test('lọc chứng từ theo trạng thái', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/documents');
    await chooseStatus(page, 'document-status', 'Approved');
    await expect(page.locator('tbody tr td:first-child')).toHaveText(['CT-2026-0411']);
    await chooseStatus(page, 'document-status', 'Rejected');
    await expect(page.getByText('No documents in this status')).toBeVisible();
    await chooseStatus(page, 'document-status', 'All statuses');
    await expect(row(page, 'CT-2026-')).toHaveCount(2);
  });

  test('từ chứng từ mở được đơn hàng liên quan', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/documents');
    await expect(row(page, 'CT-2026-0412')).toContainText('DH-2026-0101');
    await row(page, 'CT-2026-0412').getByRole('link', { name: 'View related order' }).click();
    await expect(page.locator('.ant-modal .no')).toHaveText('DH-2026-0101');
  });

  // US6 tình huống 4: đường dẫn nội bộ không mở được gì trong cổng đối tác.
  for (const path of ['/contracts', '/ledger', '/users', '/reports', '/orders/new', '/documents/new']) {
    test(`${path} không mở ra chức năng nội bộ`, async ({ page, vaoVai }) => {
      await vaoVai('DOI_TAC', path);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('h1')).toHaveText(/^(Hello|Orders)/);
      await expect(page.locator('main form')).toHaveCount(0);
    });
  }
});

test.describe('Cổng đối tác: tài khoản không hợp lệ', () => {
  test.beforeEach(({ page }) => useEnglish(page));

  /** vaoVai đặt khóa phiên theo realm; ở đây cần phiên của fe-doitac cho tài khoản nội bộ. */
  async function enterPortal(
    page: Page,
    vaoVai: (role: Role, path?: string, override?: Partial<CurrentUser>) => Promise<void>,
    role: Role,
    path: string,
    override: Partial<CurrentUser>,
  ): Promise<void> {
    await page.addInitScript(() =>
      sessionStorage.setItem(
        'xnk.dev-session.fe-doitac',
        JSON.stringify({ accessToken: 'token-gia-lap', expiresAt: Date.now() + 3_600_000 }),
      ),
    );
    await vaoVai(role, path, override);
  }

  for (const role of INTERNAL_ROLES) {
    test(`tài khoản nội bộ ${role} bị đưa tới trang không có quyền`, async ({ page, vaoVai }) => {
      await enterPortal(page, vaoVai, role, '/orders', { realm: 'INTERNAL' });
      await expect(page).toHaveURL(/\/forbidden$/);
      await expect(page.getByRole('heading', { name: 'You do not have access' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0);
      await expect(page.getByText(/DH-2026-/)).toHaveCount(0);
    });
  }

  test('tài khoản đối tác chưa gắn mã đối tác cũng bị chặn', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/documents', { partnerId: null });
    await expect(page).toHaveURL(/\/forbidden$/);
  });

  test('thiếu quyền document:read thì ẩn menu và chặn màn hình chứng từ', async ({ page, vaoVai }) => {
    await vaoVai('DOI_TAC', '/', { permissions: ['order:read'] });
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(nav.getByRole('link', { name: 'Orders' })).toBeVisible();
    await expect(nav.getByRole('link', { name: /^Documents?$/ })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Recent documents' })).toHaveCount(0);
    await page.goto('/documents');
    await expect(page).toHaveURL(/\/forbidden$/);
  });

  test('chưa đăng nhập ở localhost thì hiện trang nhắc, giữ đường dẫn muốn mở', async ({ page }) => {
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/local-notice\?returnTo=%2Forders$/);
    await expect(page.getByRole('heading', { name: 'Partner portal sign-in only works through doitac.localhost' })).toBeVisible();
    await expect(page.getByRole('link', { name: /https:\/\/doitac\.localhost/ })).toHaveAttribute('href', 'https://doitac.localhost');
    await expect(page.getByText(/DH-2026-/)).toHaveCount(0);
  });

  test('bấm thử đăng nhập thì sang đúng realm đối tác, giao diện tiếng Anh', async ({ page }) => {
    await page.route(/^http:\/\/auth\.localhost/, (route) => {
      const url = new URL(route.request().url());
      if (!url.pathname.endsWith('/.well-known/openid-configuration')) {
        return route.fulfill({ contentType: 'text/html', body: '<h1>Keycloak</h1>' });
      }
      const issuer = url.href.replace('/.well-known/openid-configuration', '');
      const endpoint = `${issuer}/protocol/openid-connect`;
      return route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: { issuer, authorization_endpoint: `${endpoint}/auth`, token_endpoint: `${endpoint}/token`, end_session_endpoint: `${endpoint}/logout` },
      });
    });
    await page.goto('/orders');
    await page.getByRole('button', { name: 'Try signing in here anyway' }).click();
    await expect(page.getByRole('heading', { name: 'Keycloak' })).toBeVisible();
    const url = new URL(page.url());
    expect(url.pathname).toContain('/realms/xnk-partner/');
    expect(url.searchParams.get('client_id')).toBe('fe-doitac');
    expect(url.searchParams.get('ui_locales')).toBe('en');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  });
});
