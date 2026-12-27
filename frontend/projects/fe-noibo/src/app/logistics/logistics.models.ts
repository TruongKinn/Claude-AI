import type { CursorPage, WithEtag } from '../master-data/master-data.api';

export type { CursorPage, WithEtag };

/** Theo logistics-service.yaml (schemas DocumentType, DocumentStatus, ShipmentStatus, ...). */
export type DocumentType =
  | 'COMMERCIAL_INVOICE'
  | 'PACKING_LIST'
  | 'BILL_OF_LADING'
  | 'AIR_WAYBILL'
  | 'CERTIFICATE_OF_ORIGIN'
  | 'CUSTOMS_DECLARATION';
export type DocumentStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';
export type ScanStatus = 'PENDING' | 'CLEAN' | 'INFECTED';

export type ShipmentStatus =
  | 'PLANNED'
  | 'BOOKED'
  | 'IN_TRANSIT'
  | 'ARRIVED'
  | 'CUSTOMS_CLEARANCE'
  | 'DELIVERED'
  | 'CLOSED'
  | 'CANCELLED';
export type ShipmentMode = 'SEA' | 'AIR';

/** Nơi lập chứng từ: nhân viên nội bộ hay đối tác trên cổng. Thiếu giá trị thì coi là nội bộ. */
export type DocumentSource = 'INTERNAL' | 'PARTNER';

export type StorageChargeKind = 'DEMURRAGE' | 'DETENTION';
export type StorageChargeState = 'NOT_STARTED' | 'RUNNING' | 'EXPIRING' | 'EXCEEDED' | 'STOPPED';

export type MovementType = 'IN' | 'OUT' | 'ADJUST';

/** Ghi chứng từ (POST/PATCH). */
export interface DocumentWriteBody {
  type: DocumentType;
  orderId: string;
  shipmentId?: string | null;
  note?: string;
}

export interface DocumentFileItem {
  id: string;
  version?: number;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  sha256?: string;
  scanStatus: ScanStatus;
  uploadedBy?: string;
}

export interface DocumentItem extends DocumentWriteBody {
  id: string;
  no: string;
  status: DocumentStatus;
  partnerId?: string;
  branchId?: string;
  createdBy?: string;
  submittedBy?: string | null;
  approvedBy?: string | null;
  rejectReason?: string | null;
  source?: DocumentSource;
  currentVersion?: number;
  files?: DocumentFileItem[];
  version?: number;
}

export interface StatusHistoryItem {
  fromStatus?: string | null;
  toStatus: string;
  actorId: string;
  reason?: string | null;
  /** ISO 8601 UTC. */
  at: string;
}

export interface DownloadUrlItem {
  url: string;
  expiresAt: string;
}

export interface DocumentQuery {
  /** Chi nhánh đang làm việc; bỏ trống là mọi chi nhánh trong phạm vi. Backend chỉ thu hẹp thêm. */
  branchId?: string;
  type?: DocumentType;
  status?: DocumentStatus;
  orderId?: string;
  shipmentId?: string;
  cursor?: string;
  limit?: number;
}

export interface ShipmentWriteBody {
  orderId: string;
  mode: ShipmentMode;
  carrier?: string;
  blNo?: string;
  awbNo?: string;
  etd?: string;
  eta?: string;
}

export interface ContainerItem {
  containerNo: string;
  type?: string;
  sealNo?: string;
  /** Các trường chỉ đọc: không gửi lại khi lưu danh sách container. Ngày dạng yyyy-MM-dd. */
  id?: string;
  gateOutDate?: string | null;
  emptyReturnedDate?: string | null;
}

/** Ngày miễn phí và đơn giá mỗi container mỗi ngày (PUT /shipments/{id}/free-time). */
export interface FreeTimeBody {
  demurrageFreeDays?: number | null;
  detentionFreeDays?: number | null;
  /** Chuỗi thập phân tối đa 4 chữ số lẻ. */
  demurrageDailyRate?: string | null;
  detentionDailyRate?: string | null;
  /** Bắt buộc khi có đơn giá. */
  currency?: string | null;
}

/** Ngày lấy container khỏi cảng và ngày trả vỏ, dạng yyyy-MM-dd; null là chưa có. */
export interface ContainerMilestonesBody {
  gateOutDate: string | null;
  emptyReturnedDate: string | null;
}

/** Phí lưu ước tính của một container theo một loại phí, tính tới hôm nay. */
export interface StorageChargeItem {
  shipmentId: string;
  shipmentNo: string;
  containerId: string;
  containerNo: string;
  kind: StorageChargeKind;
  state: StorageChargeState;
  lastFreeDate?: string | null;
  /** Âm khi đã quá. */
  daysLeft?: number | null;
  chargeableDays: number;
  /** null khi chưa có đơn giá. */
  estimatedAmount?: string | null;
  currency?: string | null;
}

export interface StorageRiskQuery {
  /** Chi nhánh đang làm việc; bỏ trống là mọi chi nhánh trong phạm vi. */
  branchId?: string;
  limit?: number;
}

export interface ShipmentItem extends ShipmentWriteBody {
  id: string;
  no: string;
  status: ShipmentStatus;
  branchId?: string;
  partnerId?: string;
  atd?: string | null;
  ata?: string | null;
  containers?: ContainerItem[];
  freeTime?: FreeTimeBody | null;
  version?: number;
}

export interface ShipmentQuery {
  /** Chi nhánh đang làm việc; bỏ trống là mọi chi nhánh trong phạm vi. Backend chỉ thu hẹp thêm. */
  branchId?: string;
  status?: ShipmentStatus;
  orderId?: string;
  mode?: ShipmentMode;
  cursor?: string;
  limit?: number;
}

export interface WarehouseItem {
  id?: string;
  branchId: string;
  code: string;
  name: string;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface StockMovementWriteBody {
  warehouseId: string;
  productId: string;
  shipmentId?: string | null;
  type: MovementType;
  /** Chuỗi thập phân tối đa 4 chữ số. Dương với IN và OUT; ADJUST có thể âm. */
  quantity: string;
  reference?: string;
}

export interface StockMovementItem extends StockMovementWriteBody {
  id: string;
  occurredAt?: string;
  createdBy?: string;
}

export interface StockBalanceItem {
  warehouseId: string;
  productId: string;
  quantity: string;
}

export interface StockMovementQuery {
  /** Chi nhánh đang làm việc; bỏ trống là mọi chi nhánh trong phạm vi. Backend chỉ thu hẹp thêm. */
  branchId?: string;
  warehouseId?: string;
  productId?: string;
  type?: MovementType;
  cursor?: string;
  limit?: number;
}

export interface StockBalanceQuery {
  /** Chi nhánh đang làm việc; bỏ trống là mọi chi nhánh trong phạm vi. Backend chỉ thu hẹp thêm. */
  branchId?: string;
  warehouseId?: string;
  productId?: string;
  cursor?: string;
  limit?: number;
}

export type DocumentCheckState = 'MISSING' | 'REJECTED' | 'DRAFT' | 'SUBMITTED' | 'APPROVED';

/** Kết quả kiểm tra bộ chứng từ của lô hàng (GET /shipments/{id}/document-check). */
export interface ShipmentDocumentCheckResult {
  ready: boolean;
  items: { type: DocumentType; required: boolean; state: DocumentCheckState; documentNo?: string | null }[];
  issues: { severity: 'BLOCKER' | 'WARNING'; code: string; type: DocumentType; message: string }[];
}
