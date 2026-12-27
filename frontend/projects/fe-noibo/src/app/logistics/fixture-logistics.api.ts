import { Injectable, inject } from '@angular/core';
import { Observable, defer, throwError } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import type { LogisticsApi } from './logistics.api';
import type {
  ContainerItem,
  ContainerMilestonesBody,
  CursorPage,
  DocumentFileItem,
  DocumentItem,
  DocumentQuery,
  DocumentStatus,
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
} from './logistics.models';
import { checkUploadFile, filesToSubmit, isPartnerDocument, scanSummary } from './documents/document.logic';
import { canCancelShipment, isInboundAllowed, nextShipmentStatus } from './shipments/shipment.logic';
import { chargesOfShipment, vietnamDay } from './shipments/storage-charge.logic';
import { evaluateDocumentCheck } from './shipments/document-check.logic';
import { projectStock } from './warehouse/stock.logic';
/** Đơn hàng mẫu của trade/fixture-trade.api.ts (DH-2026-0001 và DH-2026-0002). */
const TRADE_ORDER_IDS = ['50000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002'] as const;

const BRANCH_HN = '00000000-0000-4000-8000-000000000001';
const BRANCH_HCM = '00000000-0000-4000-8000-000000000002';
const PARTNER_A = '10000000-0000-4000-8000-00000000000a';
const PRODUCT_1 = '30000000-0000-4000-8000-000000000001';
const PRODUCT_2 = '30000000-0000-4000-8000-000000000002';
const USER_KD_HN = '20000000-0000-4000-8000-000000000001';
const USER_TK_HN = '20000000-0000-4000-8000-000000000003';
const USER_PARTNER = '20000000-0000-4000-8000-0000000000aa';
const WH_HN = '60000000-0000-4000-8000-000000000001';
const WH_HCM = '60000000-0000-4000-8000-000000000002';

function problem(status: number, code: string, title: string): ApiProblemError {
  return new ApiProblemError({ type: `about:${code}`, title, status, code }, status);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Dữ liệu mẫu trong bộ nhớ, chỉ để xem giao diện khi chưa có backend. Không chứa thông tin thật. */
const SEED_DOCUMENTS: DocumentItem[] = [
  {
    id: '70000000-0000-4000-8000-000000000001', no: 'CT-2026-0001', type: 'COMMERCIAL_INVOICE', orderId: TRADE_ORDER_IDS[0],
    partnerId: PARTNER_A, branchId: BRANCH_HN, status: 'DRAFT', createdBy: USER_TK_HN, currentVersion: 1, version: 1,
    files: [],
  },
  {
    id: '70000000-0000-4000-8000-000000000002', no: 'CT-2026-0002', type: 'PACKING_LIST', orderId: TRADE_ORDER_IDS[0],
    partnerId: PARTNER_A, branchId: BRANCH_HN, status: 'SUBMITTED', createdBy: USER_TK_HN, submittedBy: USER_TK_HN,
    currentVersion: 1, version: 2,
    files: [{ id: '71000000-0000-4000-8000-000000000001', version: 1, fileName: 'packing-list.pdf', contentType: 'application/pdf', sizeBytes: 182400, scanStatus: 'CLEAN', uploadedBy: USER_TK_HN }],
  },
  {
    id: '70000000-0000-4000-8000-000000000003', no: 'CT-2026-0003', type: 'BILL_OF_LADING', orderId: TRADE_ORDER_IDS[1],
    partnerId: PARTNER_A, branchId: BRANCH_HN, status: 'REJECTED', createdBy: USER_KD_HN, submittedBy: USER_KD_HN,
    rejectReason: 'Thiếu số container trên vận đơn', currentVersion: 1, version: 3,
    files: [{ id: '71000000-0000-4000-8000-000000000002', version: 1, fileName: 'bl.pdf', contentType: 'application/pdf', sizeBytes: 98304, scanStatus: 'CLEAN', uploadedBy: USER_KD_HN }],
  },
  {
    id: '70000000-0000-4000-8000-000000000004', no: 'CT-2026-0004', type: 'COMMERCIAL_INVOICE', orderId: TRADE_ORDER_IDS[0],
    partnerId: PARTNER_A, branchId: BRANCH_HN, status: 'SUBMITTED', source: 'PARTNER', createdBy: USER_PARTNER, submittedBy: USER_PARTNER,
    currentVersion: 1, version: 2,
    files: [{ id: '71000000-0000-4000-8000-000000000003', version: 1, fileName: 'invoice.pdf', contentType: 'application/pdf', sizeBytes: 154200, scanStatus: 'CLEAN', uploadedBy: USER_PARTNER }],
  },
];

const SEED_SHIPMENTS: ShipmentItem[] = [
  { id: '80000000-0000-4000-8000-000000000001', no: 'LH-2026-0001', orderId: TRADE_ORDER_IDS[0], mode: 'SEA', carrier: 'Hãng tàu mẫu', blNo: 'BL-0001', eta: '2026-12-20T03:00:00Z', status: 'IN_TRANSIT', branchId: BRANCH_HN, partnerId: PARTNER_A, atd: '2026-12-10T02:00:00Z', ata: null, containers: [{ id: '81000000-0000-4000-8000-000000000001', containerNo: 'MSCU1234567', type: '40HC', sealNo: 'S-778' }], version: 3 },
  { id: '80000000-0000-4000-8000-000000000002', no: 'LH-2026-0002', orderId: TRADE_ORDER_IDS[1], mode: 'AIR', awbNo: '176-12345678', status: 'PLANNED', branchId: BRANCH_HCM, partnerId: PARTNER_A, containers: [], version: 1 },
  { id: '80000000-0000-4000-8000-000000000003', no: 'LH-2026-0003', orderId: TRADE_ORDER_IDS[0], mode: 'SEA', status: 'ARRIVED', branchId: BRANCH_HN, partnerId: PARTNER_A, ata: '2026-12-15T08:00:00Z', containers: [{ id: '81000000-0000-4000-8000-000000000002', containerNo: 'TCLU7654321', type: '20GP' }], freeTime: { demurrageFreeDays: 7, detentionFreeDays: 5, demurrageDailyRate: '25', detentionDailyRate: '15', currency: 'USD' }, version: 4 },
];

const SEED_WAREHOUSES: WarehouseItem[] = [
  { id: WH_HN, branchId: BRANCH_HN, code: 'KHN-01', name: 'Kho Hà Nội', status: 'ACTIVE' },
  { id: WH_HCM, branchId: BRANCH_HCM, code: 'KHCM-01', name: 'Kho TP. Hồ Chí Minh', status: 'ACTIVE' },
];

const SEED_BALANCES: StockBalanceItem[] = [
  { warehouseId: WH_HN, productId: PRODUCT_1, quantity: '120.0000' },
  { warehouseId: WH_HN, productId: PRODUCT_2, quantity: '8.5000' },
  { warehouseId: WH_HCM, productId: PRODUCT_1, quantity: '40.0000' },
];

function page<T>(items: T[], cursor: string | undefined, limit: number | undefined): CursorPage<T> {
  const size = limit ?? 20;
  const start = cursor ? Number(cursor) : 0;
  return {
    items: items.slice(start, start + size),
    nextCursor: start + size < items.length ? String(start + size) : null,
  };
}

/**
 * Cài đặt dữ liệu mẫu: giữ trạng thái trong bộ nhớ và áp các luật chính của backend
 * (SELF_APPROVAL_FORBIDDEN, tệp phải CLEAN khi nộp, đi tiến lô hàng, không xuất vượt tồn).
 */
@Injectable()
export class FixtureLogisticsApi implements LogisticsApi {
  private readonly access = inject(AccessContextStore);
  private readonly documents: DocumentItem[] = clone(SEED_DOCUMENTS);
  private readonly shipments: ShipmentItem[] = clone(SEED_SHIPMENTS);
  private readonly warehouses: WarehouseItem[] = clone(SEED_WAREHOUSES);
  private readonly balances: StockBalanceItem[] = clone(SEED_BALANCES);
  private readonly movements: StockMovementItem[] = [];
  private readonly histories = new Map<string, StatusHistoryItem[]>();

  /** Tồn và lượt ghi thuộc chi nhánh của kho. */
  private inBranch(warehouseId: string, branchId?: string): boolean {
    return !branchId || this.warehouses.some((w) => w.id === warehouseId && w.branchId === branchId);
  }

  private actorId(): string {
    return this.access.user()?.id ?? '';
  }

  listDocuments(query: DocumentQuery): Observable<CursorPage<DocumentItem>> {
    return defer(() => {
      const rows = this.documents.filter(
        (d) => (!query.branchId || d.branchId === query.branchId) && (!query.type || d.type === query.type) && (!query.status || d.status === query.status) && (!query.orderId || d.orderId === query.orderId),
      );
      return [clone(page(rows, query.cursor, query.limit))];
    });
  }

  getDocument(id: string): Observable<{ value: DocumentItem; etag: string | null }> {
    return defer(() => {
      const d = this.requireDocument(id);
      // Mô phỏng bộ quét: tệp đang PENDING chuyển sang CLEAN ở lần đọc sau.
      for (const f of d.files ?? []) {
        if (f.scanStatus === 'PENDING') {
          f.scanStatus = f.fileName?.toLowerCase().includes('eicar') ? 'INFECTED' : 'CLEAN';
        }
      }
      return [{ value: clone(d), etag: String(d.version ?? 1) }];
    });
  }

  createDocument(body: DocumentWriteBody): Observable<DocumentItem> {
    return defer(() => {
      const created: DocumentItem = {
        id: crypto.randomUUID(),
        no: `CT-2026-${String(this.documents.length + 1).padStart(4, '0')}`,
        ...body,
        status: 'DRAFT',
        createdBy: this.actorId(),
        branchId: BRANCH_HN,
        currentVersion: 1,
        version: 1,
        files: [],
      };
      this.documents.push(created);
      this.recordHistory(created.id, null, 'DRAFT', null);
      return [clone(created)];
    });
  }

  updateDocument(id: string, etag: string, body: DocumentWriteBody): Observable<DocumentItem> {
    return defer(() => {
      const d = this.requireDocument(id, etag);
      if (isPartnerDocument(d) || (d.status !== 'DRAFT' && d.status !== 'REJECTED')) {
        return throwError(() => problem(409, 'INVALID_STATE_TRANSITION', 'Chỉ sửa chứng từ ở trạng thái nháp hoặc bị từ chối'));
      }
      Object.assign(d, body, { version: (d.version ?? 1) + 1 });
      return [clone(d)];
    });
  }

  uploadDocumentFile(id: string, file: File): Observable<DocumentFileItem> {
    return defer(() => {
      const d = this.requireDocument(id);
      const check = checkUploadFile(file);
      if (check === 'TYPE_NOT_ALLOWED') {
        throw problem(415, 'FILE_TYPE_NOT_ALLOWED', 'Loại tệp không được phép');
      }
      if (check === 'TOO_LARGE') {
        throw problem(413, 'FILE_TOO_LARGE', 'Tệp quá lớn');
      }
      const item: DocumentFileItem = {
        id: crypto.randomUUID(),
        version: (d.currentVersion ?? 1) + (d.status === 'REJECTED' ? 1 : 0),
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        sha256: '0'.repeat(64),
        scanStatus: 'PENDING',
        uploadedBy: this.actorId(),
      };
      d.files = [...(d.files ?? []), item];
      return [clone(item)];
    });
  }

  getDownloadUrl(id: string, fileId: string): Observable<DownloadUrlItem> {
    return defer(() => {
      const d = this.requireDocument(id);
      if (!d.files?.some((f) => f.id === fileId)) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy tệp'));
      }
      return [{ url: `about:blank#${fileId}`, expiresAt: new Date(Date.now() + 60_000).toISOString() }];
    });
  }

  submitDocument(id: string, etag: string): Observable<DocumentItem> {
    return this.transitionDocument(id, etag, 'SUBMITTED');
  }

  approveDocument(id: string, etag: string): Observable<DocumentItem> {
    return defer(() => {
      const d = this.requireDocument(id, etag);
      if (d.createdBy === this.actorId() || d.submittedBy === this.actorId()) {
        return throwError(() => problem(403, 'SELF_APPROVAL_FORBIDDEN', 'Người lập hoặc người nộp không được tự duyệt'));
      }
      return this.transitionDocument(id, etag, 'APPROVED');
    });
  }

  rejectDocument(id: string, etag: string, reason: string): Observable<DocumentItem> {
    return defer(() => {
      const d = this.requireDocument(id, etag);
      if (d.createdBy === this.actorId() || d.submittedBy === this.actorId()) {
        return throwError(() => problem(403, 'SELF_APPROVAL_FORBIDDEN', 'Người lập hoặc người nộp không được tự duyệt'));
      }
      d.rejectReason = reason;
      return this.transitionDocument(id, etag, 'REJECTED', reason);
    });
  }

  getDocumentHistory(id: string): Observable<StatusHistoryItem[]> {
    return defer(() => {
      this.requireDocument(id);
      return [clone(this.histories.get(id) ?? [])];
    });
  }

  listShipments(query: ShipmentQuery): Observable<CursorPage<ShipmentItem>> {
    return defer(() => {
      const rows = this.shipments.filter(
        (s) => (!query.branchId || s.branchId === query.branchId) && (!query.status || s.status === query.status) && (!query.orderId || s.orderId === query.orderId) && (!query.mode || s.mode === query.mode),
      );
      return [clone(page(rows, query.cursor, query.limit))];
    });
  }

  getShipment(id: string): Observable<{ value: ShipmentItem; etag: string | null }> {
    return defer(() => {
      const s = this.requireShipment(id);
      return [{ value: clone(s), etag: String(s.version ?? 1) }];
    });
  }

  changeShipmentStatus(id: string, etag: string, toStatus: ShipmentStatus, note?: string): Observable<ShipmentItem> {
    return defer(() => {
      const s = this.requireShipment(id, etag);
      const allowed = toStatus === 'CANCELLED' ? canCancelShipment(s.status) : nextShipmentStatus(s.status) === toStatus;
      if (!allowed) {
        return throwError(() => problem(409, 'INVALID_SHIPMENT_TRANSITION', 'Không chuyển được trạng thái lô hàng'));
      }
      const from = s.status;
      s.status = toStatus;
      s.version = (s.version ?? 1) + 1;
      this.recordShipmentHistory(id, from, toStatus, note);
      return [clone(s)];
    });
  }

  setShipmentContainers(id: string, containers: ContainerItem[]): Observable<ContainerItem[]> {
    return defer(() => {
      const s = this.requireShipment(id);
      const nos = containers.map((c) => c.containerNo.trim().toUpperCase());
      if (new Set(nos).size !== nos.length) {
        return throwError(() => problem(422, 'DUPLICATE_CONTAINER_NO', 'Số container bị trùng'));
      }
      // Như backend: các mốc ngày được giữ theo số container.
      const before = new Map((s.containers ?? []).map((c) => [c.containerNo.trim().toUpperCase(), c]));
      s.containers = containers.map((c) => {
        const old = before.get(c.containerNo.trim().toUpperCase());
        return {
          containerNo: c.containerNo,
          type: c.type,
          sealNo: c.sealNo,
          id: old?.id ?? crypto.randomUUID(),
          gateOutDate: old?.gateOutDate ?? null,
          emptyReturnedDate: old?.emptyReturnedDate ?? null,
        };
      });
      s.version = (s.version ?? 1) + 1;
      return [clone(s.containers)];
    });
  }

  setShipmentFreeTime(id: string, etag: string, body: FreeTimeBody): Observable<ShipmentItem> {
    return defer(() => {
      const s = this.requireShipment(id, etag);
      if (s.mode !== 'SEA') {
        return throwError(() => problem(422, 'VALIDATION_FAILED', 'Chỉ áp dụng cho lô đường biển'));
      }
      if (s.status === 'CANCELLED') {
        return throwError(() => problem(409, 'INVALID_STATE_TRANSITION', 'Lô hàng đã hủy'));
      }
      s.freeTime = clone(body);
      s.version = (s.version ?? 1) + 1;
      return [clone(s)];
    });
  }

  setContainerMilestones(id: string, containerId: string, body: ContainerMilestonesBody): Observable<ContainerItem> {
    return defer(() => {
      const s = this.requireShipment(id);
      const c = s.containers?.find((x) => x.id === containerId);
      if (!c) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy container'));
      }
      if (body.gateOutDate && body.emptyReturnedDate && body.emptyReturnedDate < body.gateOutDate) {
        return throwError(() => problem(422, 'VALIDATION_FAILED', 'Ngày trả vỏ trước ngày lấy container'));
      }
      Object.assign(c, body);
      s.version = (s.version ?? 1) + 1;
      return [clone(c)];
    });
  }

  getShipmentStorageCharges(id: string): Observable<StorageChargeItem[]> {
    return defer(() => [chargesOfShipment(this.requireShipment(id), vietnamDay(new Date()))]);
  }

  listStorageRisks(query: StorageRiskQuery): Observable<StorageChargeItem[]> {
    return defer(() => {
      const today = vietnamDay(new Date());
      const rows = this.shipments
        .filter((s) => !query.branchId || s.branchId === query.branchId)
        .flatMap((s) => chargesOfShipment(s, today))
        .filter((c) => c.state === 'RUNNING' || c.state === 'EXPIRING' || c.state === 'EXCEEDED')
        .sort((a, b) => (a.lastFreeDate ?? '').localeCompare(b.lastFreeDate ?? ''));
      return [rows.slice(0, query.limit ?? 50)];
    });
  }

  checkShipmentDocuments(id: string): Observable<ShipmentDocumentCheckResult> {
    return defer(() => {
      const s = this.requireShipment(id);
      const docs = this.documents
        .filter((d) => d.shipmentId === id)
        .map((d) => ({ type: d.type, status: d.status, no: d.no }));
      return [evaluateDocumentCheck(s.mode, s.status, docs)];
    });
  }

  getShipmentHistory(id: string): Observable<StatusHistoryItem[]> {
    return defer(() => {
      this.requireShipment(id);
      return [clone(this.histories.get(id) ?? [])];
    });
  }

  createShipment(body: ShipmentWriteBody): Observable<ShipmentItem> {
    return defer(() => {
      const created: ShipmentItem = {
        id: crypto.randomUUID(),
        no: `LH-2026-${String(this.shipments.length + 1).padStart(4, '0')}`,
        ...body,
        status: 'PLANNED',
        branchId: BRANCH_HN,
        partnerId: PARTNER_A,
        containers: [],
        version: 1,
      };
      this.shipments.push(created);
      return [clone(created)];
    });
  }

  listWarehouses(): Observable<WarehouseItem[]> {
    return defer(() => [clone(this.warehouses)]);
  }

  listStockMovements(query: StockMovementQuery): Observable<CursorPage<StockMovementItem>> {
    return defer(() => {
      const rows = this.movements.filter(
        (m) => this.inBranch(m.warehouseId, query.branchId) && (!query.warehouseId || m.warehouseId === query.warehouseId) && (!query.productId || m.productId === query.productId) && (!query.type || m.type === query.type),
      );
      return [clone(page(rows, query.cursor, query.limit))];
    });
  }

  createStockMovement(body: StockMovementWriteBody): Observable<StockMovementItem> {
    return defer(() => {
      const wh = this.warehouses.find((w) => w.id === body.warehouseId);
      if (!wh) {
        return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy kho'));
      }
      if (body.shipmentId) {
        const s = this.requireShipment(body.shipmentId);
        if (!isInboundAllowed(s.status) || s.branchId !== wh.branchId) {
          return throwError(() => problem(422, body.type === 'IN' ? 'SHIPMENT_NOT_ARRIVED' : 'WAREHOUSE_BRANCH_MISMATCH', 'Lô hàng không hợp lệ cho kho này'));
        }
      }
      const bal = this.balances.find((b) => b.warehouseId === body.warehouseId && b.productId === body.productId);
      const current = bal?.quantity ?? '0.0000';
      const result = projectStock(current, body.type, body.quantity);
      if (!result.ok) {
        const code = result.error === 'INSUFFICIENT_STOCK' ? 'INSUFFICIENT_STOCK' : 'VALIDATION_FAILED';
        return throwError(() => problem(422, code, 'Số lượng không hợp lệ'));
      }
      if (bal) {
        bal.quantity = result.next;
      } else {
        this.balances.push({ warehouseId: body.warehouseId, productId: body.productId, quantity: result.next });
      }
      const movement: StockMovementItem = {
        ...body,
        id: crypto.randomUUID(),
        occurredAt: new Date().toISOString(),
        createdBy: this.actorId(),
      };
      this.movements.unshift(movement);
      return [clone(movement)];
    });
  }

  listStockBalances(query: StockBalanceQuery): Observable<CursorPage<StockBalanceItem>> {
    return defer(() => {
      const rows = this.balances.filter(
        (b) => this.inBranch(b.warehouseId, query.branchId) && (!query.warehouseId || b.warehouseId === query.warehouseId) && (!query.productId || b.productId === query.productId),
      );
      return [clone(page(rows, query.cursor, query.limit))];
    });
  }

  private transitionDocument(id: string, etag: string, to: DocumentStatus, reason?: string): Observable<DocumentItem> {
    return defer(() => {
      const d = this.requireDocument(id, etag);
      if (to === 'SUBMITTED') {
        if (isPartnerDocument(d) || !(d.status === 'DRAFT' || d.status === 'REJECTED')) {
          return throwError(() => problem(409, 'INVALID_STATE_TRANSITION', 'Chỉ nộp chứng từ nháp hoặc bị từ chối'));
        }
        const current = filesToSubmit(d);
        if (current.length === 0 || scanSummary(current) !== 'clean') {
          return throwError(() => problem(422, 'DOCUMENT_FILE_NOT_CLEAN', 'Tệp chưa quét xong hoặc nhiễm mã độc'));
        }
        d.submittedBy = this.actorId();
        d.currentVersion = d.status === 'REJECTED' ? (d.currentVersion ?? 1) + 1 : d.currentVersion;
      } else if (d.status !== 'SUBMITTED') {
        return throwError(() => problem(409, 'INVALID_STATE_TRANSITION', 'Chỉ duyệt hoặc từ chối chứng từ đang chờ duyệt'));
      } else if (to === 'APPROVED') {
        d.approvedBy = this.actorId();
      }
      const from = d.status;
      d.status = to;
      if (to === 'REJECTED') {
        d.rejectReason = reason ?? null;
      }
      d.version = (d.version ?? 1) + 1;
      this.recordHistory(id, from, to, reason ?? null);
      return [clone(d)];
    });
  }

  private recordHistory(id: string, from: string | null, to: string, reason: string | null): void {
    const list = this.histories.get(id) ?? [];
    list.push({ fromStatus: from, toStatus: to, actorId: this.actorId(), reason, at: new Date().toISOString() });
    this.histories.set(id, list);
  }

  private recordShipmentHistory(id: string, from: string, to: string, note?: string): void {
    const list = this.histories.get(id) ?? [];
    list.push({ fromStatus: from, toStatus: to, actorId: this.actorId(), reason: note ?? null, at: new Date().toISOString() });
    this.histories.set(id, list);
  }

  private requireDocument(id: string, etag?: string): DocumentItem {
    const d = this.documents.find((x) => x.id === id);
    if (!d) {
      throw problem(404, 'NOT_FOUND', 'Không tìm thấy chứng từ');
    }
    if (etag !== undefined && String(d.version ?? 1) !== etag) {
      throw problem(409, 'VERSION_CONFLICT', 'Dữ liệu đã thay đổi');
    }
    return d;
  }

  private requireShipment(id: string, etag?: string): ShipmentItem {
    const s = this.shipments.find((x) => x.id === id);
    if (!s) {
      throw problem(404, 'NOT_FOUND', 'Không tìm thấy lô hàng');
    }
    if (etag !== undefined && String(s.version ?? 1) !== etag) {
      throw problem(409, 'VERSION_CONFLICT', 'Dữ liệu đã thay đổi');
    }
    return s;
  }
}
