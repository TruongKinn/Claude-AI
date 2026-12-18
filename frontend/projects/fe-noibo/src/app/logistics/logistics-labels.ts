import { tradeErrorMessage } from '../trade/trade-labels';
import type { DocumentStatus, DocumentType, MovementType, ScanStatus, ShipmentMode, ShipmentStatus } from './logistics.models';

export type LogisticsTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

export function documentTypeLabel(type: DocumentType): string {
  switch (type) {
    case 'COMMERCIAL_INVOICE':
      return $localize`Hóa đơn thương mại`;
    case 'PACKING_LIST':
      return $localize`Phiếu đóng gói`;
    case 'BILL_OF_LADING':
      return $localize`Vận đơn đường biển`;
    case 'AIR_WAYBILL':
      return $localize`Vận đơn đường hàng không`;
    case 'CERTIFICATE_OF_ORIGIN':
      return $localize`C/O xuất xứ`;
    case 'CUSTOMS_DECLARATION':
      return $localize`Tờ khai hải quan`;
  }
}

export function documentStatusLabel(status: DocumentStatus): string {
  switch (status) {
    case 'DRAFT':
      return $localize`Nháp`;
    case 'SUBMITTED':
      return $localize`Chờ duyệt`;
    case 'APPROVED':
      return $localize`Đã duyệt`;
    case 'REJECTED':
      return $localize`Bị từ chối`;
    case 'SUPERSEDED':
      return $localize`Đã thay thế`;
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
      return $localize`Đang quét`;
    case 'CLEAN':
      return $localize`Đã quét, sạch`;
    case 'INFECTED':
      return $localize`Nhiễm mã độc`;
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
      return $localize`Đã lên kế hoạch`;
    case 'BOOKED':
      return $localize`Đã đặt chỗ`;
    case 'IN_TRANSIT':
      return $localize`Đang vận chuyển`;
    case 'ARRIVED':
      return $localize`Đã đến cảng`;
    case 'CUSTOMS_CLEARANCE':
      return $localize`Đang thông quan`;
    case 'DELIVERED':
      return $localize`Đã giao`;
    case 'CLOSED':
      return $localize`Đã đóng`;
    case 'CANCELLED':
      return $localize`Đã hủy`;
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
  return mode === 'SEA' ? $localize`Đường biển` : $localize`Đường hàng không`;
}

export function movementTypeLabel(type: MovementType): string {
  switch (type) {
    case 'IN':
      return $localize`Nhập kho`;
    case 'OUT':
      return $localize`Xuất kho`;
    case 'ADJUST':
      return $localize`Điều chỉnh`;
  }
}

/**
 * Thông báo lỗi nghiệp vụ của chứng từ, lô hàng và kho. Đọc mã trước, rồi đến thông báo chung của trade.
 */
export function logisticsErrorMessage(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  switch (code) {
    case 'SELF_APPROVAL_FORBIDDEN':
      return $localize`Người lập hoặc người nộp không được tự duyệt chứng từ.`;
    case 'DOCUMENT_FILE_NOT_CLEAN':
      return $localize`Còn tệp chưa quét xong hoặc nhiễm mã độc. Chỉ nộp được khi mọi tệp đã sạch.`;
    case 'FILE_TYPE_NOT_ALLOWED':
      return $localize`Loại tệp không được phép. Chỉ nhận PDF, XLSX và ảnh.`;
    case 'FILE_TOO_LARGE':
      return $localize`Tệp vượt quá 20 MB.`;
    case 'INSUFFICIENT_STOCK':
      return $localize`Tồn kho không đủ để xuất số lượng này.`;
    case 'SHIPMENT_NOT_ARRIVED':
      return $localize`Chỉ nhập kho cho lô hàng đã đến cảng trở đi.`;
    case 'WAREHOUSE_BRANCH_MISMATCH':
      return $localize`Kho phải cùng chi nhánh với lô hàng.`;
    case 'INVALID_SHIPMENT_TRANSITION':
      return $localize`Không chuyển được trạng thái lô hàng theo thứ tự này.`;
    case 'DUPLICATE_CONTAINER_NO':
      return $localize`Số container bị trùng trong lô hàng.`;
    default:
      return tradeErrorMessage(err);
  }
}
