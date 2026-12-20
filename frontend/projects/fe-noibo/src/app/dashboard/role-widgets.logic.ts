import type { DashboardSummary } from '../platform/platform.api';

import { xnkT } from 'shared-ui';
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

/**
 * Danh mục thẻ số. Mỗi khóa counter là một trạng thái do GET /dashboards/summary trả về ("documents.<trạng thái>");
 * chỉ giữ thẻ có nguồn dữ liệu thật. Đơn hàng, hợp đồng, lô hàng và công nợ có biểu đồ riêng (dashboard-charts) lấy
 * từ service sở hữu dữ liệu nên không lặp lại thành thẻ số.
 */
export const WIDGETS: readonly DashboardWidget[] = [
  { id: 'approvals-documents', title: 'Chứng từ chờ duyệt', attention: true, counterKeys: ['documents.submitted', 'documents.pending_approval'], route: '/documents', permission: 'document:approve' },
  { id: 'documents-draft', title: 'Chứng từ nháp', counterKeys: ['documents.draft'], route: '/documents', permission: 'document:read' },
  { id: 'documents-rejected', title: 'Chứng từ bị từ chối', attention: true, counterKeys: ['documents.rejected'], route: '/documents', permission: 'document:read' },
  { id: 'documents-pending', title: 'Chứng từ đang chờ duyệt', counterKeys: ['documents.submitted', 'documents.pending_approval'], route: '/documents', permission: 'document:read' },
];

/** Thẻ số theo vai trò nội bộ (contracts/permissions.md). Vai trò không có trong bảng không thấy thẻ nào. */
export const ROLE_WIDGETS: Readonly<Record<string, readonly string[]>> = {
  GIAM_DOC_XNK: ['approvals-documents'],
  NV_CHUNG_TU: ['documents-draft', 'documents-rejected', 'documents-pending'],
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
