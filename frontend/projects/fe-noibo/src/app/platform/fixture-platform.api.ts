import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, of, throwError } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import type { CursorPage } from '../master-data/master-data.api';
import type { ChatMessage } from '../assistant/assistant.logic';
import type {
  AssistantAnswer,
  AssistantProviders,
  DashboardSummary,
  DocumentCheckItem,
  NotificationItem,
  NotificationPage,
  PlatformApi,
  ReportJob,
  ReportJobRequest,
  SearchHit,
  SearchQuery,
} from './platform.api';

/** Dữ liệu mẫu trong bộ nhớ, chỉ để xem giao diện khi chưa có backend. Không chứa thông tin thật. */
const SEED_NOTIFICATIONS: NotificationItem[] = [
  {
    id: '90000000-0000-4000-8000-000000000001',
    type: 'document.rejected',
    title: 'Chứng từ bị từ chối',
    body: 'Hóa đơn thương mại CI-0042 bị từ chối: thiếu chữ ký',
    link: '/documents/50000000-0000-4000-8000-000000000042',
    createdAt: '2026-12-17T08:30:00Z',
    readAt: null,
  },
  {
    id: '90000000-0000-4000-8000-000000000002',
    type: 'order.approved',
    title: 'Đơn hàng đã duyệt',
    body: 'Đơn DH-2026-0007 đã được Giám đốc XNK duyệt',
    link: '/orders/60000000-0000-4000-8000-000000000007',
    createdAt: '2026-12-16T15:10:00Z',
    readAt: '2026-12-16T16:00:00Z',
  },
];

const SEED_HITS: SearchHit[] = [
  { type: 'order', id: '60000000-0000-4000-8000-000000000007', title: 'DH-2026-0007 · Thiết bị đo', status: 'APPROVED', highlights: ['…thiết bị đo lường…'], score: 9.2 },
  { type: 'order', id: '60000000-0000-4000-8000-000000000008', title: 'DH-2026-0008 · Linh kiện điện tử', status: 'DRAFT', highlights: [], score: 7.1 },
  { type: 'document', id: '50000000-0000-4000-8000-000000000042', title: 'CI-0042 · Hóa đơn thương mại', status: 'REJECTED', highlights: ['…thiếu chữ ký…'], score: 8.4 },
  { type: 'partner', id: '10000000-0000-4000-8000-00000000000a', title: 'Công ty đối tác A', status: 'ACTIVE', highlights: [], score: 6.0 },
];

const DASHBOARD_COUNTERS: { key: string; value: number }[] = [
  { key: 'contracts.pending_approval', value: 2 },
  { key: 'orders.pending_approval', value: 3 },
  { key: 'orders.open', value: 11 },
  { key: 'documents.draft', value: 4 },
  { key: 'documents.pending_approval', value: 5 },
  { key: 'documents.rejected', value: 1 },
  { key: 'shipments.in_transit', value: 6 },
  { key: 'stock.low', value: 2 },
  { key: 'receivables.overdue', value: 3 },
  { key: 'payables.due_soon', value: 4 },
  { key: 'rates.missing_today', value: 1 },
];

function problem(httpStatus: number, code: string, title: string): ApiProblemError {
  return new ApiProblemError({ status: httpStatus, code, title, detail: title }, httpStatus);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Cài đặt dữ liệu mẫu. Không thay thế bộ lọc phạm vi của backend: chỉ mô phỏng để xem giao diện. */
@Injectable()
export class FixturePlatformApi implements PlatformApi {
  private readonly access = inject(AccessContextStore);
  private readonly notifications = SEED_NOTIFICATIONS.map((n) => ({ ...n }));
  private readonly documentChecks: DocumentCheckItem[] = [];
  private readonly reports: ReportJob[] = [
    { id: '70000000-0000-4000-8000-000000000001', type: 'ORDERS', status: 'DONE', createdAt: '2026-12-15T02:00:00Z', finishedAt: '2026-12-15T02:03:00Z' },
    { id: '70000000-0000-4000-8000-000000000002', type: 'SHIPMENTS', status: 'RUNNING', createdAt: '2026-12-17T09:00:00Z' },
    { id: '70000000-0000-4000-8000-000000000003', type: 'TAX', status: 'FAILED', error: 'Dữ liệu thuế thiếu biểu', createdAt: '2026-12-14T10:00:00Z', finishedAt: '2026-12-14T10:01:00Z' },
  ];

  listNotifications(query: { unread?: boolean; limit?: number; cursor?: string } = {}): Observable<NotificationPage> {
    return defer(() => {
      const unreadCount = this.notifications.filter((n) => !n.readAt).length;
      const rows = query.unread ? this.notifications.filter((n) => !n.readAt) : this.notifications;
      return of({ items: clone(rows), unreadCount, nextCursor: null });
    });
  }

  markNotificationRead(id: string): Observable<void> {
    return defer(() => {
      const n = this.notifications.find((x) => x.id === id);
      if (!n) return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy thông báo'));
      n.readAt ??= new Date().toISOString();
      return of(undefined);
    });
  }

  markAllNotificationsRead(): Observable<void> {
    return defer(() => {
      const now = new Date().toISOString();
      this.notifications.forEach((n) => (n.readAt ??= now));
      return of(undefined);
    });
  }

  search(query: SearchQuery): Observable<CursorPage<SearchHit>> {
    return defer(() => {
      const q = query.q.trim().toLocaleLowerCase('vi');
      if (q.length < 2) return throwError(() => problem(400, 'VALIDATION_FAILED', 'Từ khóa cần ít nhất 2 ký tự'));
      const hits = SEED_HITS.filter(
        (h) => (!query.types?.length || query.types.includes(h.type as never)) && h.title.toLocaleLowerCase('vi').includes(q),
      );
      return of({ items: clone(hits), nextCursor: null });
    });
  }

  listReportJobs(): Observable<CursorPage<ReportJob>> {
    return defer(() => of({ items: clone(this.reports), nextCursor: null }));
  }

  createReportJob(body: ReportJobRequest): Observable<ReportJob> {
    return defer(() => {
      const job: ReportJob = {
        id: crypto.randomUUID(),
        type: body.type,
        status: 'QUEUED',
        createdAt: new Date().toISOString(),
      };
      this.reports.unshift(job);
      // Mô phỏng job chạy nền: sau vài giây báo cáo sẵn sàng.
      setTimeout(() => (job.status = 'DONE'), 4000);
      return of(clone(job));
    });
  }

  getReportDownloadUrl(id: string): Observable<string> {
    return defer(() => {
      const job = this.reports.find((r) => r.id === id);
      if (!job) return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy báo cáo'));
      if (job.status !== 'DONE') return throwError(() => problem(409, 'REPORT_NOT_READY', 'Báo cáo chưa sẵn sàng'));
      return of(`about:blank#${job.id}`);
    });
  }

  getDashboardSummary(): Observable<DashboardSummary> {
    return defer(() =>
      of({
        role: this.access.user()?.roles[0] ?? '',
        generatedAt: new Date().toISOString(),
        counters: DASHBOARD_COUNTERS.map((c) => ({ key: c.key, value: c.value })),
        series: [],
      }),
    );
  }

  assistantProviders(): Observable<AssistantProviders> {
    return of({
      providers: [
        { id: 'claude', label: 'Claude', model: 'claude-mau', available: true },
        { id: 'gemini', label: 'Gemini', model: 'gemini-mau', available: false },
      ],
      defaultProvider: 'claude',
    });
  }

  assistantChat(messages: ChatMessage[], provider?: string): Observable<AssistantAnswer> {
    return defer(() => {
      const last = [...messages].reverse().find((m) => m.role === 'user');
      if (!last) return throwError(() => problem(400, 'VALIDATION_FAILED', 'Cần ít nhất một tin nhắn'));
      if (provider === 'gemini') return throwError(() => problem(400, 'VALIDATION_FAILED', 'Nhà cung cấp chưa có khóa API'));
      return of({
        reply: `Đây là câu trả lời mẫu (chế độ dữ liệu mẫu, chưa có trợ lý thật) cho: "${last.content}"`,
        toolCalls: [{ tool: 'search_orders', ok: true }],
        provider: provider ?? 'claude',
      });
    });
  }

  getDocumentCheckStatus(): Observable<{ enabled: boolean }> {
    return of({ enabled: true });
  }

  listDocumentChecks(documentId: string): Observable<DocumentCheckItem[]> {
    return defer(() => of(clone(this.documentChecks.filter((c) => c.documentId === documentId))));
  }

  runDocumentCheck(documentId: string): Observable<DocumentCheckItem> {
    return defer(() => {
      const check: DocumentCheckItem = {
        id: crypto.randomUUID(),
        documentId,
        documentVersion: 1,
        result: 'MISMATCHED',
        provider: 'claude',
        model: 'claude-mau',
        extractedNumber: 'INV-MAU-01',
        extractedCurrency: 'USD',
        extractedTotal: '1250.00',
        lines: [{ description: 'Hàng mẫu', sku: 'SP-001', quantity: '100', unitPrice: '12.50', lineTotal: '1250.00' }],
        findings: [
          { severity: 'MISMATCH', code: 'QUANTITY', field: 'SP-001', expected: '120', actual: '100', message: 'Số lượng khác với đơn hàng (dữ liệu mẫu)' },
        ],
        createdAt: new Date().toISOString(),
      };
      this.documentChecks.unshift(check);
      return of(clone(check)).pipe(delay(800));
    });
  }
}
