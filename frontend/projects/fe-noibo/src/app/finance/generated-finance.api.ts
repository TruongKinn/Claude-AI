import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { FinanceService, MasterService } from 'api-client';
import type { FinanceApi } from './finance.api';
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
 * Cài đặt thật: gọi client sinh từ finance-service.yaml và master-service.yaml (biểu thuế).
 * Lỗi HTTP đi qua problemDetailsInterceptor.
 */
@Injectable()
export class GeneratedFinanceApi implements FinanceApi {
  private readonly rates = inject(FinanceService.ExchangeRatesApi);
  private readonly accountItems = inject(FinanceService.AccountItemsApi);
  private readonly orderCosts = inject(FinanceService.OrderCostsApi);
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

  getAccountAging(query: AccountAgingQuery): Observable<AccountAgingResult> {
    return this.accountItems.getAccountAging({ ...query } as FinanceService.GetAccountAgingRequestParams) as Observable<AccountAgingResult>;
  }

  setAccountItemDueDate(id: string, body: DueDateBody): Observable<AccountItem> {
    return this.accountItems.setAccountItemDueDate({ id, dueDateWrite: body }) as unknown as Observable<AccountItem>;
  }

  listOrderCosts(orderId: string): Observable<OrderCostItem[]> {
    return this.orderCosts.listOrderCosts({ id: orderId }) as Observable<OrderCostItem[]>;
  }

  createOrderCost(orderId: string, body: OrderCostBody, idempotencyKey: string): Observable<OrderCostItem> {
    return this.orderCosts.createOrderCost({
      id: orderId,
      idempotencyKey,
      orderCostWrite: body as FinanceService.OrderCostWrite,
    }) as Observable<OrderCostItem>;
  }

  voidOrderCost(orderId: string, costId: string, reason: string): Observable<OrderCostItem> {
    return this.orderCosts.voidOrderCost({ id: orderId, costId, rejectRequest: { reason } }) as Observable<OrderCostItem>;
  }

  getOrderLandedCost(orderId: string): Observable<LandedCostItem> {
    return this.orderCosts.getOrderLandedCost({ id: orderId }) as Observable<LandedCostItem>;
  }

  getOrderProfit(orderId: string): Observable<OrderProfitItem> {
    return this.orderCosts.getOrderProfit({ id: orderId });
  }

  listOrderProfits(query: OrderProfitQuery): Observable<CursorPage<OrderProfitItem>> {
    return this.orderCosts
      .listOrderProfits({ ...query })
      .pipe(map((page) => ({ items: page.items as OrderProfitItem[], nextCursor: page.nextCursor ?? null })));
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
