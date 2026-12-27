import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  AccountAgingQuery,
  AccountAgingResult,
  AccountItem,
  AccountItemQuery,
  CursorPage,
  DueDateBody,
  ExchangeRateItem,
  ExchangeRateQuery,
  ExchangeRateWriteBody,
  JobRefItem,
  LandedCostItem,
  OffsetPage,
  OrderCostBody,
  OrderCostItem,
  OrderProfitItem,
  OrderProfitQuery,
  PaymentItem,
  PaymentWriteBody,
  ReconciliationFileItem,
  TaxCalculationItem,
  TaxRateItem,
  TaxRateQuery,
} from './finance.models';

/**
 * Cổng dữ liệu tỷ giá, công nợ, thanh toán, đối chiếu và thuế (contracts/openapi/finance-service.yaml),
 * cùng biểu thuế của master-service. Hai cài đặt: GeneratedFinanceApi và FixtureFinanceApi.
 * Khóa idempotency của lệnh ghi (thanh toán, đối chiếu, tạo biểu thuế) do người gọi giữ.
 */
export interface FinanceApi {
  listExchangeRates(query: ExchangeRateQuery): Observable<OffsetPage<ExchangeRateItem>>;
  setManualExchangeRate(body: ExchangeRateWriteBody): Observable<ExchangeRateItem>;
  lookupExchangeRate(currency: string, date: string): Observable<ExchangeRateItem>;
  importExchangeRatesCsv(file: File): Observable<JobRefItem>;

  listAccountItems(query: AccountItemQuery): Observable<CursorPage<AccountItem>>;
  getAccountItem(id: string): Observable<AccountItem>;
  getAccountAging(query: AccountAgingQuery): Observable<AccountAgingResult>;
  /** Đặt hoặc sửa hạn của khoản đang mở; khoản đã đóng trả 409. */
  setAccountItemDueDate(id: string, body: DueDateBody): Observable<AccountItem>;
  recordPayment(body: PaymentWriteBody, idempotencyKey: string): Observable<PaymentItem>;
  listReconciliationFiles(cursor?: string): Observable<CursorPage<ReconciliationFileItem>>;
  uploadReconciliationFile(file: File, idempotencyKey: string): Observable<ReconciliationFileItem>;

  /** Gồm cả khoản đã hủy. Đơn chưa duyệt chưa có ở finance nên trả 404. */
  listOrderCosts(orderId: string): Observable<OrderCostItem[]>;
  createOrderCost(orderId: string, body: OrderCostBody, idempotencyKey: string): Observable<OrderCostItem>;
  voidOrderCost(orderId: string, costId: string, reason: string): Observable<OrderCostItem>;
  /** Chỉ đơn nhập; đơn xuất trả 409. */
  getOrderLandedCost(orderId: string): Observable<LandedCostItem>;
  /** Chỉ đơn xuất; đơn nhập trả 409. */
  getOrderProfit(orderId: string): Observable<OrderProfitItem>;
  listOrderProfits(query: OrderProfitQuery): Observable<CursorPage<OrderProfitItem>>;

  listOrderTaxCalculations(orderId: string): Observable<TaxCalculationItem[]>;
  listTaxRates(query: TaxRateQuery): Observable<OffsetPage<TaxRateItem>>;
  createTaxRate(body: TaxRateItem, idempotencyKey: string): Observable<TaxRateItem>;
}

export const FINANCE_API = new InjectionToken<FinanceApi>('FINANCE_API');
