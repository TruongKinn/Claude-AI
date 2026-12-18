import type { ReportJob, ReportJobStatus, ReportJobType } from '../platform/platform.api';

export const REPORT_TYPES: readonly ReportJobType[] = ['ORDERS', 'DOCUMENTS', 'SHIPMENTS', 'STOCK', 'RECEIVABLES_PAYABLES', 'TAX'];

/**
 * Trạng thái tải báo cáo theo status của job và quyền report:export.
 * - ready: job DONE và người dùng có quyền xuất (URL ký trước được cấp khi bấm tải).
 * - waiting: job QUEUED hoặc RUNNING: chưa có tệp, trang tự cập nhật.
 * - unavailable: job FAILED: không có tệp để tải.
 * - forbidden: job DONE nhưng không có quyền xuất.
 */
export type DownloadState = 'ready' | 'waiting' | 'unavailable' | 'forbidden';

export function downloadState(status: ReportJobStatus, canExport: boolean): DownloadState {
  switch (status) {
    case 'DONE':
      return canExport ? 'ready' : 'forbidden';
    case 'QUEUED':
    case 'RUNNING':
      return 'waiting';
    case 'FAILED':
      return 'unavailable';
  }
}

export function canDownloadReport(job: Pick<ReportJob, 'status'>, canExport: boolean): boolean {
  return downloadState(job.status, canExport) === 'ready';
}

/** Job còn đang chạy thì trang cần tải lại danh sách định kỳ. */
export function isReportActive(status: ReportJobStatus): boolean {
  return status === 'QUEUED' || status === 'RUNNING';
}

export function reportTypeLabel(type: string): string {
  switch (type) {
    case 'ORDERS':
      return $localize`Đơn hàng`;
    case 'DOCUMENTS':
      return $localize`Chứng từ`;
    case 'SHIPMENTS':
      return $localize`Lô hàng`;
    case 'STOCK':
      return $localize`Tồn kho`;
    case 'RECEIVABLES_PAYABLES':
      return $localize`Công nợ phải thu, phải trả`;
    case 'TAX':
      return $localize`Thuế và thông quan`;
    default:
      return type;
  }
}

export function reportStatusLabel(status: ReportJobStatus): string {
  switch (status) {
    case 'QUEUED':
      return $localize`Đang chờ`;
    case 'RUNNING':
      return $localize`Đang xử lý`;
    case 'DONE':
      return $localize`Sẵn sàng`;
    case 'FAILED':
      return $localize`Thất bại`;
  }
}

export function reportStatusTone(status: ReportJobStatus): 'pending' | 'approved' | 'rejected' {
  switch (status) {
    case 'DONE':
      return 'approved';
    case 'FAILED':
      return 'rejected';
    default:
      return 'pending';
  }
}

/** Thông báo lỗi khi yêu cầu báo cáo. 429: đã đạt giới hạn số job đồng thời của người dùng. */
export function reportRequestMessage(httpStatus: number | undefined): string {
  if (httpStatus === 429) {
    return $localize`Bạn đã có đủ số báo cáo đang xử lý. Chờ một báo cáo xong rồi yêu cầu tiếp.`;
  }
  if (httpStatus === 403) {
    return $localize`Bạn không có quyền xuất báo cáo.`;
  }
  return $localize`Không gửi được yêu cầu báo cáo. Thử lại sau.`;
}

/** Khoảng ngày hợp lệ: nếu có cả hai đầu thì ngày bắt đầu không được sau ngày kết thúc. */
export function isValidDateRange(from: string, to: string): boolean {
  if (!from || !to) return true;
  return from <= to;
}
