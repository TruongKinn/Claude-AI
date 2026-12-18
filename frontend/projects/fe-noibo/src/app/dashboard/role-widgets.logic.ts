import type { DashboardSummary } from '../platform/platform.api';

export interface DashboardWidget {
  id: string;
  title: string;
  /** Các khóa counter của /dashboards/summary mà widget cộng lại. */
  counterKeys: readonly string[];
  /** Màn hình mở khi bấm vào widget. */
  route: string;
  /** Quyền tối thiểu để thấy widget (lớp giao diện; backend vẫn kiểm tra). */
  permission: string;
  /** Mục cần xử lý ngay (chờ duyệt, từ chối, quá hạn): tô màu hổ phách. */
  attention?: boolean;
}

/** Danh mục widget. Mỗi vai trò chỉ thấy tập con theo ROLE_WIDGETS. */
export const WIDGETS: readonly DashboardWidget[] = [
  { id: 'approvals-contracts', title: $localize`Hợp đồng chờ duyệt`, attention: true, counterKeys: ['contracts.pending_approval'], route: '/hop-dong', permission: 'contract:approve' },
  { id: 'approvals-orders', title: $localize`Đơn hàng chờ duyệt`, attention: true, counterKeys: ['orders.pending_approval'], route: '/don-hang', permission: 'order:approve' },
  { id: 'approvals-documents', title: $localize`Chứng từ chờ duyệt`, attention: true, counterKeys: ['documents.pending_approval'], route: '/chung-tu', permission: 'document:approve' },
  { id: 'orders-open', title: $localize`Đơn hàng đang mở`, counterKeys: ['orders.open'], route: '/don-hang', permission: 'order:read' },
  { id: 'documents-draft', title: $localize`Chứng từ nháp`, counterKeys: ['documents.draft'], route: '/chung-tu', permission: 'document:read' },
  { id: 'documents-rejected', title: $localize`Chứng từ bị từ chối`, attention: true, counterKeys: ['documents.rejected'], route: '/chung-tu', permission: 'document:read' },
  { id: 'documents-pending', title: $localize`Chứng từ đang chờ duyệt`, counterKeys: ['documents.pending_approval'], route: '/chung-tu', permission: 'document:read' },
  { id: 'shipments-transit', title: $localize`Lô hàng đang vận chuyển`, counterKeys: ['shipments.in_transit'], route: '/lo-hang', permission: 'shipment:read' },
  { id: 'stock-low', title: $localize`Hàng tồn dưới mức`, attention: true, counterKeys: ['stock.low'], route: '/ton-kho', permission: 'stock:read' },
  { id: 'receivables-overdue', title: $localize`Công nợ phải thu quá hạn`, attention: true, counterKeys: ['receivables.overdue'], route: '/cong-no', permission: 'finance:view' },
  { id: 'payables-due-soon', title: $localize`Phải trả sắp đến hạn`, attention: true, counterKeys: ['payables.due_soon'], route: '/cong-no', permission: 'finance:view' },
  { id: 'rates-missing', title: $localize`Tỷ giá chưa cập nhật hôm nay`, attention: true, counterKeys: ['rates.missing_today'], route: '/ty-gia', permission: 'finance:view' },
];

/** Widget theo vai trò nội bộ (contracts/permissions.md). Vai trò không có trong bảng không thấy widget nào. */
export const ROLE_WIDGETS: Readonly<Record<string, readonly string[]>> = {
  GIAM_DOC_XNK: ['approvals-contracts', 'approvals-orders', 'approvals-documents', 'shipments-transit', 'receivables-overdue'],
  NV_KINH_DOANH: ['orders-open', 'approvals-contracts', 'shipments-transit'],
  NV_CHUNG_TU: ['documents-draft', 'documents-rejected', 'documents-pending'],
  LOGISTICS: ['shipments-transit'],
  THU_KHO: ['stock-low', 'shipments-transit'],
  KE_TOAN: ['receivables-overdue', 'payables-due-soon', 'rates-missing'],
  HAI_QUAN_XEM: ['shipments-transit'],
};

/**
 * Widget của người dùng: hợp các widget theo mọi vai trò được gán (giữ thứ tự), rồi lọc theo quyền.
 * Người dùng không có vai trò nào trong bảng nhận danh sách rỗng.
 */
export function dashboardWidgetsFor(roles: readonly string[], permissions: readonly string[]): DashboardWidget[] {
  const granted = new Set(permissions);
  const ids = new Set<string>();
  for (const role of roles) {
    for (const id of ROLE_WIDGETS[role] ?? []) ids.add(id);
  }
  return [...ids]
    .map((id) => WIDGETS.find((w) => w.id === id))
    .filter((w): w is DashboardWidget => !!w && granted.has(w.permission));
}

/** Giá trị widget: tổng các counter khớp. Không có counter nào trong phản hồi thì trả về null (hiện "—"). */
export function widgetValue(widget: DashboardWidget, summary: Pick<DashboardSummary, 'counters'>): number | null {
  const found = (summary.counters ?? []).filter((c) => widget.counterKeys.includes(c.key));
  if (!found.length) return null;
  return found.reduce((sum, c) => sum + c.value, 0);
}
