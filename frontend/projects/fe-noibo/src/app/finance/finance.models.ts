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
  dueDate?: string;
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
