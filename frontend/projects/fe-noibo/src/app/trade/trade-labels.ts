import type { ContractStatus, Direction, LcDeadlineType, LcStatus, OrderStatus } from './models';
import { serverValidationDetail, xnkT } from 'shared-ui';

export type TradeTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

/** Nhãn trạng thái hợp đồng. Chữ luôn đi kèm màu (xem _theme.scss). */
export function contractStatusLabel(status: ContractStatus): string {
  switch (status) {
    case 'DRAFT':
      return xnkT('Nháp');
    case 'PENDING_APPROVAL':
      return xnkT('Chờ duyệt');
    case 'APPROVED':
      return xnkT('Đã duyệt');
    case 'REJECTED':
      return xnkT('Bị từ chối');
    case 'CANCELLED':
      return xnkT('Đã hủy');
    case 'CLOSED':
      return xnkT('Đã đóng');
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
      return xnkT('Nháp');
    case 'SUBMITTED':
      return xnkT('Chờ duyệt');
    case 'APPROVED':
      return xnkT('Đã duyệt');
    case 'REJECTED':
      return xnkT('Bị từ chối');
    case 'IN_FULFILLMENT':
      return xnkT('Đang thực hiện');
    case 'COMPLETED':
      return xnkT('Hoàn tất');
    case 'CANCELLED':
      return xnkT('Đã hủy');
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

export function lcStatusLabel(status: LcStatus): string {
  switch (status) {
    case 'DRAFT':
      return xnkT('Nháp');
    case 'ISSUED':
      return xnkT('Đã phát hành');
    case 'PRESENTED':
      return xnkT('Đã xuất trình');
    case 'DISCREPANT':
      return xnkT('Có sai biệt');
    case 'ACCEPTED':
      return xnkT('Được chấp nhận');
    case 'PAID':
      return xnkT('Đã thanh toán');
    case 'CANCELLED':
      return xnkT('Đã hủy');
  }
}

export function lcStatusTone(status: LcStatus): TradeTone {
  switch (status) {
    case 'ISSUED':
    case 'PRESENTED':
      return 'pending';
    case 'ACCEPTED':
    case 'PAID':
      return 'approved';
    case 'DISCREPANT':
      return 'rejected';
    default:
      return 'cancelled';
  }
}

export function lcDeadlineLabel(type: LcDeadlineType): string {
  switch (type) {
    case 'LATEST_SHIPMENT':
      return xnkT('Hạn giao hàng');
    case 'PRESENTATION':
      return xnkT('Hạn xuất trình');
    case 'EXPIRY':
      return xnkT('Ngày hết hạn L/C');
  }
}

export function directionLabel(direction: Direction): string {
  return direction === 'IMPORT' ? xnkT('Nhập') : xnkT('Xuất');
}

/**
 * Thông báo lỗi nghiệp vụ. Đọc mã lỗi (ApiProblemError.code) trước, rồi đến mã HTTP.
 * Mã không nhận ra thì dùng thông báo chung, không hiện chi tiết kỹ thuật.
 */
export function tradeErrorMessage(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  const status =
    (err as { httpStatus?: number; status?: number } | null)?.httpStatus ??
    (err as { status?: number } | null)?.status;
  switch (code) {
    case 'APPROVAL_ROLE_REQUIRED':
      return xnkT('Hợp đồng này vượt ngưỡng, cần Giám đốc XNK duyệt.');
    case 'SELF_APPROVAL_FORBIDDEN':
      return xnkT('Người lập hoặc nộp không được tự duyệt.');
    case 'SCOPE_VALUE_LIMIT_EXCEEDED':
      return xnkT('Giá trị vượt hạn mức được phép của bạn.');
    case 'SCOPE_CURRENCY_DENIED':
      return xnkT('Đồng tiền này nằm ngoài phạm vi được phép.');
    case 'SCOPE_PARTNER_DENIED':
      return xnkT('Đối tác này nằm ngoài phạm vi được phép.');
    case 'CONTRACT_NOT_APPROVED':
      return xnkT('Chỉ tạo đơn cho hợp đồng đã duyệt và còn hiệu lực.');
    case 'INVALID_STATE_TRANSITION':
      return xnkT('Trạng thái đã thay đổi. Tải lại trang rồi thử lại.');
    default:
      break;
  }
  switch (status) {
    case 403:
      return xnkT('Bạn không có quyền thực hiện thao tác này.');
    case 404:
      return xnkT('Không tìm thấy dữ liệu, có thể đã bị ẩn theo phạm vi của bạn.');
    case 409:
      return xnkT('Dữ liệu đã được người khác thay đổi. Tải lại trang rồi thử lại.');
    case 400:
    case 422:
      return serverValidationDetail(err) ?? xnkT('Dữ liệu chưa hợp lệ. Kiểm tra lại các trường.');
    default:
      return xnkT('Không thực hiện được. Thử lại sau.');
  }
}

/** Số tiền để hiển thị: nhóm nghìn bằng ",", thập phân bằng "." (100,000.2), bỏ số 0 thừa. Giá trị gốc (chuỗi) không đổi. */
export function formatMoney(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const n = Number(value);
  return Number.isFinite(n)
    ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 }).format(n)
    : value;
}

/** Ngày YYYY-MM-DD hiển thị dd/MM/yyyy. Chuỗi khác định dạng được trả nguyên. */
export function formatDate(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value || '—';
}
