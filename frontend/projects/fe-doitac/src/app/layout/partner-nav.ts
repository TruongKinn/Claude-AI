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
  { label: 'Overview', route: '/', group: 'My account', icon: 'home', permissions: [] },
  {
    label: 'Orders',
    route: '/orders',
    group: 'My account',
    icon: 'contract',
    permissions: [PARTNER_PERMISSIONS.orderRead],
  },
  {
    label: 'Documents',
    route: '/documents',
    group: 'My account',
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
