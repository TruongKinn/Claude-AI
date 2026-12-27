import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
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
 * Cổng dữ liệu chứng từ, lô hàng và kho cho fe-noibo (contracts/openapi/logistics-service.yaml).
 * Hai cài đặt: GeneratedLogisticsApi (api-client) và FixtureLogisticsApi (dữ liệu mẫu trong bộ nhớ).
 * Chọn theo <meta name="xnk-data-source"> như các cổng khác.
 *
 * etag: giá trị ETag lấy từ GET, gửi lại trong If-Match. Khóa idempotency của lệnh tạo do người gọi giữ;
 * lệnh đổi trạng thái do adapter tự sinh khóa, như trade-service.
 */
export interface LogisticsApi {
  listDocuments(query: DocumentQuery): Observable<CursorPage<DocumentItem>>;
  getDocument(id: string): Observable<WithEtag<DocumentItem>>;
  createDocument(body: DocumentWriteBody, idempotencyKey: string): Observable<DocumentItem>;
  updateDocument(id: string, etag: string, body: DocumentWriteBody): Observable<DocumentItem>;
  uploadDocumentFile(id: string, file: File): Observable<DocumentFileItem>;
  getDownloadUrl(id: string, fileId: string): Observable<DownloadUrlItem>;
  submitDocument(id: string, etag: string): Observable<DocumentItem>;
  approveDocument(id: string, etag: string): Observable<DocumentItem>;
  rejectDocument(id: string, etag: string, reason: string): Observable<DocumentItem>;
  getDocumentHistory(id: string): Observable<StatusHistoryItem[]>;

  listShipments(query: ShipmentQuery): Observable<CursorPage<ShipmentItem>>;
  getShipment(id: string): Observable<WithEtag<ShipmentItem>>;
  changeShipmentStatus(id: string, etag: string, toStatus: ShipmentStatus, note?: string): Observable<ShipmentItem>;
  setShipmentContainers(id: string, containers: ContainerItem[]): Observable<ContainerItem[]>;
  /** Đặt ngày miễn phí và đơn giá lưu container; chỉ lô SEA (shipment:manage). */
  setShipmentFreeTime(id: string, etag: string, body: FreeTimeBody): Observable<ShipmentItem>;
  /** Ghi ngày lấy container và ngày trả vỏ (shipment:manage). */
  setContainerMilestones(id: string, containerId: string, body: ContainerMilestonesBody): Observable<ContainerItem>;
  /** Phí lưu ước tính theo container tới hôm nay (shipment:read). */
  getShipmentStorageCharges(id: string): Observable<StorageChargeItem[]>;
  /** Container đang chạy ngày miễn phí hoặc đã quá, hạn gần nhất trước (shipment:read). */
  listStorageRisks(query: StorageRiskQuery): Observable<StorageChargeItem[]>;
  getShipmentHistory(id: string): Observable<StatusHistoryItem[]>;
  /** Kiểm tra bộ chứng từ của lô hàng (shipment:read, ngoài phạm vi thì 404). */
  checkShipmentDocuments(id: string): Observable<ShipmentDocumentCheckResult>;
  /** Tạo lô hàng từ đơn đã duyệt (shipment:manage). */
  createShipment(body: ShipmentWriteBody, idempotencyKey: string): Observable<ShipmentItem>;

  listWarehouses(): Observable<WarehouseItem[]>;
  listStockMovements(query: StockMovementQuery): Observable<CursorPage<StockMovementItem>>;
  createStockMovement(body: StockMovementWriteBody, idempotencyKey: string): Observable<StockMovementItem>;
  listStockBalances(query: StockBalanceQuery): Observable<CursorPage<StockBalanceItem>>;
}

export const LOGISTICS_API = new InjectionToken<LogisticsApi>('LOGISTICS_API');
