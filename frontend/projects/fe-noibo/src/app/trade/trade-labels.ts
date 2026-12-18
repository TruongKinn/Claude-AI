import type { ContractStatus, Direction, OrderStatus } from './models';
import { serverValidationDetail } from 'shared-ui';

export type TradeTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

/** Nhãn trạng thái hợp đồng. Chữ luôn đi kèm màu (xem _theme.scss). */
export function contractStatusLabel(status: ContractStatus): string {
  switch (status) {
    case 'DRAFT':
      return $localize`Nháp`;
    case 'PENDING_APPROVAL':
      return $localize`Chờ duyệt`;
    case 'APPROVED':
      return $localize`Đã duyệt`;
    case 'REJECTED':
      return $localize`Bị từ chối`;
    case 'CANCELLED':
      return $localize`Đã hủy`;
    case 'CLOSED':
      return $localize`Đã đóng`;
  }
}

export function contractStatusTone(status: ContractStatus): TradeTone {
  switch (status) {
    case 'PENDING_APPROVAL':
      return 'pending';
    case 'APPROVED':
    case 'CLOSED':
      return 'approved';
    case 'REJECTED':
      return 'rejected';
    default:
      return 'cancelled';
  }
}

export function orderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'DRAFT':
      return $localize`Nháp`;
    case 'SUBMITTED':
      return $localize`Chờ duyệt`;
    case 'APPROVED':
      return $localize`Đã duyệt`;
    case 'REJECTED':
      return $localize`Bị từ chối`;
    case 'IN_FULFILLMENT':
      return $localize`Đang thực hiện`;
    case 'COMPLETED':
      return $localize`Hoàn tất`;
    case 'CANCELLED':
      return $localize`Đã hủy`;
  }
}

export function orderStatusTone(status: OrderStatus): TradeTone {
  switch (status) {
    case 'SUBMITTED':
      return 'pending';
    case 'APPROVED':
    case 'IN_FULFILLMENT':
    case 'COMPLETED':
      return 'approved';
    case 'REJECTED':
      return 'rejected';
    default:
      return 'cancelled';
  }
}

export function directionLabel(direction: Direction): string {
  return direction === 'IMPORT' ? $localize`Nhập` : $localize`Xuất`;
}

/**
 * Thông báo lỗi nghiệp vụ. Đọc mã lỗi (ApiProblemError.code) trước, rồi đến mã HTTP.
 * Mã không nhận ra thì dùng thông báo chung, không hiện chi tiết kỹ thuật.
 */
export function tradeErrorMessage(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  const status = (err as { httpStatus?: number; status?: number } | null)?.httpStatus ??
    (err as { status?: number } | null)?.status;
  switch (code) {
    case 'APPROVAL_ROLE_REQUIRED':
      return $localize`Hợp đồng này vượt ngưỡng, cần Giám đốc XNK duyệt.`;
    case 'SELF_APPROVAL_FORBIDDEN':
      return $localize`Người lập hoặc nộp không được tự duyệt.`;
    case 'SCOPE_VALUE_LIMIT_EXCEEDED':
      return $localize`Giá trị vượt hạn mức được phép của bạn.`;
    case 'SCOPE_CURRENCY_DENIED':
      return $localize`Đồng tiền này nằm ngoài phạm vi được phép.`;
    case 'SCOPE_PARTNER_DENIED':
      return $localize`Đối tác này nằm ngoài phạm vi được phép.`;
    case 'CONTRACT_NOT_APPROVED':
      return $localize`Chỉ tạo đơn cho hợp đồng đã duyệt và còn hiệu lực.`;
    case 'INVALID_STATE_TRANSITION':
      return $localize`Trạng thái đã thay đổi. Tải lại trang rồi thử lại.`;
    default:
      break;
  }
  switch (status) {
    case 403:
      return $localize`Bạn không có quyền thực hiện thao tác này.`;
    case 404:
      return $localize`Không tìm thấy dữ liệu, có thể đã bị ẩn theo phạm vi của bạn.`;
    case 409:
      return $localize`Dữ liệu đã được người khác thay đổi. Tải lại trang rồi thử lại.`;
    case 422:
      return serverValidationDetail(err) ?? $localize`Dữ liệu chưa hợp lệ. Kiểm tra lại các trường.`;
    default:
      return $localize`Không thực hiện được. Thử lại sau.`;
  }
}

/** Số tiền để hiển thị: nhóm hàng nghìn theo vi-VN, bỏ số 0 thừa. Giá trị gốc (chuỗi) không đổi. */
export function formatMoney(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const n = Number(value);
  return Number.isFinite(n) ? new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(n) : value;
}

/** Ngày YYYY-MM-DD hiển thị dd/MM/yyyy. Chuỗi khác định dạng được trả nguyên. */
export function formatDate(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value || '—';
}
