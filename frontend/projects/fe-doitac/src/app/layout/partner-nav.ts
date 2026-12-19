import type { CurrentUser, NavItem } from 'shared-ui';
import { isPartnerUser, PARTNER_PERMISSIONS } from '../access/partner-access';

interface PartnerNavEntry extends NavItem {
  /** Phải đủ mọi quyền này thì mục mới hiện. Rỗng: luôn hiện cho đối tác. */
  permissions: readonly string[];
}

/**
 * Menu cổng đối tác. Chỉ có màn hình đối tác được dùng; không có quản trị, danh mục, duyệt hay công nợ nội bộ.
 * Route khai báo trong app.routes.ts, không thêm mục nào ở đây mà thiếu route tương ứng.
 */
export const PARTNER_NAV_ENTRIES: readonly PartnerNavEntry[] = [
  { label: 'Tổng quan', route: '/', group: 'Tài khoản của tôi', icon: 'home', groupIcon: 'user', permissions: [] },
  {
    label: 'Đơn hàng',
    route: '/orders',
    group: 'Tài khoản của tôi',
    icon: 'contract',
    permissions: [PARTNER_PERMISSIONS.orderRead],
  },
  {
    label: 'Chứng từ',
    route: '/documents',
    group: 'Tài khoản của tôi',
    icon: 'doc',
    permissions: [PARTNER_PERMISSIONS.documentRead],
  },
];

/** Mục menu cho người dùng hiện tại. Tài khoản không phải đối tác không thấy mục nào. */
export function partnerNavFor(user: CurrentUser | null): NavItem[] {
  if (!isPartnerUser(user)) {
    return [];
  }
  const granted = new Set(user.permissions);
  return PARTNER_NAV_ENTRIES.filter((entry) => entry.permissions.every((p) => granted.has(p))).map(
    ({ permissions: _permissions, ...item }) => item,
  );
}
