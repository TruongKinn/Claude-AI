import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { LogisticsService } from 'api-client';
import type { LogisticsApi } from './logistics.api';
import type {
  ContainerItem,
  ContainerMilestonesBody,
  CursorPage,
  DocumentFileItem,
  DocumentItem,
  DocumentQuery,
  DocumentWriteBody,
  DownloadUrlItem,
  FreeTimeBody,
  ShipmentDocumentCheckResult,
  ShipmentItem,
  ShipmentQuery,
  ShipmentStatus,
  ShipmentWriteBody,
  StatusHistoryItem,
  StockBalanceItem,
  StockBalanceQuery,
  StockMovementItem,
  StockMovementQuery,
  StockMovementWriteBody,
  StorageChargeItem,
  StorageRiskQuery,
  WarehouseItem,
  WithEtag,
} from './logistics.models';

/**
 * Cài đặt thật: gọi client sinh từ contracts/openapi/logistics-service.yaml.
 * Lỗi HTTP đi qua problemDetailsInterceptor. Khóa idempotency của lệnh đổi trạng thái do adapter sinh mới.
 */
@Injectable()
export class GeneratedLogisticsApi implements LogisticsApi {
  private readonly documents = inject(LogisticsService.DocumentsApi);
  private readonly shipments = inject(LogisticsService.ShipmentsApi);
  private readonly warehouses = inject(LogisticsService.WarehousesApi);

  listDocuments(query: DocumentQuery): Observable<CursorPage<DocumentItem>> {
    return this.documents
      .listDocuments({ ...query } as LogisticsService.ListDocumentsRequestParams)
      .pipe(map((page) => ({ items: page.items as DocumentItem[], nextCursor: page.nextCursor ?? null })));
  }

  getDocument(id: string): Observable<WithEtag<DocumentItem>> {
    return this.documents
      .getDocument({ id }, 'response')
      .pipe(map((res) => ({ value: res.body as DocumentItem, etag: res.headers.get('ETag') })));
  }

  createDocument(body: DocumentWriteBody, idempotencyKey: string): Observable<DocumentItem> {
    return this.documents.createDocument({ idempotencyKey, documentWrite: body as LogisticsService.DocumentWrite }) as unknown as Observable<DocumentItem>;
  }

  updateDocument(id: string, etag: string, body: DocumentWriteBody): Observable<DocumentItem> {
    return this.documents.updateDocument({ id, ifMatch: etag, documentWrite: body as LogisticsService.DocumentWrite }) as unknown as Observable<DocumentItem>;
  }

  uploadDocumentFile(id: string, file: File): Observable<DocumentFileItem> {
    return this.documents.uploadDocumentFile({ id, file }) as unknown as Observable<DocumentFileItem>;
  }

  getDownloadUrl(id: string, fileId: string): Observable<DownloadUrlItem> {
    return this.documents.getDocumentFileDownloadUrl({ id, fileId }) as unknown as Observable<DownloadUrlItem>;
  }

  submitDocument(id: string, etag: string): Observable<DocumentItem> {
    return this.documents.submitDocument({ id, ifMatch: etag, idempotencyKey: crypto.randomUUID() }) as unknown as Observable<DocumentItem>;
  }

  approveDocument(id: string, etag: string): Observable<DocumentItem> {
    return this.documents.approveDocument({ id, ifMatch: etag, idempotencyKey: crypto.randomUUID() }) as unknown as Observable<DocumentItem>;
  }

  rejectDocument(id: string, etag: string, reason: string): Observable<DocumentItem> {
    return this.documents.rejectDocument({ id, ifMatch: etag, rejectRequest: { reason } }) as unknown as Observable<DocumentItem>;
  }

  getDocumentHistory(id: string): Observable<StatusHistoryItem[]> {
    return this.documents.getDocumentHistory({ id }) as unknown as Observable<StatusHistoryItem[]>;
  }

  listShipments(query: ShipmentQuery): Observable<CursorPage<ShipmentItem>> {
    return this.shipments
      .listShipments({ ...query } as LogisticsService.ListShipmentsRequestParams)
      .pipe(map((page) => ({ items: page.items as ShipmentItem[], nextCursor: page.nextCursor ?? null })));
  }

  getShipment(id: string): Observable<WithEtag<ShipmentItem>> {
    return this.shipments
      .getShipment({ id }, 'response')
      .pipe(map((res) => ({ value: res.body as ShipmentItem, etag: res.headers.get('ETag') })));
  }

  changeShipmentStatus(id: string, etag: string, toStatus: ShipmentStatus, note?: string): Observable<ShipmentItem> {
    return this.shipments.changeShipmentStatus({
      id,
      ifMatch: etag,
      idempotencyKey: crypto.randomUUID(),
      changeShipmentStatusRequest: note ? { toStatus: toStatus as LogisticsService.ShipmentStatus, note } : { toStatus: toStatus as LogisticsService.ShipmentStatus },
    }) as unknown as Observable<ShipmentItem>;
  }

  setShipmentContainers(id: string, containers: ContainerItem[]): Observable<ContainerItem[]> {
    // Chỉ gửi trường ghi được; id và các ngày là chỉ đọc, backend giữ theo số container.
    const container: LogisticsService.Container[] = containers.map((c) => ({ containerNo: c.containerNo, type: c.type, sealNo: c.sealNo }));
    return this.shipments.setShipmentContainers({ id, container }) as unknown as Observable<ContainerItem[]>;
  }

  setShipmentFreeTime(id: string, etag: string, body: FreeTimeBody): Observable<ShipmentItem> {
    return this.shipments.setShipmentFreeTime({ id, ifMatch: etag, freeTimeWrite: body }) as unknown as Observable<ShipmentItem>;
  }

  setContainerMilestones(id: string, containerId: string, body: ContainerMilestonesBody): Observable<ContainerItem> {
    return this.shipments.setContainerMilestones({ id, containerId, containerMilestonesWrite: body });
  }

  getShipmentStorageCharges(id: string): Observable<StorageChargeItem[]> {
    return this.shipments.getShipmentStorageCharges({ id }) as unknown as Observable<StorageChargeItem[]>;
  }

  listStorageRisks(query: StorageRiskQuery): Observable<StorageChargeItem[]> {
    return this.shipments.listStorageRisks({ ...query }) as unknown as Observable<StorageChargeItem[]>;
  }

  checkShipmentDocuments(id: string): Observable<ShipmentDocumentCheckResult> {
    return this.shipments.checkShipmentDocuments({ id }) as unknown as Observable<ShipmentDocumentCheckResult>;
  }

  getShipmentHistory(id: string): Observable<StatusHistoryItem[]> {
    return this.shipments.getShipmentHistory({ id }) as unknown as Observable<StatusHistoryItem[]>;
  }

  createShipment(body: ShipmentWriteBody, idempotencyKey: string): Observable<ShipmentItem> {
    return this.shipments.createShipment({ idempotencyKey, shipmentWrite: body as LogisticsService.ShipmentWrite }) as unknown as Observable<ShipmentItem>;
  }

  listWarehouses(): Observable<WarehouseItem[]> {
    return this.warehouses
      .listWarehouses({ page: 0, size: 200 })
      .pipe(map((page) => page.items as WarehouseItem[]));
  }

  listStockMovements(query: StockMovementQuery): Observable<CursorPage<StockMovementItem>> {
    return this.warehouses
      .listStockMovements({ ...query } as LogisticsService.ListStockMovementsRequestParams)
      .pipe(map((page) => ({ items: page.items as StockMovementItem[], nextCursor: page.nextCursor ?? null })));
  }

  createStockMovement(body: StockMovementWriteBody, idempotencyKey: string): Observable<StockMovementItem> {
    return this.warehouses.createStockMovement({ idempotencyKey, stockMovementWrite: body as LogisticsService.StockMovementWrite }) as unknown as Observable<StockMovementItem>;
  }

  listStockBalances(query: StockBalanceQuery): Observable<CursorPage<StockBalanceItem>> {
    return this.warehouses
      .listStockBalances({ ...query } as LogisticsService.ListStockBalancesRequestParams)
      .pipe(map((page) => ({ items: page.items as StockBalanceItem[], nextCursor: page.nextCursor ?? null })));
  }
}
