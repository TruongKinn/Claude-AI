import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { FinanceService, MasterService } from 'api-client';
import type { FinanceApi } from './finance.api';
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
 * Cài đặt thật: gọi client sinh từ finance-service.yaml và master-service.yaml (biểu thuế).
 * Lỗi HTTP đi qua problemDetailsInterceptor.
 */
@Injectable()
export class GeneratedFinanceApi implements FinanceApi {
  private readonly rates = inject(FinanceService.ExchangeRatesApi);
  private readonly accountItems = inject(FinanceService.AccountItemsApi);
  private readonly payments = inject(FinanceService.PaymentsApi);
  private readonly tax = inject(FinanceService.TaxApi);
  private readonly masterTax = inject(MasterService.TaxApi);

  listExchangeRates(query: ExchangeRateQuery): Observable<OffsetPage<ExchangeRateItem>> {
    return this.rates
      .listExchangeRates({ ...query } as FinanceService.ListExchangeRatesRequestParams)
      .pipe(map((page) => page as unknown as OffsetPage<ExchangeRateItem>));
  }

  setManualExchangeRate(body: ExchangeRateWriteBody): Observable<ExchangeRateItem> {
    return this.rates.setManualExchangeRate({ exchangeRateWrite: body as FinanceService.ExchangeRateWrite }) as unknown as Observable<ExchangeRateItem>;
  }

  lookupExchangeRate(currency: string, date: string): Observable<ExchangeRateItem> {
    return this.rates.lookupExchangeRate({ currency, date }) as unknown as Observable<ExchangeRateItem>;
  }

  importExchangeRatesCsv(file: File): Observable<JobRefItem> {
    return this.rates.importExchangeRatesCsv({ file }) as unknown as Observable<JobRefItem>;
  }

  listAccountItems(query: AccountItemQuery): Observable<CursorPage<AccountItem>> {
    return this.accountItems
      .listAccountItems({ ...query } as FinanceService.ListAccountItemsRequestParams)
      .pipe(map((page) => ({ items: page.items as AccountItem[], nextCursor: page.nextCursor ?? null })));
  }

  getAccountItem(id: string): Observable<AccountItem> {
    return this.accountItems.getAccountItem({ id }) as unknown as Observable<AccountItem>;
  }

  recordPayment(body: PaymentWriteBody, idempotencyKey: string): Observable<PaymentItem> {
    return this.payments.recordPayment({ idempotencyKey, paymentWrite: body as FinanceService.PaymentWrite }) as unknown as Observable<PaymentItem>;
  }

  listReconciliationFiles(cursor?: string): Observable<CursorPage<ReconciliationFileItem>> {
    return this.payments
      .listReconciliationFiles(cursor ? { cursor } : {})
      .pipe(map((page) => ({ items: page.items as ReconciliationFileItem[], nextCursor: page.nextCursor ?? null })));
  }

  uploadReconciliationFile(file: File, idempotencyKey: string): Observable<ReconciliationFileItem> {
    return this.payments.uploadReconciliationFile({ idempotencyKey, file }) as unknown as Observable<ReconciliationFileItem>;
  }

  listOrderTaxCalculations(orderId: string): Observable<TaxCalculationItem[]> {
    return this.tax.listOrderTaxCalculations({ id: orderId }) as unknown as Observable<TaxCalculationItem[]>;
  }

  listTaxRates(query: TaxRateQuery): Observable<OffsetPage<TaxRateItem>> {
    return this.masterTax
      .listTaxRates({ ...query } as MasterService.ListTaxRatesRequestParams)
      .pipe(map((page) => page as unknown as OffsetPage<TaxRateItem>));
  }

  createTaxRate(body: TaxRateItem, idempotencyKey: string): Observable<TaxRateItem> {
    return this.masterTax.createTaxRate({ idempotencyKey, taxRate: body as MasterService.TaxRate }) as unknown as Observable<TaxRateItem>;
  }
}
