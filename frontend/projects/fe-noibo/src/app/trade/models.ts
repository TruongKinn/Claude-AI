import type { CursorPage, WithEtag } from '../master-data/master-data.api';

export type { CursorPage, WithEtag };

export type Direction = 'IMPORT' | 'EXPORT';

export const INCOTERMS = [
  'EXW',
  'FCA',
  'CPT',
  'CIP',
  'DAP',
  'DPU',
  'DDP',
  'FAS',
  'FOB',
  'CFR',
  'CIF',
] as const;
export type Incoterm = (typeof INCOTERMS)[number];

export type ContractStatus =
  'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'CLOSED';
export type OrderStatus =
  'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'IN_FULFILLMENT' | 'COMPLETED' | 'CANCELLED';

/** Ghi hợp đồng (POST/PATCH). Số tiền là chuỗi thập phân, tối đa 4 chữ số thập phân. */
export interface ContractWriteBody {
  partnerId: string;
  branchId: string;
  direction: Direction;
  incoterm: Incoterm;
  incotermPlace?: string;
  currency: string;
  totalValue: string;
  signedDate: string;
  validFrom?: string;
  validTo?: string;
}

export interface ContractItem extends ContractWriteBody {
  id: string;
  no: string;
  status: ContractStatus;
  requiresDirectorApproval?: boolean;
  submittedBy?: string | null;
  approvedBy?: string | null;
  rejectReason?: string | null;
  version?: number;
}

export interface OrderLineWriteBody {
  productId: string;
  /** Chuỗi thập phân, tối đa 4 chữ số thập phân. */
  quantity: string;
  unitPrice: string;
}

export interface OrderLineItem extends OrderLineWriteBody {
  lineNo?: number;
  productSku?: string;
  hsCode?: string;
  unit?: string;
  lineTotal?: string;
}

export interface OrderWriteBody {
  contractId: string;
  orderDate: string;
  lines: OrderLineWriteBody[];
  /** AI_DRAFT khi form mở từ nháp của Trợ lý XNK; AI không bao giờ tự duyệt đơn loại này. */
  origin?: 'MANUAL' | 'AI_DRAFT';
}

export interface OrderItem {
  id: string;
  no: string;
  contractId: string;
  partnerId: string;
  branchId: string;
  direction: Direction;
  currency: string;
  orderDate?: string;
  totalAmount?: string;
  status: OrderStatus;
  lines: OrderLineItem[];
  version?: number;
}

/** Ngưỡng hợp đồng cần Giám đốc XNK duyệt (master-service, GET /approval-thresholds). */
export interface ApprovalThreshold {
  currency: string;
  amount: string;
  effectiveFrom: string;
}

export interface ContractQuery {
  /** Chi nhánh đang làm việc; bỏ trống là mọi chi nhánh trong phạm vi. Backend chỉ thu hẹp thêm. */
  branchId?: string;
  status?: ContractStatus;
  partnerId?: string;
  direction?: Direction;
  currency?: string;
  signedDateFrom?: string;
  signedDateTo?: string;
  cursor?: string;
  limit?: number;
}

export interface OrderQuery {
  /** Chi nhánh đang làm việc; bỏ trống là mọi chi nhánh trong phạm vi. Backend chỉ thu hẹp thêm. */
  branchId?: string;
  status?: OrderStatus;
  contractId?: string;
  partnerId?: string;
  direction?: Direction;
  cursor?: string;
  limit?: number;
}

/** Nhập đơn hàng loạt từ XLSX (trade-service /order-imports). */
export type OrderImportStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';

export interface OrderImportJob {
  id: string;
  status: OrderImportStatus;
  totalRows?: number;
  okRows?: number;
  errorRows?: number;
  createdAt?: string;
  finishedAt?: string | null;
}

/** Lỗi theo dòng: rowNo là số dòng trong tệp XLSX (dòng tiêu đề là dòng 1). */
export interface OrderImportError {
  rowNo: number;
  field?: string;
  message: string;
}

export interface OrderImportErrorPage {
  page: number;
  size: number;
  totalItems: number;
  items: OrderImportError[];
}
