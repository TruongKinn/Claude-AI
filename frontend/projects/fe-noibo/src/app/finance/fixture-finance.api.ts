import { Injectable, inject } from '@angular/core';
import { Observable, defer, throwError } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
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
import { checkAllocations } from './ledger/ledger.logic';
import { taxRangesOverlap } from './tax/tax.logic';
import { compareDecimal, parseDecimal, sumDecimal } from '../trade/trade.logic';

const BRANCH_HN = '00000000-0000-4000-8000-000000000001';
const PARTNER_A = '10000000-0000-4000-8000-00000000000a';
const PARTNER_B = '10000000-0000-4000-8000-00000000000b';
const ORDER_1 = '50000000-0000-4000-8000-000000000001';
const ORDER_2 = '50000000-0000-4000-8000-000000000002';

function problem(status: number, code: string, title: string): ApiProblemError {
  return new ApiProblemError({ type: `about:${code}`, title, status, code }, status);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Dữ liệu mẫu trong bộ nhớ, chỉ để xem giao diện khi chưa có backend. Không chứa thông tin thật. */
const SEED_RATES: ExchangeRateItem[] = [
  { id: 'a0000000-0000-4000-8000-000000000001', currency: 'USD', baseCurrency: 'VND', rateDate: '2026-12-16', rateToBase: '25400.5000', source: 'MANUAL', isManual: true, isCarriedOver: false },
  { id: 'a0000000-0000-4000-8000-000000000002', currency: 'USD', baseCurrency: 'VND', rateDate: '2026-12-17', rateToBase: '25420.0000', source: 'MANUAL', isManual: true, isCarriedOver: false },
  { id: 'a0000000-0000-4000-8000-000000000003', currency: 'USD', baseCurrency: 'VND', rateDate: '2026-12-18', rateToBase: '25420.0000', source: 'PROVIDER', isCarriedOver: true },
  { id: 'a0000000-0000-4000-8000-000000000004', currency: 'EUR', baseCurrency: 'VND', rateDate: '2026-12-17', rateToBase: '27650.0000', source: 'PROVIDER', isCarriedOver: false },
];

const SEED_ITEMS: AccountItem[] = [
  { id: 'b0000000-0000-4000-8000-000000000001', kind: 'AR', partnerId: PARTNER_A, branchId: BRANCH_HN, orderId: ORDER_1, currency: 'USD', originalAmount: '80000.0000', outstandingAmount: '80000.0000', baseAmount: '2033640000.0000', txnDate: '2026-12-16', dueDate: '2027-01-15', rateId: 'a0000000-0000-4000-8000-000000000001', status: 'OPEN', allocations: [] },
  { id: 'b0000000-0000-4000-8000-000000000002', kind: 'AR', partnerId: PARTNER_A, branchId: BRANCH_HN, orderId: ORDER_2, currency: 'USD', originalAmount: '20000.0000', outstandingAmount: '5000.0000', baseAmount: '508400000.0000', txnDate: '2026-12-17', dueDate: '2027-01-20', rateId: 'a0000000-0000-4000-8000-000000000002', status: 'PARTIAL', allocations: [{ paymentId: 'c0000000-0000-4000-8000-000000000001', amount: '15000.0000', rateId: 'a0000000-0000-4000-8000-000000000002', baseAmount: '381300000.0000' }] },
  { id: 'b0000000-0000-4000-8000-000000000003', kind: 'AP', partnerId: PARTNER_B, branchId: BRANCH_HN, currency: 'EUR', originalAmount: '3000.0000', outstandingAmount: '3000.0000', txnDate: '2026-12-17', rateId: 'a0000000-0000-4000-8000-000000000004', status: 'OPEN', allocations: [] },
];

const SEED_TAX: Record<string, TaxCalculationItem[]> = {
  [ORDER_1]: [
    { orderLineId: 'd0000000-0000-4000-8000-000000000001', hsCode: '8482.10', taxType: 'IMPORT_DUTY', taxRateId: 'e0000000-0000-4000-8000-000000000001', rate: '0.05', basisAmount: '2000000000.0000', taxAmount: '100000000.0000', currency: 'VND', calcDate: '2026-12-16', stage: 'ESTIMATE' },
    { orderLineId: 'd0000000-0000-4000-8000-000000000001', hsCode: '8482.10', taxType: 'VAT', taxRateId: 'e0000000-0000-4000-8000-000000000002', rate: '0.1', basisAmount: '2100000000.0000', taxAmount: '210000000.0000', currency: 'VND', calcDate: '2026-12-16', stage: 'ESTIMATE' },
  ],
  [ORDER_2]: [
    { orderLineId: 'd0000000-0000-4000-8000-000000000002', hsCode: '8537.10', taxType: 'IMPORT_DUTY', taxRateId: 'e0000000-0000-4000-8000-000000000003', rate: '0.03', basisAmount: '508400000.0000', taxAmount: '15252000.0000', currency: 'VND', calcDate: '2026-12-17', stage: 'FINAL' },
  ],
};

const SEED_TAX_RATES: TaxRateItem[] = [
  { id: 'e0000000-0000-4000-8000-000000000001', hsCode: '8482.10', taxType: 'IMPORT_DUTY', rate: '0.05', effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' },
  { id: 'e0000000-0000-4000-8000-000000000004', hsCode: '8482.10', taxType: 'IMPORT_DUTY', rate: '0.07', effectiveFrom: '2027-01-01', effectiveTo: null },
  { id: 'e0000000-0000-4000-8000-000000000002', hsCode: '8482.10', taxType: 'VAT', rate: '0.1', effectiveFrom: '2026-01-01', effectiveTo: null },
  { id: 'e0000000-0000-4000-8000-000000000003', hsCode: '8537.10', taxType: 'IMPORT_DUTY', rate: '0.03', effectiveFrom: '2026-01-01', effectiveTo: null },
];

function page<T>(items: T[], cursor: string | undefined, limit: number | undefined): CursorPage<T> {
  const size = limit ?? 20;
  const start = cursor ? Number(cursor) : 0;
  return { items: items.slice(start, start + size), nextCursor: start + size < items.length ? String(start + size) : null };
}

/**
 * Cài đặt dữ liệu mẫu: giữ trạng thái trong bộ nhớ và áp luật chính của backend:
 * tỷ giá theo ngày (mang sang khi thiếu), phân bổ thanh toán không vượt số tiền và số còn lại, biểu thuế không chồng lấn.
 */
@Injectable()
export class FixtureFinanceApi implements FinanceApi {
  private readonly access = inject(AccessContextStore);
  private readonly rates: ExchangeRateItem[] = clone(SEED_RATES);
  private readonly items: AccountItem[] = clone(SEED_ITEMS);
  private readonly taxCalcs: Record<string, TaxCalculationItem[]> = clone(SEED_TAX);
  private readonly taxRates: TaxRateItem[] = clone(SEED_TAX_RATES);
  private readonly payments: PaymentItem[] = [];
  private readonly reconFiles: ReconciliationFileItem[] = [];

  listExchangeRates(query: ExchangeRateQuery): Observable<OffsetPage<ExchangeRateItem>> {
    return defer(() => {
      const rows = this.rates
        .filter((r) => (!query.currency || r.currency === query.currency) && (!query.rateDateFrom || r.rateDate >= query.rateDateFrom) && (!query.rateDateTo || r.rateDate <= query.rateDateTo))
        .sort((a, b) => (a.rateDate < b.rateDate ? 1 : -1));
      const start = (query.page ?? 0) * (query.size ?? 20);
      return [clone({ items: rows.slice(start, start + query.size), page: query.page, size: query.size, totalItems: rows.length })];
    });
  }

  setManualExchangeRate(body: ExchangeRateWriteBody): Observable<ExchangeRateItem> {
    return defer(() => {
      const rate = parseDecimal(body.rateToBase);
      if (rate === null || rate <= 0n) {
        return throwError(() => problem(422, 'VALIDATION_FAILED', 'Tỷ giá phải dương'));
      }
      const existing = this.rates.find((r) => r.currency === body.currency && r.rateDate === body.rateDate);
      if (existing) {
        Object.assign(existing, body, { isManual: true, source: 'MANUAL', isCarriedOver: false });
        return [clone(existing)];
      }
      const created: ExchangeRateItem = { ...body, id: crypto.randomUUID(), baseCurrency: 'VND', source: 'MANUAL', isManual: true, isCarriedOver: false, fetchedAt: new Date().toISOString() };
      this.rates.push(created);
      return [clone(created)];
    });
  }

  lookupExchangeRate(currency: string, date: string): Observable<ExchangeRateItem> {
    return defer(() => {
      const candidates = this.rates.filter((r) => r.currency === currency && r.rateDate <= date);
      const best = candidates.sort((a, b) => (a.rateDate < b.rateDate ? 1 : -1))[0];
      if (!best) {
        return throwError(() => problem(404, 'RATE_NOT_FOUND', 'Không có tỷ giá'));
      }
      return [clone(best)];
    });
  }

  importExchangeRatesCsv(file: File): Observable<JobRefItem> {
    return defer(() => {
      if (!file.name.toLowerCase().endsWith('.csv')) {
        return throwError(() => problem(415, 'FILE_TYPE_NOT_ALLOWED', 'Chỉ nhận tệp CSV'));
      }
      return [{ id: crypto.randomUUID(), status: 'QUEUED' as const }];
    });
  }

  listAccountItems(query: AccountItemQuery): Observable<CursorPage<AccountItem>> {
    return defer(() => {
      const rows = this.items.filter(
        (i) =>
          (!query.branchId || i.branchId === query.branchId) &&
          (!query.kind || i.kind === query.kind) &&
          (!query.status || i.status === query.status) &&
          (!query.partnerId || i.partnerId === query.partnerId) &&
          (!query.currency || i.currency === query.currency),
      );
      return [clone(page(rows, query.cursor, query.limit))];
    });
  }

  getAccountItem(id: string): Observable<AccountItem> {
    return defer(() => {
      const item = this.items.find((i) => i.id === id);
      if (!item) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy công nợ'));
      }
      return [clone(item)];
    });
  }

  recordPayment(body: PaymentWriteBody): Observable<PaymentItem> {
    return defer(() => {
      const outstanding: Record<string, string> = {};
      for (const line of body.allocations) {
        const item = this.items.find((i) => i.id === line.accountItemId);
        if (!item) {
          return throwError(() => problem(422, 'NOT_FOUND', 'Khoản công nợ không tồn tại'));
        }
        outstanding[item.id] = item.outstandingAmount;
      }
      const error = checkAllocations(body.amount, body.allocations.map((a) => ({ accountItemId: a.accountItemId, amount: a.amount })), outstanding);
      if (error) {
        const code = error === 'EXCEEDS_OUTSTANDING' ? 'ALLOCATION_EXCEEDS_OUTSTANDING' : error === 'EXCEEDS_PAYMENT' ? 'ALLOCATION_EXCEEDS_PAYMENT' : 'VALIDATION_FAILED';
        return throwError(() => problem(422, code, 'Phân bổ không hợp lệ'));
      }
      const payment: PaymentItem = { ...clone(body), id: crypto.randomUUID(), method: 'MANUAL', reconciliationFileId: null };
      for (const line of body.allocations) {
        const item = this.items.find((i) => i.id === line.accountItemId);
        if (!item) {
          continue;
        }
        item.outstandingAmount = sumDecimal([item.outstandingAmount, `-${line.amount}`]) ?? item.outstandingAmount;
        item.allocations = [...(item.allocations ?? []), { paymentId: payment.id, amount: line.amount }];
        item.status = compareDecimal(item.outstandingAmount, '0') === 0 ? 'SETTLED' : 'PARTIAL';
      }
      this.payments.push(payment);
      return [payment];
    });
  }

  listReconciliationFiles(cursor?: string): Observable<CursorPage<ReconciliationFileItem>> {
    return defer(() => [clone(page(this.reconFiles, cursor, 20))]);
  }

  uploadReconciliationFile(file: File): Observable<ReconciliationFileItem> {
    return defer(() => {
      if (!file.name.toLowerCase().endsWith('.csv') && !file.name.toLowerCase().endsWith('.xlsx')) {
        return throwError(() => problem(422, 'RECON_FILE_INVALID', 'Tệp đối soát không đúng định dạng'));
      }
      const item: ReconciliationFileItem = { id: crypto.randomUUID(), status: 'DONE', totalRows: 3, matchedRows: 2 };
      this.reconFiles.unshift(item);
      return [clone(item)];
    });
  }

  listOrderTaxCalculations(orderId: string): Observable<TaxCalculationItem[]> {
    return defer(() => {
      if (!this.items.some((i) => i.orderId === orderId) && !this.taxCalcs[orderId]) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng'));
      }
      return [clone(this.taxCalcs[orderId] ?? [])];
    });
  }

  listTaxRates(query: TaxRateQuery): Observable<OffsetPage<TaxRateItem>> {
    return defer(() => {
      const rows = this.taxRates.filter(
        (t) => (!query.hsCode || t.hsCode.startsWith(query.hsCode)) && (!query.taxType || t.taxType === query.taxType),
      );
      const start = (query.page ?? 0) * (query.size ?? 20);
      return [clone({ items: rows.slice(start, start + query.size), page: query.page, size: query.size, totalItems: rows.length })];
    });
  }

  createTaxRate(body: TaxRateItem): Observable<TaxRateItem> {
    return defer(() => {
      const clash = this.taxRates.find((t) => t.hsCode === body.hsCode && t.taxType === body.taxType && taxRangesOverlap(t, body));
      if (clash) {
        return throwError(() => problem(409, 'TAX_RATE_OVERLAP', 'Khoảng ngày chồng lên biểu thuế đã có'));
      }
      const created: TaxRateItem = { ...clone(body), id: crypto.randomUUID(), effectiveTo: body.effectiveTo ?? null };
      this.taxRates.push(created);
      return [clone(created)];
    });
  }
}
