import { tradeErrorMessage } from '../trade/trade-labels';
import type { DocumentStatus, DocumentType, MovementType, ScanStatus, ShipmentMode, ShipmentStatus } from './logistics.models';

import { xnkT } from 'shared-ui';
export type LogisticsTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

export function documentTypeLabel(type: DocumentType): string {
  switch (type) {
    case 'COMMERCIAL_INVOICE':
      return xnkT('Hóa đơn thương mại');
    case 'PACKING_LIST':
      return xnkT('Phiếu đóng gói');
    case 'BILL_OF_LADING':
      return xnkT('Vận đơn đường biển');
    case 'AIR_WAYBILL':
      return xnkT('Vận đơn đường hàng không');
    case 'CERTIFICATE_OF_ORIGIN':
      return xnkT('C/O xuất xứ');
    case 'CUSTOMS_DECLARATION':
      return xnkT('Tờ khai hải quan');
  }
}

export function documentStatusLabel(status: DocumentStatus): string {
  switch (status) {
    case 'DRAFT':
      return xnkT('Nháp');
    case 'SUBMITTED':
      return xnkT('Chờ duyệt');
    case 'APPROVED':
      return xnkT('Đã duyệt');
    case 'REJECTED':
      return xnkT('Bị từ chối');
    case 'SUPERSEDED':
      return xnkT('Đã thay thế');
  }
}

export function documentStatusTone(status: DocumentStatus): LogisticsTone {
  switch (status) {
    case 'SUBMITTED':
      return 'pending';
    case 'APPROVED':
      return 'approved';
    case 'REJECTED':
      return 'rejected';
    default:
      return 'cancelled';
  }
}

export function scanStatusLabel(status: ScanStatus): string {
  switch (status) {
    case 'PENDING':
      return xnkT('Đang quét');
    case 'CLEAN':
      return xnkT('Đã quét, sạch');
    case 'INFECTED':
      return xnkT('Nhiễm mã độc');
  }
}

export function scanStatusTone(status: ScanStatus): LogisticsTone {
  switch (status) {
    case 'PENDING':
      return 'pending';
    case 'CLEAN':
      return 'approved';
    case 'INFECTED':
      return 'rejected';
  }
}

export function shipmentStatusLabel(status: ShipmentStatus): string {
  switch (status) {
    case 'PLANNED':
      return xnkT('Đã lên kế hoạch');
    case 'BOOKED':
      return xnkT('Đã đặt chỗ');
    case 'IN_TRANSIT':
      return xnkT('Đang vận chuyển');
    case 'ARRIVED':
      return xnkT('Đã đến cảng');
    case 'CUSTOMS_CLEARANCE':
      return xnkT('Đang thông quan');
    case 'DELIVERED':
      return xnkT('Đã giao');
    case 'CLOSED':
      return xnkT('Đã đóng');
    case 'CANCELLED':
      return xnkT('Đã hủy');
  }
}

export function shipmentStatusTone(status: ShipmentStatus): LogisticsTone {
  switch (status) {
    case 'PLANNED':
    case 'BOOKED':
      return 'pending';
    case 'IN_TRANSIT':
    case 'ARRIVED':
    case 'CUSTOMS_CLEARANCE':
    case 'DELIVERED':
    case 'CLOSED':
      return 'approved';
    case 'CANCELLED':
      return 'cancelled';
  }
}

export function shipmentModeLabel(mode: ShipmentMode): string {
  return mode === 'SEA' ? xnkT('Đường biển') : xnkT('Đường hàng không');
}

export function movementTypeLabel(type: MovementType): string {
  switch (type) {
    case 'IN':
      return xnkT('Nhập kho');
    case 'OUT':
      return xnkT('Xuất kho');
    case 'ADJUST':
      return xnkT('Điều chỉnh');
  }
}

/**
 * Thông báo lỗi nghiệp vụ của chứng từ, lô hàng và kho. Đọc mã trước, rồi đến thông báo chung của trade.
 */
export function logisticsErrorMessage(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  switch (code) {
    case 'SELF_APPROVAL_FORBIDDEN':
      return xnkT('Người lập hoặc người nộp không được tự duyệt chứng từ.');
    case 'DOCUMENT_FILE_NOT_CLEAN':
      return xnkT('Còn tệp chưa quét xong hoặc nhiễm mã độc. Chỉ nộp được khi mọi tệp đã sạch.');
    case 'FILE_TYPE_NOT_ALLOWED':
      return xnkT('Loại tệp không được phép. Chỉ nhận PDF, XLSX và ảnh.');
    case 'FILE_TOO_LARGE':
      return xnkT('Tệp vượt quá 20 MB.');
    case 'INSUFFICIENT_STOCK':
      return xnkT('Tồn kho không đủ để xuất số lượng này.');
    case 'SHIPMENT_NOT_ARRIVED':
      return xnkT('Chỉ nhập kho cho lô hàng đã đến cảng trở đi.');
    case 'WAREHOUSE_BRANCH_MISMATCH':
      return xnkT('Kho phải cùng chi nhánh với lô hàng.');
    case 'INVALID_SHIPMENT_TRANSITION':
      return xnkT('Không chuyển được trạng thái lô hàng theo thứ tự này.');
    case 'DUPLICATE_CONTAINER_NO':
      return xnkT('Số container bị trùng trong lô hàng.');
    default:
      return tradeErrorMessage(err);
  }
}
