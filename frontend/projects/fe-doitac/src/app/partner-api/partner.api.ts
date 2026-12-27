import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type { LogisticsService, TradeService } from 'api-client';

/**
 * Kiểu dữ liệu đối tác theo contracts/openapi (trade-service, logistics-service).
 * Khai báo tay vì client sinh ra từ các schema allOf đang thiếu trường `no` và có trường giả 'false'
 * (xem ghi chú trong báo cáo). Adapter GeneratedPartnerApi ép kiểu từ phản hồi sinh ra.
 */
export type PartnerConfirmation = `${TradeService.PartnerConfirmationStatus}`;
export type PartnerDecision = `${TradeService.PartnerConfirmationWriteDecisionEnum}`;

export interface PartnerConfirmationBody {
  decision: PartnerDecision;
  /** Bắt buộc với CHANGE_REQUESTED, tối đa 1000 ký tự. */
  note?: string;
}

export interface PartnerOrderLine {
  productId: string;
  lineNo?: number;
  productSku?: string;
  hsCode?: string;
  unit?: string;
  quantity: string;
  unitPrice: string;
  lineTotal?: string;
}

export interface PartnerOrder {
  id: string;
  no: string;
  contractId: string;
  partnerId: string;
  branchId: string;
  direction: TradeService.Direction;
  currency: string;
  orderDate?: string;
  totalAmount?: string;
  rejectReason?: string | null;
  status: TradeService.OrderStatus;
  lines?: PartnerOrderLine[];
  /** Phản hồi của đối tác về đơn; thiếu nghĩa là chưa phản hồi. CONFIRMED là trạng thái cuối. */
  partnerConfirmation?: PartnerConfirmation;
  partnerNote?: string | null;
  partnerRespondedAt?: string | null;
  version?: number;
}

export interface PartnerDocumentFile {
  id: string;
  version?: number;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  /** PENDING, CLEAN hoặc INFECTED. Chỉ CLEAN mới được tải. */
  scanStatus: LogisticsService.DocumentFileScanStatusEnum | string;
}

export interface PartnerDocument {
  id: string;
  no: string;
  type: LogisticsService.DocumentType;
  orderId: string;
  partnerId?: string;
  branchId?: string;
  status: LogisticsService.DocumentStatus;
  note?: string | null;
  rejectReason?: string | null;
  /** PARTNER: do phía đối tác tạo, đối tác được tải tệp và nộp. INTERNAL hoặc thiếu: chỉ đọc. */
  source?: `${LogisticsService.DocumentSourceEnum}`;
  currentVersion?: number;
  files?: PartnerDocumentFile[];
  version?: number;
}

/** Loại chứng từ đối tác được nộp: không có tờ khai hải quan (contracts/openapi/logistics-service.yaml). */
export type PartnerDocumentType = `${LogisticsService.PartnerDocumentWriteTypeEnum}`;

export interface PartnerDocumentBody {
  type: PartnerDocumentType;
  orderId: string;
  note?: string;
}

export interface PartnerPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface PartnerOrderQuery {
  cursor?: string | null;
  limit?: number;
  status?: TradeService.OrderStatus;
}

export interface PartnerDocumentQuery {
  cursor?: string | null;
  limit?: number;
  status?: LogisticsService.DocumentStatus;
}

/**
 * Cổng dữ liệu đối tác. Ngoài đọc, đối tác chỉ ghi được hai việc: phản hồi đơn của mình (order:confirm)
 * và nộp chứng từ do phía mình tạo (document:partner_submit).
 * Backend tự giới hạn theo partnerId của tài khoản (FR-025);
 * giao diện lọc lại theo đối tác như lớp phòng thủ thứ hai.
 * Hai cài đặt: GeneratedPartnerApi (api-client) và FixturePartnerApi (dữ liệu mẫu), chọn theo <meta name="xnk-data-source">.
 */
export interface PartnerPortalApi {
  listOrders(query: PartnerOrderQuery): Observable<PartnerPage<PartnerOrder>>;
  getOrder(id: string): Observable<PartnerOrder>;
  listDocuments(query: PartnerDocumentQuery): Observable<PartnerPage<PartnerDocument>>;
  getDocument(id: string): Observable<PartnerDocument>;
  /** URL tải ký trước, hiệu lực 60 giây. Chỉ gọi khi fileDownloadAccess cho phép. */
  getFileDownloadUrl(documentId: string, fileId: string): Observable<string>;

  // Khóa idempotency do bên gọi giữ: thử lại cùng một việc dùng cùng khóa (xem IdempotentAction).
  /** Xác nhận đơn hoặc yêu cầu sửa. Đơn phải APPROVED hoặc IN_FULFILLMENT và chưa CONFIRMED, nếu không trả 409. */
  respondToOrder(id: string, body: PartnerConfirmationBody, idempotencyKey: string): Observable<PartnerOrder>;
  /** Tạo chứng từ nháp (source = PARTNER). */
  createDocument(body: PartnerDocumentBody, idempotencyKey: string): Observable<PartnerDocument>;
  /** Tải tệp cho chứng từ DRAFT hoặc REJECTED; tệp ở PENDING cho tới khi quét xong. */
  uploadDocumentFile(id: string, file: File): Observable<PartnerDocumentFile>;
  /** Nộp chứng từ. `version` là phiên bản bản ghi vừa đọc, gửi trong If-Match. */
  submitDocument(id: string, version: number, idempotencyKey: string): Observable<PartnerDocument>;
}

export const PARTNER_API = new InjectionToken<PartnerPortalApi>('PARTNER_API');
