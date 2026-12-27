import type { CursorPage } from '../master-data/master-data.api';

export type { CursorPage };

/** Theo finance-service.yaml. Số tiền là chuỗi thập phân tối đa 4 chữ số. */
export interface OffsetPage<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
}

export interface ExchangeRateWriteBody {
  currency: string;
  rateDate: string;
  /** Tỷ giá quy về VND, chuỗi thập phân dương. */
  rateToBase: string;
}

export interface ExchangeRateItem extends ExchangeRateWriteBody {
  id: string;
  baseCurrency: string;
  source: string;
  isManual?: boolean;
  /** true nếu là tỷ giá mang sang từ ngày trước vì nguồn lỗi. */
  isCarriedOver?: boolean;
  fetchedAt?: string;
}

export interface ExchangeRateQuery {
  currency?: string;
  rateDateFrom?: string;
  rateDateTo?: string;
  page: number;
  size: number;
}

export type JobStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';

export interface JobRefItem {
  id: string;
  status: JobStatus;
}

export type DueTrigger = 'ORDER_DATE' | 'BL_DATE' | 'ARRIVAL_DATE';

export type AccountKind = 'AR' | 'AP';
export type AccountItemStatus = 'OPEN' | 'PARTIAL' | 'SETTLED' | 'CANCELLED';

export interface AccountAllocation {
  paymentId?: string;
  amount: string;
  rateId?: string;
  baseAmount?: string;
}

export interface AccountItem {
  id: string;
  kind: AccountKind;
  partnerId: string;
  branchId?: string;
  orderId?: string;
  currency: string;
  originalAmount: string;
  outstandingAmount: string;
  baseAmount?: string;
  txnDate?: string;
  dueDate?: string | null;
  /** Đợt thứ mấy trên tổng số đợt của đơn. */
  installmentNo?: number | null;
  installmentCount?: number | null;
  /** Mốc tính hạn; dueDate trống nghĩa là đang chờ mốc này. */
  dueTrigger?: DueTrigger | null;
  dueDays?: number | null;
  rateId?: string;
  status: AccountItemStatus;
  allocations?: AccountAllocation[];
}

export interface AccountItemQuery {
  /** Chi nhánh đang làm việc; bỏ trống là mọi chi nhánh trong phạm vi. Backend chỉ thu hẹp thêm. */
  branchId?: string;
  kind?: AccountKind;
  status?: AccountItemStatus;
  partnerId?: string;
  currency?: string;
  overdue?: boolean;
  cursor?: string;
  limit?: number;
}

export interface DueDateBody {
  dueDate: string;
  reason: string;
}

/** Tuổi nợ của một đối tác theo một đồng tiền; mọi số là số còn lại theo đồng tiền gốc. */
export interface AgingRowItem {
  partnerId: string;
  currency: string;
  kind: AccountKind;
  notDue: string;
  days1To30: string;
  days31To60: string;
  days61To90: string;
  daysOver90: string;
  noDueDate: string;
  total: string;
}

export interface AccountAgingResult {
  asOf: string;
  rows: AgingRowItem[];
}

export interface AccountAgingQuery {
  kind?: AccountKind;
  branchId?: string;
}

export type CostType = 'FREIGHT' | 'INSURANCE' | 'PORT' | 'CUSTOMS_FEE' | 'TRUCKING' | 'STORAGE' | 'OTHER';

export interface OrderCostBody {
  costType: CostType;
  currency: string;
  amount: string;
  costDate: string;
  note?: string;
}

export interface OrderCostItem extends Omit<OrderCostBody, 'note'> {
  id: string;
  orderId: string;
  /** Quy đổi VND theo tỷ giá ngày chi phí. */
  baseAmount: string;
  note?: string | null;
  voided: boolean;
  voidReason?: string | null;
  createdBy?: string;
  createdAt: string;
}

export interface LandedCostLineItem {
  lineNo: number;
  productId: string;
  quantity: string;
  goodsValue: string;
  allocatedCost: string;
  importDuty: string;
  landedTotal: string;
  landedUnitCost: string;
}

/** Giá vốn đơn nhập (VND). complete=false khi thiếu dòng hàng hoặc thiếu thuế. */
export interface LandedCostItem {
  orderId: string;
  baseCurrency: string;
  complete: boolean;
  taxStage: 'NONE' | TaxStage;
  goodsValue: string;
  costs: string;
  importDuty: string;
  landedTotal: string;
  lines: LandedCostLineItem[];
}

/** Lãi/lỗ quản trị của đơn xuất (VND). complete=false thì không có giá vốn, lãi/lỗ và biên. */
export interface OrderProfitItem {
  orderId: string;
  orderNo: string;
  partnerId: string;
  branchId: string;
  orderDate: string | null;
  baseCurrency: string;
  complete: boolean;
  revenue: string;
  costOfGoods?: string | null;
  costs: string;
  profit?: string | null;
  marginPercent?: string | null;
  missingCostProductIds: string[];
}

export interface OrderProfitQuery {
  from?: string;
  to?: string;
  branchId?: string;
  cursor?: string;
  limit?: number;
}

export interface PaymentAllocationBody {
  accountItemId: string;
  amount: string;
}

export interface PaymentWriteBody {
  direction: 'IN' | 'OUT';
  partnerId: string;
  branchId: string;
  currency: string;
  amount: string;
  /** ISO 8601. */
  paidAt: string;
  allocations: PaymentAllocationBody[];
}

export interface PaymentItem extends PaymentWriteBody {
  id: string;
  method: 'MANUAL' | 'RECON_FILE';
  reconciliationFileId?: string | null;
}

export interface ReconciliationFileItem {
  id: string;
  status: JobStatus;
  totalRows?: number;
  matchedRows?: number;
  sha256?: string;
}

export type TaxType = 'IMPORT_DUTY' | 'VAT';
export type TaxStage = 'ESTIMATE' | 'FINAL';

export interface TaxCalculationItem {
  orderLineId?: string | null;
  hsCode: string;
  taxType: TaxType;
  taxRateId: string;
  /** Thuế suất dạng tỷ lệ, ví dụ 0.1 là 10%. */
  rate: string;
  basisAmount: string;
  taxAmount: string;
  currency: string;
  rateId?: string;
  baseTaxAmount?: string;
  calcDate?: string;
  stage: TaxStage;
}

/** Biểu thuế trong master-service (GET/POST /tax-rates). */
export interface TaxRateItem {
  id?: string;
  hsCode: string;
  taxType: TaxType;
  rate: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

export interface TaxRateQuery {
  hsCode?: string;
  taxType?: TaxType;
  page: number;
  size: number;
}
