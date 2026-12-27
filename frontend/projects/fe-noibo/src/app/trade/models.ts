import type { CursorPage, WithEtag } from '../master-data/master-data.api';

export type { CursorPage, WithEtag };
export type { OffsetPage } from '../finance/finance.models';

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

/** Đối tác xác nhận đơn hoặc yêu cầu sửa. CONFIRMED là trạng thái cuối. */
export type PartnerConfirmationStatus = 'PENDING' | 'CONFIRMED' | 'CHANGE_REQUESTED';

export type PaymentTermTrigger = 'ORDER_DATE' | 'BL_DATE' | 'ARRIVAL_DATE';

/** Một đợt thanh toán: percent là chuỗi tối đa 2 số lẻ, hạn = mốc + days ngày. */
export interface PaymentTerm {
  percent: string;
  trigger: PaymentTermTrigger;
  days: number;
}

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
  /** Luôn gửi khi sửa: backend thay toàn bộ danh sách. Rỗng là chưa thỏa thuận. */
  paymentTerms: PaymentTerm[];
}

export interface ContractItem extends Omit<ContractWriteBody, 'paymentTerms'> {
  id: string;
  paymentTerms?: PaymentTerm[];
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
  /** Phản hồi của đối tác trên cổng. Trống nghĩa là backend chưa trả trường này. */
  partnerConfirmation?: PartnerConfirmationStatus;
  partnerNote?: string | null;
  partnerRespondedAt?: string | null;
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
  /** Trang bắt đầu từ 0. */
  page?: number;
  size?: number;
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

export type LcStatus =
  'DRAFT' | 'ISSUED' | 'PRESENTED' | 'DISCREPANT' | 'ACCEPTED' | 'PAID' | 'CANCELLED';
export type LcDeadlineType = 'LATEST_SHIPMENT' | 'PRESENTATION' | 'EXPIRY';

/** Ghi L/C (POST/PUT). Đồng tiền theo hợp đồng nên không gửi. */
export interface LcWriteBody {
  lcNo: string;
  contractId: string;
  orderId?: string | null;
  issuingBank: string;
  advisingBank?: string | null;
  amount: string;
  tolerancePercent?: string | null;
  issueDate: string;
  expiryDate: string;
  latestShipmentDate: string;
  presentationDays: number;
  shippedDate?: string | null;
  note?: string | null;
}

export interface LcHistoryItem {
  fromStatus?: LcStatus | null;
  toStatus: LcStatus;
  actorId: string;
  note?: string | null;
  at: string;
}

export interface LcItem extends LcWriteBody {
  id: string;
  contractNo: string;
  partnerId: string;
  branchId: string;
  direction?: Direction;
  currency: string;
  /** Trống khi chưa giao hàng. */
  presentationDeadline?: string | null;
  status: LcStatus;
  nextDeadlineType?: LcDeadlineType | null;
  nextDeadline?: string | null;
  /** Âm khi đã quá hạn. */
  daysLeft?: number | null;
  version: number;
  /** Chỉ có ở API chi tiết. */
  history?: LcHistoryItem[];
}

export interface LcQuery {
  branchId?: string;
  status?: LcStatus;
  contractId?: string;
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
