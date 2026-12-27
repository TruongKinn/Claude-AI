import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type { PlatformService } from 'api-client';
import type { CursorPage } from '../master-data/master-data.api';
import type { ChatMessage, OrderDraft, ProviderInfo } from '../assistant/assistant.logic';

/** Kiểu dữ liệu của platform-service (contracts/openapi/platform-service.yaml), đặt tên ngắn cho fe-noibo. */
export type NotificationItem = PlatformService.Notification;
export type SearchType = 'order' | 'document' | 'partner';
export type ReportJobStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';
export type ReportJobType = 'ORDERS' | 'DOCUMENTS' | 'SHIPMENTS' | 'STOCK' | 'RECEIVABLES_PAYABLES' | 'TAX';
export type DashboardSummary = PlatformService.DashboardSummary;

/** Câu trả lời của trợ lý XNK: văn bản thuần và danh sách công cụ đã gọi (chỉ tên và kết quả ok). */
export interface AssistantAnswer {
  reply: string;
  toolCalls: { tool: string; ok: boolean }[];
  /** Mã nhà cung cấp đã trả lời. */
  provider: string;
  /** Nháp đơn hàng (chỉ có khi trợ lý gọi draft_order thành công). */
  draft?: OrderDraft;
}

/** Danh sách nhà cung cấp model của trợ lý và mã mặc định (null khi chưa có khóa nào). */
export interface AssistantProviders {
  providers: ProviderInfo[];
  defaultProvider: string | null;
}

export type DocumentCheckResult = 'MATCHED' | 'MISMATCHED' | 'INCONCLUSIVE';
export type DocumentCheckFindingCode =
  | 'CURRENCY'
  | 'TOTAL'
  | 'LINE_MISSING'
  | 'LINE_EXTRA'
  | 'QUANTITY'
  | 'UNIT_PRICE'
  | 'LINE_TOTAL'
  | 'CROSS_DOCUMENT_QUANTITY'
  | 'UNREADABLE';

/** Một điểm lệch hoặc cảnh báo. Mọi chuỗi có thể bắt nguồn từ tệp của đối tác: chỉ hiện dạng văn bản thuần. */
export interface DocumentCheckFinding extends Omit<PlatformService.DocumentCheckFinding, 'severity' | 'code'> {
  severity: 'MISMATCH' | 'WARNING';
  code: DocumentCheckFindingCode;
}

/** Một lần AI đọc chứng từ và so với đơn hàng: chỉ để tham khảo. */
export interface DocumentCheckItem extends Omit<PlatformService.DocumentCheck, 'result' | 'findings'> {
  result: DocumentCheckResult;
  findings: DocumentCheckFinding[];
}

/** Kết quả tìm kiếm: loại dùng chuỗi cố định của fe-noibo (enum sinh ra không gán trực tiếp được từ chuỗi). */
export interface SearchHit extends Omit<PlatformService.SearchHit, 'type'> {
  type: SearchType;
}

/** Job báo cáo: status dùng chuỗi cố định của fe-noibo. */
export interface ReportJob extends Omit<PlatformService.ReportJob, 'status'> {
  status: ReportJobStatus;
}

export interface NotificationPage {
  items: NotificationItem[];
  unreadCount: number;
  nextCursor: string | null;
}

export interface SearchQuery {
  q: string;
  types?: SearchType[];
  limit?: number;
  cursor?: string;
}

export interface ReportJobRequest {
  type: ReportJobType;
  /** Khoảng ngày (YYYY-MM-DD). Backend luôn thu hẹp theo phạm vi của người gọi. */
  dateFrom?: string;
  dateTo?: string;
}

/**
 * Cổng dữ liệu platform-service cho fe-noibo: thông báo, tìm kiếm, báo cáo, bảng điều khiển.
 * Hai cài đặt: GeneratedPlatformApi (api-client) và FixturePlatformApi (dữ liệu mẫu), chọn theo xnk-data-source.
 */
export interface PlatformApi {
  listNotifications(query?: { unread?: boolean; limit?: number; cursor?: string }): Observable<NotificationPage>;
  markNotificationRead(id: string): Observable<void>;
  markAllNotificationsRead(): Observable<void>;

  search(query: SearchQuery): Observable<CursorPage<SearchHit>>;

  listReportJobs(query?: { limit?: number; cursor?: string }): Observable<CursorPage<ReportJob>>;
  createReportJob(body: ReportJobRequest, idempotencyKey: string): Observable<ReportJob>;
  /** URL tải ký trước, hiệu lực 60 giây. Chỉ gọi khi job DONE. */
  getReportDownloadUrl(id: string): Observable<string>;

  getDashboardSummary(): Observable<DashboardSummary>;

  /** Hỏi trợ lý XNK (chỉ đọc). Gửi toàn bộ lịch sử hội thoại, tối đa 20 tin; provider bỏ trống = mặc định của server. */
  assistantChat(messages: ChatMessage[], provider?: string): Observable<AssistantAnswer>;
  /** Các nhà cung cấp model (kèm trạng thái đã có khóa API) và mã mặc định. */
  assistantProviders(): Observable<AssistantProviders>;

  /** Tính năng AI đối chiếu chứng từ có đang bật không (document:read). */
  getDocumentCheckStatus(): Observable<{ enabled: boolean }>;
  /** Các lần đối chiếu của một chứng từ, mới nhất trước (document:read). */
  listDocumentChecks(documentId: string): Observable<DocumentCheckItem[]>;
  /** Gửi tệp chứng từ cho AI đọc rồi so với đơn (document:download). Có thể mất tới một phút. */
  runDocumentCheck(documentId: string): Observable<DocumentCheckItem>;
}

export const PLATFORM_API = new InjectionToken<PlatformApi>('PLATFORM_API');

/**
 * Bật kênh WebSocket thời gian thực. Chỉ bật ở chế độ api; chế độ fixture không mở kết nối.
 */
export const PLATFORM_REALTIME = new InjectionToken<boolean>('PLATFORM_REALTIME');
