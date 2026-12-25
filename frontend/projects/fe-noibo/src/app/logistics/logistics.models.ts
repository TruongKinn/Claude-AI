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
