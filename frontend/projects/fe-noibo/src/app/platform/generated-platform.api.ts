import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { PlatformService } from 'api-client';
import type { CursorPage } from '../master-data/master-data.api';
import type { ChatMessage } from '../assistant/assistant.logic';
import type { AssistantAnswer, AssistantProviders, DashboardSummary, DocumentCheckItem, NotificationPage, PlatformApi, ReportJob, ReportJobRequest, SearchHit, SearchQuery } from './platform.api';

/**
 * Cài đặt thật: gọi client sinh từ contracts/openapi/platform-service.yaml.
 * Lỗi HTTP đi qua problemDetailsInterceptor. Khóa idempotency của yêu cầu báo cáo do người gọi giữ.
 */
@Injectable()
export class GeneratedPlatformApi implements PlatformApi {
  private readonly notifications = inject(PlatformService.NotificationsApi);
  private readonly searchApi = inject(PlatformService.SearchApi);
  private readonly reports = inject(PlatformService.ReportsApi);
  private readonly assistant = inject(PlatformService.AssistantApi);
  private readonly documentChecks = inject(PlatformService.DocumentChecksApi);

  listNotifications(query: { unread?: boolean; limit?: number; cursor?: string } = {}): Observable<NotificationPage> {
    return this.notifications.listNotifications(query).pipe(
      map((page) => ({
        items: page.items,
        unreadCount: page.unreadCount,
        nextCursor: page.nextCursor ?? null,
      })),
    );
  }

  markNotificationRead(id: string): Observable<void> {
    return this.notifications.markNotificationRead({ id }).pipe(map(() => undefined));
  }

  markAllNotificationsRead(): Observable<void> {
    return this.notifications.markAllNotificationsRead().pipe(map(() => undefined));
  }

  search(query: SearchQuery): Observable<CursorPage<SearchHit>> {
    return this.searchApi
      .search({ q: query.q, types: query.types, limit: query.limit, cursor: query.cursor })
      .pipe(map((page) => ({ items: page.items as unknown as SearchHit[], nextCursor: page.nextCursor ?? null })));
  }

  listReportJobs(query: { limit?: number; cursor?: string } = {}): Observable<CursorPage<ReportJob>> {
    return this.reports
      .listReportJobs(query)
      .pipe(map((page) => ({ items: page.items as unknown as ReportJob[], nextCursor: page.nextCursor ?? null })));
  }

  createReportJob(body: ReportJobRequest, idempotencyKey: string): Observable<ReportJob> {
    const params: Record<string, unknown> = {};
    if (body.dateFrom) params['dateFrom'] = body.dateFrom;
    if (body.dateTo) params['dateTo'] = body.dateTo;
    return this.reports
      .createReportJob({
        idempotencyKey,
        reportJobWrite: { type: body.type as unknown as PlatformService.ReportJobWriteTypeEnum, params },
      })
      .pipe(map((job) => job as unknown as ReportJob));
  }

  getReportDownloadUrl(id: string): Observable<string> {
    return this.reports.getReportDownloadUrl({ id }).pipe(map((res) => res.url));
  }

  getDashboardSummary(): Observable<DashboardSummary> {
    return this.reports.getDashboardSummary();
  }

  assistantChat(messages: ChatMessage[], provider?: string): Observable<AssistantAnswer> {
    return this.assistant
      .assistantChat({
        assistantChatRequest: {
          messages: messages.map((m) => ({ role: m.role as unknown as PlatformService.AssistantChatRequestMessagesInnerRoleEnum, content: m.content })),
          ...(provider ? { provider } : {}),
        },
      })
      .pipe(map((res) => ({ reply: res.reply, toolCalls: res.toolCalls, provider: res.provider, ...(res.draft ? { draft: res.draft } : {}) })));
  }

  assistantProviders(): Observable<AssistantProviders> {
    return this.assistant.assistantProviders().pipe(map((res) => ({ providers: res.providers, defaultProvider: res.defaultProvider })));
  }

  getDocumentCheckStatus(): Observable<{ enabled: boolean }> {
    return this.documentChecks.getDocumentCheckStatus();
  }

  listDocumentChecks(documentId: string): Observable<DocumentCheckItem[]> {
    return this.documentChecks.listDocumentChecks({ documentId }) as unknown as Observable<DocumentCheckItem[]>;
  }

  runDocumentCheck(documentId: string): Observable<DocumentCheckItem> {
    return this.documentChecks.runDocumentCheck({ documentCheckRequest: { documentId } }) as unknown as Observable<DocumentCheckItem>;
  }
}
