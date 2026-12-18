import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type { LogisticsService, TradeService } from 'api-client';

/**
 * Kiểu dữ liệu đối tác theo contracts/openapi (trade-service, logistics-service).
 * Khai báo tay vì client sinh ra từ các schema allOf đang thiếu trường `no` và có trường giả 'false'
 * (xem ghi chú trong báo cáo). Adapter GeneratedPartnerApi ép kiểu từ phản hồi sinh ra.
 */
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
  currentVersion?: number;
  files?: PartnerDocumentFile[];
  version?: number;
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
 * Cổng dữ liệu đối tác (chỉ đọc). Backend tự giới hạn theo partnerId của tài khoản (FR-025);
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
}

export const PARTNER_API = new InjectionToken<PartnerPortalApi>('PARTNER_API');
