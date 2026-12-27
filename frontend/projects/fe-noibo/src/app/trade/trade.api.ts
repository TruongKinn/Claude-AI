import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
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
  OrderImportErrorPage,
  OrderImportJob,
  OrderItem,
  OrderQuery,
  OrderWriteBody,
  WithEtag,
} from './models';

/**
 * Cổng dữ liệu hợp đồng và đơn hàng cho fe-noibo (contracts/openapi/trade-service.yaml).
 * Hai cài đặt: GeneratedTradeApi (api-client) và FixtureTradeApi (dữ liệu mẫu trong bộ nhớ).
 * Chọn theo cùng <meta name="xnk-data-source"> như danh mục (master-data).
 *
 * Quy ước: etag là giá trị ETag lấy từ GET, gửi lại nguyên văn trong If-Match.
 * Khóa idempotency của lệnh tạo do người gọi giữ để lần thử lại dùng cùng khóa;
 * các lệnh đổi trạng thái do adapter tự sinh khóa (lệnh đã gửi là bản duy nhất của thao tác đó).
 */
export interface TradeApi {
  listContracts(query: ContractQuery): Observable<OffsetPage<ContractItem>>;
  getContract(id: string): Observable<WithEtag<ContractItem>>;
  createContract(body: ContractWriteBody, idempotencyKey: string): Observable<ContractItem>;
  updateContract(id: string, etag: string, body: ContractWriteBody): Observable<ContractItem>;
  submitContract(id: string, etag: string): Observable<ContractItem>;
  approveContract(id: string, etag: string): Observable<ContractItem>;
  rejectContract(id: string, etag: string, reason: string): Observable<ContractItem>;
  cancelContract(id: string, etag: string): Observable<ContractItem>;

  listOrders(query: OrderQuery): Observable<CursorPage<OrderItem>>;
  getOrder(id: string): Observable<WithEtag<OrderItem>>;
  createOrder(body: OrderWriteBody, idempotencyKey: string): Observable<OrderItem>;
  updateOrder(id: string, etag: string, body: OrderWriteBody): Observable<OrderItem>;
  submitOrder(id: string, etag: string): Observable<OrderItem>;
  approveOrder(id: string, etag: string): Observable<OrderItem>;
  rejectOrder(id: string, etag: string, reason: string): Observable<OrderItem>;
  cancelOrder(id: string, etag: string, reason?: string): Observable<OrderItem>;

  listLettersOfCredit(query: LcQuery): Observable<CursorPage<LcItem>>;
  getLetterOfCredit(id: string): Observable<WithEtag<LcItem>>;
  createLetterOfCredit(body: LcWriteBody, idempotencyKey: string): Observable<LcItem>;
  updateLetterOfCredit(id: string, etag: string, body: LcWriteBody): Observable<LcItem>;
  /** Chuyển trạng thái; DISCREPANT và CANCELLED bắt buộc có note. */
  changeLetterOfCreditStatus(
    id: string,
    etag: string,
    toStatus: LcStatus,
    note?: string,
  ): Observable<LcItem>;

  /** Nhập đơn hàng từ XLSX: tệp tối đa 20 MB, chạy nền. idempotencyKey do người gọi giữ để thử lại an toàn. */
  startOrderImport(file: File, idempotencyKey: string): Observable<OrderImportJob>;
  listOrderImports(query?: {
    cursor?: string;
    limit?: number;
  }): Observable<CursorPage<OrderImportJob>>;
  getOrderImport(id: string): Observable<OrderImportJob>;
  listOrderImportErrors(id: string, page: number, size: number): Observable<OrderImportErrorPage>;

  /** Ngưỡng hợp đồng cần Giám đốc XNK (master-service). */
  listApprovalThresholds(): Observable<ApprovalThreshold[]>;
}

export const TRADE_API = new InjectionToken<TradeApi>('TRADE_API');
