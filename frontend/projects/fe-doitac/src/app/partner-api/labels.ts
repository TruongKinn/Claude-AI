import { TradeService, LogisticsService } from 'api-client';
import type { StatusTone } from 'shared-ui';

import { xnkT, XnkI18n } from 'shared-ui';
/** Nhãn trạng thái và định dạng hiển thị bằng tiếng Việt cho cổng đối tác. */
export function orderStatusLabel(status: TradeService.OrderStatus): string {
  switch (status) {
    case TradeService.OrderStatus.Draft:
      return xnkT('Nháp');
    case TradeService.OrderStatus.Submitted:
      return xnkT('Chờ duyệt');
    case TradeService.OrderStatus.Approved:
      return xnkT('Đã duyệt');
    case TradeService.OrderStatus.Rejected:
      return xnkT('Bị từ chối');
    case TradeService.OrderStatus.InFulfillment:
      return xnkT('Đang thực hiện');
    case TradeService.OrderStatus.Completed:
      return xnkT('Hoàn tất');
    case TradeService.OrderStatus.Cancelled:
      return xnkT('Đã hủy');
    default:
      return String(status);
  }
}

export function orderStatusTone(status: TradeService.OrderStatus): StatusTone {
  switch (status) {
    case TradeService.OrderStatus.Draft:
    case TradeService.OrderStatus.Submitted:
      return 'pending';
    case TradeService.OrderStatus.Rejected:
      return 'rejected';
    case TradeService.OrderStatus.Cancelled:
      return 'cancelled';
    default:
      return 'approved';
  }
}

export function documentStatusLabel(status: LogisticsService.DocumentStatus): string {
  switch (status) {
    case LogisticsService.DocumentStatus.Draft:
      return xnkT('Nháp');
    case LogisticsService.DocumentStatus.Submitted:
      return xnkT('Chờ duyệt');
    case LogisticsService.DocumentStatus.Approved:
      return xnkT('Đã duyệt');
    case LogisticsService.DocumentStatus.Rejected:
      return xnkT('Bị từ chối');
    case LogisticsService.DocumentStatus.Superseded:
      return xnkT('Đã có bản mới thay thế');
    default:
      return String(status);
  }
}

export function documentStatusTone(status: LogisticsService.DocumentStatus): StatusTone {
  switch (status) {
    case LogisticsService.DocumentStatus.Draft:
    case LogisticsService.DocumentStatus.Submitted:
      return 'pending';
    case LogisticsService.DocumentStatus.Rejected:
      return 'rejected';
    case LogisticsService.DocumentStatus.Superseded:
      return 'cancelled';
    default:
      return 'approved';
  }
}

export function documentTypeLabel(type: string): string {
  switch (type) {
    case 'COMMERCIAL_INVOICE':
      return xnkT('Hóa đơn thương mại');
    case 'PACKING_LIST':
      return xnkT('Phiếu đóng gói');
    case 'BILL_OF_LADING':
      return xnkT('Vận đơn đường biển');
    case 'AIR_WAYBILL':
      return xnkT('Vận đơn hàng không');
    case 'CERTIFICATE_OF_ORIGIN':
      return xnkT('Giấy chứng nhận xuất xứ');
    case 'CUSTOMS_DECLARATION':
      return xnkT('Tờ khai hải quan');
    default:
      return type;
  }
}

export function directionLabel(direction: string): string {
  return direction === 'IMPORT'
    ? xnkT('Nhập khẩu')
    : direction === 'EXPORT'
      ? xnkT('Xuất khẩu')
      : direction;
}

export function scanStatusLabel(scanStatus: string): string {
  switch (scanStatus) {
    case 'CLEAN':
      return xnkT('Sẵn sàng');
    case 'PENDING':
      return xnkT('Đang kiểm tra tệp');
    default:
      return xnkT('Không khả dụng');
  }
}

/** Kết quả quét nói rõ hơn, dùng ở luồng nộp chứng từ. Trả khóa dịch, bên gọi dịch bằng XnkI18n. */
export function scanDetailLabel(scanStatus: string): string {
  switch (scanStatus) {
    case 'CLEAN':
      return 'Sẵn sàng';
    case 'PENDING':
      return 'Đang quét mã độc';
    default:
      return 'Bị chặn: phát hiện mã độc';
  }
}

export function scanStatusTone(scanStatus: string): StatusTone {
  return scanStatus === 'CLEAN' ? 'approved' : scanStatus === 'PENDING' ? 'pending' : 'rejected';
}

/** Thời điểm ISO → dd/MM/yyyy HH:mm theo giờ của trình duyệt. */
export function formatDateTime(value: string | null | undefined): string {
  const d = new Date(value ?? '');
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** yyyy-MM-dd hoặc ISO → dd/MM/yyyy. Giá trị rỗng hoặc lạ trả '—'. */
export function formatDate(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
}

/** Số tiền dạng chuỗi từ API → "1,234.50". */
export function formatMoney(value: string | number | null | undefined, digits = 2): string {
  const n = Number(value);
  if (value === null || value === undefined || value === '' || Number.isNaN(n)) {
    return '—';
  }
  return n.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatBytes(size: number | null | undefined): string {
  if (!size) {
    return '';
  }
  return size >= 1048576
    ? `${(size / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`;
}
