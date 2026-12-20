import type { NavItem } from 'shared-ui';
import type { PermissionCode } from './access/permission-codes';

/**
 * Menu chính. Mục có permissions chỉ hiện khi người dùng đủ mọi quyền (AppShell lọc theo AccessContextStore).
 * Quyền ở đây phải khớp với data.permissions của route tương ứng trong app.routes.ts (kiểm tra bằng nav.unit.spec.ts).
 */
export const NAV_ITEMS: readonly (NavItem & { permissions?: readonly PermissionCode[] })[] = [
  { label: 'Tổng quan', route: '/', group: 'Nghiệp vụ', icon: 'home', groupIcon: 'send' },
  { label: 'Chứng từ', route: '/chung-tu', group: 'Nghiệp vụ', icon: 'doc', permissions: ['document:read'] },
  { label: 'Hợp đồng', route: '/hop-dong', group: 'Nghiệp vụ', icon: 'contract', badge: 'MỚI', permissions: ['contract:read'] },
  { label: 'Đơn hàng', route: '/don-hang', group: 'Nghiệp vụ', icon: 'send', permissions: ['order:read'] },
  { label: 'Trợ lý XNK', route: '/tro-ly', group: 'Nghiệp vụ', icon: 'chart', permissions: ['report:view'] },
  { label: 'Lô hàng', route: '/lo-hang', group: 'Nghiệp vụ', icon: 'ship', permissions: ['shipment:read'] },
  { label: 'Tồn kho', route: '/ton-kho', group: 'Nghiệp vụ', icon: 'box', permissions: ['stock:read'] },
  { label: 'Công nợ', route: '/cong-no', group: 'Quản lý', icon: 'wallet', groupIcon: 'chart', permissions: ['finance:view'] },
  { label: 'Báo cáo', route: '/bao-cao', group: 'Quản lý', icon: 'chart', permissions: ['report:view'] },
  { label: 'Đối tác', route: '/doi-tac', group: 'Danh mục', icon: 'user', groupIcon: 'tag', permissions: ['partner:read'] },
  { label: 'Chi nhánh', route: '/chi-nhanh', group: 'Danh mục', icon: 'globe', permissions: ['partner:read'] },
  { label: 'Sản phẩm', route: '/san-pham', group: 'Danh mục', icon: 'box', permissions: ['product:read'] },
  { label: 'Mã HS và biểu thuế', route: '/ma-hs', group: 'Danh mục', icon: 'hash', permissions: ['tax:read'] },
  { label: 'Tỷ giá', route: '/ty-gia', group: 'Danh mục', icon: 'rate', permissions: ['finance:view'] },
  { label: 'Người dùng', route: '/nguoi-dung', group: 'Quản trị', icon: 'user', groupIcon: 'shield', permissions: ['user:read'] },
  { label: 'Job định kỳ', route: '/job-dinh-ky', group: 'Quản trị', icon: 'clock', permissions: ['user:manage'] },
  { label: 'Bảo mật đăng nhập', route: '/bao-mat', group: 'Quản trị', icon: 'user', permissions: ['user:manage'] },
  { label: 'Mã hóa dữ liệu', route: '/ma-hoa', group: 'Quản trị', icon: 'shield', permissions: ['user:manage'] },
  { label: 'API common', route: '/api-common', group: 'Quản trị', icon: 'shield', permissions: ['user:manage'] },
  { label: 'Tài liệu hệ thống', route: '/tai-lieu', group: 'Quản trị', icon: 'doc', permissions: ['user:manage'] },
];
