import { Injectable, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import { map } from 'rxjs';
import { LogisticsService, TradeService } from 'api-client';
import type {
  PartnerConfirmationBody,
  PartnerDocument,
  PartnerDocumentBody,
  PartnerDocumentFile,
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
  private readonly partnerDocuments = inject(LogisticsService.PartnerDocumentsApi);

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

  respondToOrder(id: string, body: PartnerConfirmationBody, idempotencyKey: string): Observable<PartnerOrder> {
    return this.orders.confirmOrderByPartner({
      id,
      idempotencyKey,
      partnerConfirmationWrite: body as TradeService.PartnerConfirmationWrite,
    }) as unknown as Observable<PartnerOrder>;
  }

  createDocument(body: PartnerDocumentBody, idempotencyKey: string): Observable<PartnerDocument> {
    return this.partnerDocuments.createPartnerDocument({
      idempotencyKey,
      partnerDocumentWrite: body as LogisticsService.PartnerDocumentWrite,
    }) as unknown as Observable<PartnerDocument>;
  }

  uploadDocumentFile(id: string, file: File): Observable<PartnerDocumentFile> {
    return this.partnerDocuments.uploadPartnerDocumentFile({ id, file });
  }

  submitDocument(id: string, version: number, idempotencyKey: string): Observable<PartnerDocument> {
    return this.partnerDocuments.submitPartnerDocument({
      id,
      idempotencyKey,
      ifMatch: `"${version}"`,
    }) as unknown as Observable<PartnerDocument>;
  }
}
