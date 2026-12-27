import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { MasterService, TradeService } from 'api-client';
import type { TradeApi } from './trade.api';
import type {
  ApprovalThreshold,
  ContractItem,
  ContractQuery,
  ContractWriteBody,
  CursorPage,
  OffsetPage,
  LcItem,
  LcQuery,
  LcStatus,
  LcWriteBody,
  OrderItem,
  OrderQuery,
  OrderImportErrorPage,
  OrderImportJob,
  OrderWriteBody,
  WithEtag,
} from './models';

type ContractWrite = TradeService.ContractWrite;
type OrderWrite = TradeService.OrderWrite;

/**
 * Cài đặt thật: gọi client sinh từ contracts/openapi/trade-service.yaml (và master-service cho ngưỡng duyệt).
 * Lỗi HTTP đi qua problemDetailsInterceptor. Khóa idempotency của lệnh đổi trạng thái được sinh mới cho mỗi thao tác.
 */
@Injectable()
export class GeneratedTradeApi implements TradeApi {
  private readonly contracts = inject(TradeService.ContractsApi);
  private readonly orders = inject(TradeService.OrdersApi);
  private readonly lettersOfCredit = inject(TradeService.LettersOfCreditApi);
  private readonly tax = inject(MasterService.TaxApi);
  private readonly imports = inject(TradeService.OrderImportsApi);

  listContracts(query: ContractQuery): Observable<OffsetPage<ContractItem>> {
    return this.contracts
      .listContracts({ ...query } as TradeService.ListContractsRequestParams)
      .pipe(
        map((res) => ({
          items: res.items as ContractItem[],
          page: res.page,
          size: res.size,
          totalItems: res.totalItems,
        })),
      );
  }

  getContract(id: string): Observable<WithEtag<ContractItem>> {
    return this.contracts
      .getContract({ id }, 'response')
      .pipe(map((res) => ({ value: res.body as ContractItem, etag: res.headers.get('ETag') })));
  }

  createContract(body: ContractWriteBody, idempotencyKey: string): Observable<ContractItem> {
    return this.contracts.createContract({
      idempotencyKey,
      contractWrite: body as ContractWrite,
    }) as Observable<ContractItem>;
  }

  updateContract(id: string, etag: string, body: ContractWriteBody): Observable<ContractItem> {
    return this.contracts.updateContract({
      id,
      ifMatch: etag,
      contractWrite: body as ContractWrite,
    }) as Observable<ContractItem>;
  }

  submitContract(id: string, etag: string): Observable<ContractItem> {
    return this.contracts.submitContract({
      id,
      ifMatch: etag,
      idempotencyKey: crypto.randomUUID(),
    }) as Observable<ContractItem>;
  }

  approveContract(id: string, etag: string): Observable<ContractItem> {
    return this.contracts.approveContract({
      id,
      ifMatch: etag,
      idempotencyKey: crypto.randomUUID(),
    }) as Observable<ContractItem>;
  }

  rejectContract(id: string, etag: string, reason: string): Observable<ContractItem> {
    return this.contracts.rejectContract({
      id,
      ifMatch: etag,
      rejectRequest: { reason },
    }) as Observable<ContractItem>;
  }

  cancelContract(id: string, etag: string): Observable<ContractItem> {
    return this.contracts.cancelContract({ id, ifMatch: etag }) as Observable<ContractItem>;
  }

  listOrders(query: OrderQuery): Observable<CursorPage<OrderItem>> {
    return this.orders
      .listOrders({ ...query } as TradeService.ListOrdersRequestParams)
      .pipe(
        map((page) => ({ items: page.items as OrderItem[], nextCursor: page.nextCursor ?? null })),
      );
  }

  getOrder(id: string): Observable<WithEtag<OrderItem>> {
    return this.orders
      .getOrder({ id }, 'response')
      .pipe(map((res) => ({ value: res.body as OrderItem, etag: res.headers.get('ETag') })));
  }

  createOrder(body: OrderWriteBody, idempotencyKey: string): Observable<OrderItem> {
    return this.orders.createOrder({
      idempotencyKey,
      orderWrite: body as OrderWrite,
    }) as Observable<OrderItem>;
  }

  updateOrder(id: string, etag: string, body: OrderWriteBody): Observable<OrderItem> {
    return this.orders.updateOrder({
      id,
      ifMatch: etag,
      orderWrite: body as OrderWrite,
    }) as Observable<OrderItem>;
  }

  submitOrder(id: string, etag: string): Observable<OrderItem> {
    return this.orders.submitOrder({
      id,
      ifMatch: etag,
      idempotencyKey: crypto.randomUUID(),
    }) as Observable<OrderItem>;
  }

  approveOrder(id: string, etag: string): Observable<OrderItem> {
    return this.orders.approveOrder({
      id,
      ifMatch: etag,
      idempotencyKey: crypto.randomUUID(),
    }) as Observable<OrderItem>;
  }

  rejectOrder(id: string, etag: string, reason: string): Observable<OrderItem> {
    return this.orders.rejectOrder({
      id,
      ifMatch: etag,
      rejectRequest: { reason },
    }) as Observable<OrderItem>;
  }

  cancelOrder(id: string, etag: string, reason?: string): Observable<OrderItem> {
    return this.orders.cancelOrder({
      id,
      ifMatch: etag,
      cancelOrderRequest: reason ? { reason } : undefined,
    }) as Observable<OrderItem>;
  }

  listLettersOfCredit(query: LcQuery): Observable<CursorPage<LcItem>> {
    return this.lettersOfCredit
      .listLettersOfCredit({ ...query } as TradeService.ListLettersOfCreditRequestParams)
      .pipe(
        map((page) => ({ items: page.items as LcItem[], nextCursor: page.nextCursor ?? null })),
      );
  }

  getLetterOfCredit(id: string): Observable<WithEtag<LcItem>> {
    return this.lettersOfCredit
      .getLetterOfCredit({ id }, 'response')
      .pipe(map((res) => ({ value: res.body as LcItem, etag: res.headers.get('ETag') })));
  }

  createLetterOfCredit(body: LcWriteBody, idempotencyKey: string): Observable<LcItem> {
    return this.lettersOfCredit.createLetterOfCredit({
      idempotencyKey,
      letterOfCreditWrite: body,
    }) as Observable<LcItem>;
  }

  updateLetterOfCredit(id: string, etag: string, body: LcWriteBody): Observable<LcItem> {
    return this.lettersOfCredit.updateLetterOfCredit({
      id,
      ifMatch: etag,
      letterOfCreditWrite: body,
    }) as Observable<LcItem>;
  }

  changeLetterOfCreditStatus(
    id: string,
    etag: string,
    toStatus: LcStatus,
    note?: string,
  ): Observable<LcItem> {
    return this.lettersOfCredit.changeLetterOfCreditStatus({
      id,
      ifMatch: etag,
      idempotencyKey: crypto.randomUUID(),
      lcStatusChange: { toStatus: toStatus as TradeService.LcStatus, note },
    }) as Observable<LcItem>;
  }

  listApprovalThresholds(): Observable<ApprovalThreshold[]> {
    return this.tax.listApprovalThresholds() as Observable<ApprovalThreshold[]>;
  }

  startOrderImport(file: File, idempotencyKey: string): Observable<OrderImportJob> {
    return this.imports.startOrderImport({ idempotencyKey, file }) as Observable<OrderImportJob>;
  }

  listOrderImports(
    query: { cursor?: string; limit?: number } = {},
  ): Observable<CursorPage<OrderImportJob>> {
    return this.imports
      .listOrderImports(query)
      .pipe(
        map((page) => ({
          items: page.items as OrderImportJob[],
          nextCursor: page.nextCursor ?? null,
        })),
      );
  }

  getOrderImport(id: string): Observable<OrderImportJob> {
    return this.imports.getOrderImport({ id }) as Observable<OrderImportJob>;
  }

  listOrderImportErrors(id: string, page: number, size: number): Observable<OrderImportErrorPage> {
    return this.imports.listOrderImportErrors({
      id,
      page,
      size,
    }) as Observable<OrderImportErrorPage>;
  }
}
