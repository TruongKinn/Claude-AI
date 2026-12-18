import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  AccountItem,
  AccountItemQuery,
  CursorPage,
  ExchangeRateItem,
  ExchangeRateQuery,
  ExchangeRateWriteBody,
  JobRefItem,
  OffsetPage,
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
  recordPayment(body: PaymentWriteBody, idempotencyKey: string): Observable<PaymentItem>;
  listReconciliationFiles(cursor?: string): Observable<CursorPage<ReconciliationFileItem>>;
  uploadReconciliationFile(file: File, idempotencyKey: string): Observable<ReconciliationFileItem>;

  listOrderTaxCalculations(orderId: string): Observable<TaxCalculationItem[]>;
  listTaxRates(query: TaxRateQuery): Observable<OffsetPage<TaxRateItem>>;
  createTaxRate(body: TaxRateItem, idempotencyKey: string): Observable<TaxRateItem>;
}

export const FINANCE_API = new InjectionToken<FinanceApi>('FINANCE_API');
