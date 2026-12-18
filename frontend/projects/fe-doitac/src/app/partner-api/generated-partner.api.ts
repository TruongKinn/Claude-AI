import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { map } from 'rxjs';
import { LogisticsService, TradeService } from 'api-client';
import type {
  PartnerDocument,
  PartnerDocumentQuery,
  PartnerOrder,
  PartnerOrderQuery,
  PartnerPage,
  PartnerPortalApi,
} from './partner.api';

/**
 * Cài đặt thật: gọi client sinh từ contracts/openapi (trade-service và logistics-service).
 * Lỗi HTTP đi qua problemDetailsInterceptor; token đính kèm bởi authInterceptor.
 * Ép kiểu có chủ đích: client sinh ra thiếu trường (xem partner.api.ts).
 */
@Injectable()
export class GeneratedPartnerApi implements PartnerPortalApi {
  private readonly orders = inject(TradeService.OrdersApi);
  private readonly documents = inject(LogisticsService.DocumentsApi);

  listOrders(query: PartnerOrderQuery): Observable<PartnerPage<PartnerOrder>> {
    return this.orders
      .listOrders({ cursor: query.cursor ?? undefined, status: query.status, limit: query.limit ?? 20 })
      .pipe(map((page) => ({ items: page.items as unknown as PartnerOrder[], nextCursor: page.nextCursor ?? null })));
  }

  getOrder(id: string): Observable<PartnerOrder> {
    return this.orders.getOrder({ id }) as unknown as Observable<PartnerOrder>;
  }

  listDocuments(query: PartnerDocumentQuery): Observable<PartnerPage<PartnerDocument>> {
    return this.documents
      .listDocuments({ cursor: query.cursor ?? undefined, status: query.status, limit: query.limit ?? 20 })
      .pipe(
        map((page) => ({ items: page.items as unknown as PartnerDocument[], nextCursor: page.nextCursor ?? null })),
      );
  }

  getDocument(id: string): Observable<PartnerDocument> {
    return this.documents.getDocument({ id }) as unknown as Observable<PartnerDocument>;
  }

  getFileDownloadUrl(documentId: string, fileId: string): Observable<string> {
    return this.documents.getDocumentFileDownloadUrl({ id: documentId, fileId }).pipe(map((res) => res.url));
  }
}
