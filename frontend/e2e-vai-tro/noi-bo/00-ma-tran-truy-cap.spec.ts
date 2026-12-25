import { INTERNAL_ROLES, can, expect, test } from '../ho-tro/kich-ban';

/** Mọi màn hình chính x mọi vai trò nội bộ: có quyền thì có menu và mở được, thiếu quyền thì ẩn menu và bị chặn. */
const SCREENS = [
  { label: 'Chứng từ', path: '/documents', permission: 'document:read' },
  { label: 'Hợp đồng', path: '/contracts', permission: 'contract:read' },
  { label: 'Đơn hàng', path: '/orders', permission: 'order:read' },
  { label: 'Trợ lý XNK', path: '/assistant', permission: 'report:view' },
  { label: 'Lô hàng', path: '/shipments', permission: 'shipment:read' },
  { label: 'Tồn kho', path: '/inventory', permission: 'stock:read' },
  { label: 'Công nợ', path: '/ledger', permission: 'finance:view' },
  { label: 'Báo cáo', path: '/reports', permission: 'report:view' },
  { label: 'AI tự duyệt đơn', path: '/ai-approval', permission: 'ai_approval:read' },
  { label: 'Đối tác', path: '/partners', permission: 'partner:read' },
  { label: 'Chi nhánh', path: '/branches', permission: 'partner:read' },
  { label: 'Sản phẩm', path: '/products', permission: 'product:read' },
  { label: 'Mã HS và biểu thuế', path: '/hs-codes', permission: 'tax:read' },
  { label: 'Tỷ giá', path: '/exchange-rates', permission: 'finance:view' },
  { label: 'Người dùng', path: '/users', permission: 'user:read' },
  { label: 'Job định kỳ', path: '/scheduled-jobs', permission: 'user:manage' },
  { label: 'Bảo mật đăng nhập', path: '/security', permission: 'user:manage' },
  { label: 'Mã hóa dữ liệu', path: '/encryption', permission: 'user:manage' },
  { label: 'API common', path: '/api-common', permission: 'user:manage' },
  { label: 'Tài liệu hệ thống', path: '/help', permission: 'user:manage' },
];

/** Màn hình con và biểu mẫu: chỉ có đường dẫn, không có mục menu. */
const SUB_SCREENS = [
  { path: '/search', permission: 'report:view' },
  { path: '/contracts/new', permission: 'contract:create' },
  { path: '/contracts/x/edit', permission: 'contract:update' },
  { path: '/orders/new', permission: 'order:create' },
  { path: '/orders/import', permission: 'order:import' },
  { path: '/orders/x/edit', permission: 'order:update' },
  { path: '/documents/new', permission: 'document:create' },
  { path: '/documents/x/edit', permission: 'document:update' },
  { path: '/shipments/new', permission: 'shipment:manage' },
  { path: '/inventory/stock-movements', permission: 'stock:move' },
  { path: '/ledger/payments', permission: 'payment:record' },
  { path: '/ledger/reconciliation', permission: 'payment:record' },
  { path: '/exchange-rates/new', permission: 'rate:manage' },
  { path: '/exchange-rates/import-csv', permission: 'rate:manage' },
  { path: '/hs-codes/new', permission: 'tax:manage' },
  { path: '/partners/new', permission: 'partner:manage' },
  { path: '/branches/new', permission: 'branch:manage' },
  { path: '/products/new', permission: 'product:manage' },
  { path: '/users/new', permission: 'user:manage' },
];

const FORBIDDEN = 'Bạn không có quyền xem màn hình này';

for (const role of INTERNAL_ROLES) {
  test.describe(`Ma trận truy cập: ${role}`, () => {
    test.beforeEach(({ giaLapApi }) => {
      // Ở đây chỉ kiểm có vào được màn hình hay không; nội dung các màn hình quản trị do test riêng kiểm.
      giaLapApi('GET', /^\/api\/.+\/(keys|fields|clients|endpoints|logs|logs\/summary|schema)$/, () => ({ json: [] }));
      giaLapApi('GET', /otp/, () => ({ json: { realms: [] } }));
    });

    test('menu chỉ hiện đúng các mục có quyền', async ({ page, vaoVai }) => {
      await vaoVai(role);
      const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
      await expect(nav.getByRole('link', { name: 'Tổng quan' })).toBeVisible();
      for (const screen of SCREENS) {
        await expect
          .soft(nav.locator(`a[href="${screen.path}"]`), screen.label)
          .toHaveCount(can(role, screen.permission) ? 1 : 0);
      }
    });

    for (const { path, permission } of [...SCREENS, ...SUB_SCREENS]) {
      const allowed = can(role, permission);
      test(`${path} ${allowed ? 'mở được' : 'bị chặn'}`, async ({ page, vaoVai }) => {
        await vaoVai(role, path);
        const forbidden = page.getByRole('heading', { name: FORBIDDEN });
        if (allowed) {
          await expect(page.locator('h1').first()).toBeVisible();
          await expect(forbidden).toHaveCount(0);
          expect(new URL(page.url()).pathname).toBe(path);
        } else {
          await expect(forbidden).toBeVisible();
          await expect(page).toHaveURL(/\/forbidden$/);
        }
      });
    }
  });
}
