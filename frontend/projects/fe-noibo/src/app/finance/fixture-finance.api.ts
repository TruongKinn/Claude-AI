import { Injectable, inject } from '@angular/core';
import { Observable, defer, throwError } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import type { FinanceApi } from './finance.api';
import type {
  AccountAgingQuery,
  AccountAgingResult,
  AccountItem,
  AccountItemQuery,
  AgingRowItem,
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
import { agingBucketOf } from './ledger/aging.logic';
import { isOpenItem } from './ledger/due-date.logic';
import { checkAllocations } from './ledger/ledger.logic';
import { taxRangesOverlap } from './tax/tax.logic';
import { daysBetween } from '../trade/lc/lc.logic';
import { compareDecimal, lineTotal, parseDecimal, sumDecimal, todayInVietnam } from '../trade/trade.logic';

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
  { id: 'b0000000-0000-4000-8000-000000000001', kind: 'AR', partnerId: PARTNER_A, branchId: BRANCH_HN, orderId: ORDER_1, currency: 'USD', originalAmount: '80000.0000', outstandingAmount: '80000.0000', baseAmount: '2033640000.0000', txnDate: '2026-12-16', dueDate: '2027-01-15', installmentNo: 1, installmentCount: 1, rateId: 'a0000000-0000-4000-8000-000000000001', status: 'OPEN', allocations: [] },
  { id: 'b0000000-0000-4000-8000-000000000002', kind: 'AR', partnerId: PARTNER_A, branchId: BRANCH_HN, orderId: ORDER_2, currency: 'USD', originalAmount: '20000.0000', outstandingAmount: '5000.0000', baseAmount: '508400000.0000', txnDate: '2026-12-17', dueDate: '2027-01-20', rateId: 'a0000000-0000-4000-8000-000000000002', status: 'PARTIAL', allocations: [{ paymentId: 'c0000000-0000-4000-8000-000000000001', amount: '15000.0000', rateId: 'a0000000-0000-4000-8000-000000000002', baseAmount: '381300000.0000' }] },
  { id: 'b0000000-0000-4000-8000-000000000003', kind: 'AP', partnerId: PARTNER_B, branchId: BRANCH_HN, currency: 'EUR', originalAmount: '3000.0000', outstandingAmount: '3000.0000', txnDate: '2026-12-17', rateId: 'a0000000-0000-4000-8000-000000000004', status: 'OPEN', allocations: [] },
  { id: 'b0000000-0000-4000-8000-000000000004', kind: 'AP', partnerId: PARTNER_A, branchId: BRANCH_HN, orderId: ORDER_1, currency: 'USD', originalAmount: '1365.0000', outstandingAmount: '1365.0000', baseAmount: '34671682.5000', txnDate: '2026-11-05', dueDate: '2026-11-05', installmentNo: 1, installmentCount: 2, dueTrigger: 'ORDER_DATE', dueDays: 0, status: 'OPEN', allocations: [] },
  { id: 'b0000000-0000-4000-8000-000000000005', kind: 'AP', partnerId: PARTNER_A, branchId: BRANCH_HN, orderId: ORDER_1, currency: 'USD', originalAmount: '3185.0000', outstandingAmount: '3185.0000', baseAmount: '80900592.5000', txnDate: '2026-11-05', dueDate: null, installmentNo: 2, installmentCount: 2, dueTrigger: 'BL_DATE', dueDays: 30, status: 'OPEN', allocations: [] },
];

const SEED_COSTS: OrderCostItem[] = [
  { id: 'f0000000-0000-4000-8000-000000000001', orderId: ORDER_1, costType: 'FREIGHT', currency: 'USD', amount: '200.0000', baseAmount: '5080100.0000', costDate: '2026-12-16', note: 'Cước tàu', voided: false, createdAt: '2026-12-16T03:00:00Z' },
  { id: 'f0000000-0000-4000-8000-000000000002', orderId: ORDER_1, costType: 'PORT', currency: 'VND', amount: '1500000.0000', baseAmount: '1500000.0000', costDate: '2026-12-17', note: null, voided: true, voidReason: 'Ghi trùng', createdAt: '2026-12-17T03:00:00Z' },
];

/** Tiền hàng và thuế nhập khẩu mẫu (VND) của đơn nhập; phần chi phí cộng từ danh sách chi phí. */
const SEED_GOODS = { productId: '30000000-0000-4000-8000-000000000001', quantity: '100.0000', goodsValue: '115572275.0000', importDuty: '5778613.7500' };

/** Đơn xuất mẫu: một đơn đủ số liệu, một đơn thiếu giá nhập. */
const SEED_PROFITS: OrderProfitItem[] = [
  { orderId: '50000000-0000-4000-8000-000000000011', orderNo: 'DH-2026-0011', partnerId: PARTNER_B, branchId: BRANCH_HN, orderDate: '2026-12-18', baseCurrency: 'VND', complete: true, revenue: '150000000.0000', costOfGoods: '126430988.7500', costs: '3000000.0000', profit: '20569011.2500', marginPercent: '13.71', missingCostProductIds: [] },
  { orderId: '50000000-0000-4000-8000-000000000012', orderNo: 'DH-2026-0012', partnerId: PARTNER_B, branchId: BRANCH_HN, orderDate: '2026-12-10', baseCurrency: 'VND', complete: false, revenue: '64000000.0000', costOfGoods: null, costs: '0.0000', profit: null, marginPercent: null, missingCostProductIds: ['30000000-0000-4000-8000-000000000002'] },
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
  private readonly costs: OrderCostItem[] = clone(SEED_COSTS);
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
          (!query.currency || i.currency === query.currency) &&
          (!query.overdue || (isOpenItem(i) && !!i.dueDate && i.dueDate < todayInVietnam())),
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

  getAccountAging(query: AccountAgingQuery): Observable<AccountAgingResult> {
    return defer(() => {
      const asOf = todayInVietnam();
      const rows = new Map<string, AgingRowItem>();
      for (const i of this.items) {
        if (!isOpenItem(i) || (query.kind && i.kind !== query.kind) || (query.branchId && i.branchId !== query.branchId)) {
          continue;
        }
        const key = `${i.kind}|${i.partnerId}|${i.currency}`;
        const zero = '0.0000';
        const row = rows.get(key) ?? {
          partnerId: i.partnerId, currency: i.currency, kind: i.kind,
          notDue: zero, days1To30: zero, days31To60: zero, days61To90: zero, daysOver90: zero, noDueDate: zero, total: zero,
        };
        const bucket = agingBucketOf(i.dueDate ? daysBetween(i.dueDate, asOf) : null);
        row[bucket] = sumDecimal([row[bucket], i.outstandingAmount]) ?? row[bucket];
        row.total = sumDecimal([row.total, i.outstandingAmount]) ?? row.total;
        rows.set(key, row);
      }
      return [{ asOf, rows: [...rows.values()] }];
    });
  }

  setAccountItemDueDate(id: string, body: DueDateBody): Observable<AccountItem> {
    return defer(() => {
      const item = this.items.find((i) => i.id === id);
      if (!item) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy công nợ'));
      }
      if (!isOpenItem(item)) {
        return throwError(() => problem(409, 'INVALID_STATE_TRANSITION', 'Khoản công nợ đã đóng'));
      }
      item.dueDate = body.dueDate;
      return [clone(item)];
    });
  }

  listOrderCosts(orderId: string): Observable<OrderCostItem[]> {
    return defer(() =>
      this.knowsOrder(orderId)
        ? [clone(this.costs.filter((c) => c.orderId === orderId))]
        : throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng')),
    );
  }

  createOrderCost(orderId: string, body: OrderCostBody): Observable<OrderCostItem> {
    return defer(() => {
      if (!this.knowsOrder(orderId)) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng'));
      }
      const rate = this.rates
        .filter((r) => r.currency === body.currency && r.rateDate <= body.costDate)
        .sort((a, b) => (a.rateDate < b.rateDate ? 1 : -1))[0];
      const rateToBase = body.currency === 'VND' ? '1' : rate?.rateToBase;
      const baseAmount = rateToBase ? lineTotal(body.amount, rateToBase, 4) : null;
      if (!baseAmount) {
        return throwError(() => problem(422, 'RATE_NOT_FOUND', 'Không có tỷ giá'));
      }
      const created: OrderCostItem = { ...clone(body), id: crypto.randomUUID(), orderId, baseAmount, voided: false, createdAt: new Date().toISOString() };
      this.costs.push(created);
      return [clone(created)];
    });
  }

  voidOrderCost(orderId: string, costId: string, reason: string): Observable<OrderCostItem> {
    return defer(() => {
      const cost = this.costs.find((c) => c.id === costId && c.orderId === orderId);
      if (!cost) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy khoản chi phí'));
      }
      if (cost.voided) {
        return throwError(() => problem(409, 'INVALID_STATE_TRANSITION', 'Khoản chi phí đã hủy'));
      }
      cost.voided = true;
      cost.voidReason = reason;
      return [clone(cost)];
    });
  }

  /** Bản mẫu chỉ có dòng hàng của đơn 1; đơn khác trả complete=false như đơn duyệt trước chức năng này. */
  getOrderLandedCost(orderId: string): Observable<LandedCostItem> {
    return defer(() => {
      if (!this.knowsOrder(orderId)) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng'));
      }
      const costs = sumDecimal(this.costs.filter((c) => c.orderId === orderId && !c.voided).map((c) => c.baseAmount)) ?? '0.0000';
      if (orderId !== ORDER_1) {
        const none = '0.0000';
        return [{ orderId, baseCurrency: 'VND', complete: false, taxStage: 'NONE' as const, goodsValue: none, costs, importDuty: none, landedTotal: costs, lines: [] }];
      }
      const { productId, quantity, goodsValue, importDuty } = SEED_GOODS;
      const landedTotal = sumDecimal([goodsValue, costs, importDuty]) ?? goodsValue;
      // Số lượng mẫu là 100 nên giá một đơn vị là tổng nhân 0.01.
      const landedUnitCost = lineTotal(landedTotal, '0.01', 4) ?? '0';
      return [{
        orderId, baseCurrency: 'VND', complete: true, taxStage: 'ESTIMATE' as const, goodsValue, costs, importDuty, landedTotal,
        lines: [{ lineNo: 1, productId, quantity, goodsValue, allocatedCost: costs, importDuty, landedTotal, landedUnitCost }],
      }];
    });
  }

  getOrderProfit(orderId: string): Observable<OrderProfitItem> {
    return defer(() => {
      const found = SEED_PROFITS.find((p) => p.orderId === orderId);
      return found ? [clone(found)] : throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng'));
    });
  }

  listOrderProfits(query: OrderProfitQuery): Observable<CursorPage<OrderProfitItem>> {
    return defer(() => {
      const rows = SEED_PROFITS.filter(
        (p) =>
          (!query.branchId || p.branchId === query.branchId) &&
          (!query.from || (p.orderDate !== null && p.orderDate >= query.from)) &&
          (!query.to || (p.orderDate !== null && p.orderDate <= query.to)),
      );
      return [clone(page(rows, query.cursor, query.limit))];
    });
  }

  private knowsOrder(orderId: string): boolean {
    return this.items.some((i) => i.orderId === orderId) || SEED_PROFITS.some((p) => p.orderId === orderId);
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
