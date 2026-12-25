import { INTERNAL_ROLES, can, expect, rolesWith, test, type InternalRole } from '../ho-tro/kich-ban';

/** Biểu đồ và thẻ số của từng vai trò (FR-029); `can` lọc lại theo quyền như bảng quyền của backend. */
const CHARTS: Record<InternalRole, readonly string[]> = {
  GIAM_DOC_XNK: ['Đơn hàng theo trạng thái', 'Công nợ đến hạn', 'Lô hàng đang đi', 'Hợp đồng theo trạng thái', 'Chứng từ theo trạng thái'],
  NV_KINH_DOANH: ['Đơn hàng theo trạng thái', 'Hợp đồng theo trạng thái'],
  NV_CHUNG_TU: ['Chứng từ theo trạng thái'],
  LOGISTICS: ['Lô hàng đang đi'],
  THU_KHO: ['Lô hàng đang đi'],
  KE_TOAN: ['Công nợ đến hạn'],
  HAI_QUAN_XEM: ['Lô hàng đang đi', 'Chứng từ theo trạng thái'],
  QUAN_TRI: ['Tình trạng job định kỳ'],
};
const CARDS: Partial<Record<InternalRole, readonly string[]>> = {
  GIAM_DOC_XNK: ['Chứng từ chờ duyệt5'],
  NV_CHUNG_TU: ['Chứng từ nháp4', 'Chứng từ bị từ chối1', 'Chứng từ đang chờ duyệt5'],
};

const daysSince = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 86_400_000);
};

for (const role of INTERNAL_ROLES) {
  test.describe(`Tổng quan: ${role}`, () => {
    test('đúng bộ thẻ số và biểu đồ của vai trò', async ({ page, vaoVai }) => {
      await vaoVai(role);
      await expect(page.locator('h1')).toHaveText(`Xin chào, Kiểm thử ${role}`);
      const charts = page.locator('xnk-dashboard-charts');
      await expect(charts.getByRole('heading', { level: 2 })).toHaveText([...CHARTS[role]]);
      await expect(charts.getByRole('status')).toHaveCount(0);
      await expect(charts.getByRole('alert')).toHaveCount(0);
      await expect(page.locator('xnk-role-dashboard .grid > a.card')).toHaveText([...(CARDS[role] ?? [])]);
    });

    test('mọi liên kết trên tổng quan đều tới màn hình có quyền', async ({ page, vaoVai }) => {
      await vaoVai(role);
      await expect(page.locator('xnk-dashboard-charts').getByRole('link').first()).toBeVisible();
      const permission: Record<string, string> = {
        orders: 'order:read',
        contracts: 'contract:read',
        documents: 'document:read',
        shipments: 'shipment:read',
        ledger: 'finance:view',
        'scheduled-jobs': 'user:manage',
      };
      const hrefs = await page.locator('main a[href^="/"]').evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''));
      const screens = [...new Set(hrefs.map((h) => h.split(/[/?]/)[1]))];
      expect(screens.length).toBeGreaterThan(0);
      for (const screen of screens) {
        expect(permission[screen], `Đường dẫn lạ: /${screen}`).toBeDefined();
        expect(can(role, permission[screen]), `/${screen}`).toBe(true);
      }
    });

    test('hộp duyệt chỉ hiện mục được quyền duyệt', async ({ page, vaoVai }) => {
      await vaoVai(role);
      await expect(page.locator('xnk-dashboard-charts')).toBeVisible();
      await expect(page.getByRole('region', { name: 'Hợp đồng chờ duyệt' })).toHaveCount(can(role, 'contract:approve') ? 1 : 0);
      await expect(page.getByRole('region', { name: 'Đơn hàng chờ duyệt' })).toHaveCount(can(role, 'order:approve') ? 1 : 0);
    });

    test('cột phải có hồ sơ; thống kê đơn chỉ khi có order:read', async ({ page, vaoVai }) => {
      await vaoVai(role);
      const aside = page.locator('xnk-dashboard-aside');
      await expect(aside.getByRole('region', { name: 'Hồ sơ người dùng' })).toContainText(`Kiểm thử ${role}`);
      const orders = aside.getByRole('region', { name: 'Đơn hàng theo trạng thái' });
      if (can(role, 'order:read')) {
        await expect(orders.locator('.donut__value')).toHaveText('29');
        await expect(orders.getByRole('listitem').filter({ hasText: 'Chờ duyệt' })).toContainText('10.3%');
      } else {
        await expect(orders).toHaveCount(0);
      }
    });
  });
}

for (const role of rolesWith('contract:approve', 'order:approve')) {
  test.describe(`Hộp duyệt: ${role}`, () => {
    test('số tóm tắt, số ngày chờ và mục chờ lâu nhất', async ({ page, vaoVai }) => {
      await vaoVai(role);
      const contracts = page.getByRole('region', { name: 'Hợp đồng chờ duyệt' });
      const stat = (label: string) => contracts.locator('.stat').filter({ hasText: label }).locator('strong');
      await expect(stat('Đang chờ')).toHaveText('2');
      await expect(stat('Cần Giám đốc XNK')).toHaveText('1');
      await expect(stat('Chờ lâu nhất (ngày)')).toHaveText(String(daysSince('2026-12-10')));
      await expect(contracts.locator('.recent__row')).toHaveText([/HD-2026-0002\s*Shenzhen Lotus Trading/, /HD-2026-0004\s*Shenzhen Lotus Trading/]);
      await expect(contracts.getByText('HD-2026-0003')).toHaveCount(0);

      const orders = page.getByRole('region', { name: 'Đơn hàng chờ duyệt' });
      await expect(orders.locator('.recent__row')).toHaveCount(1);
      await expect(orders.locator('.stat').filter({ hasText: 'Tổng tiền' })).toContainText('2,400 USD');
      await expect(orders.locator('.stat').filter({ hasText: 'Chờ lâu nhất' }).locator('strong')).toHaveText(String(daysSince('2026-12-01')));
    });

    test('duyệt đơn từ hộp duyệt thì đơn rời khỏi hàng chờ', async ({ page, vaoVai }) => {
      await vaoVai(role);
      await page.getByRole('region', { name: 'Đơn hàng chờ duyệt' }).getByRole('link', { name: 'DH-2026-0002' }).click();
      await expect(page).toHaveURL(/\/orders\/50000000-/);
      await page.getByRole('button', { name: 'Duyệt', exact: true }).click();
      const dialog = page.getByRole('dialog').filter({ hasText: 'Duyệt đơn hàng này?' });
      await dialog.getByRole('button', { name: 'Duyệt', exact: true }).click();
      await expect(page.getByText('Đã duyệt đơn hàng.')).toBeVisible();
      await expect(dialog).toHaveCount(0);
      // Chi tiết đơn mở trong modal đè lên danh sách.
      await page.locator('.ant-modal').getByRole('button', { name: 'Close' }).click();
      await expect(page).toHaveURL(/\/orders$/);
      await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Tổng quan' }).click();
      await expect(page.getByText('Không có đơn hàng nào chờ duyệt.')).toBeVisible();
    });
  });
}

for (const role of rolesWith('finance:view')) {
  test(`Công nợ đến hạn: ${role} đổi giữa phải thu và phải trả`, async ({ page, vaoVai }) => {
    await vaoVai(role);
    const debt = page.getByRole('region', { name: 'Công nợ đến hạn' });
    await expect(debt.getByRole('link', { name: 'Quá hạn: 184,000,000 VND, 2 khoản' })).toBeVisible();
    await expect(debt.locator('.group__head')).toHaveText([/VND.*590,500,000/, /USD.*60,700/]);
    await debt.getByRole('button', { name: 'Phải trả' }).click();
    await expect(debt.getByRole('button', { name: 'Phải trả' })).toHaveAttribute('aria-pressed', 'true');
    await expect(debt.locator('.group__head')).toHaveText([/USD.*21,000/]);
    await debt.getByRole('link', { name: /^Đến hạn trong 7 ngày/ }).click();
    await expect(page).toHaveURL(/\/ledger\?kind=AP$/);
  });
}

for (const role of INTERNAL_ROLES.filter((r) => CHARTS[r].includes('Hợp đồng theo trạng thái'))) {
  test(`Biểu đồ: ${role} bấm một trạng thái thì mở danh sách đã lọc`, async ({ page, vaoVai }) => {
    await vaoVai(role);
    await page.locator('xnk-dashboard-charts').getByRole('link', { name: /^Chờ duyệt: 2 hợp đồng/ }).click();
    await expect(page).toHaveURL(/\/contracts\?status=PENDING_APPROVAL$/);
    await expect(page.getByRole('row').filter({ hasText: 'HD-2026-0002' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'HD-2026-0004' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'HD-2026-0001' })).toHaveCount(0);
    await expect(page.getByRole('row').filter({ hasText: 'HD-2026-0003' })).toHaveCount(0);
  });
}
