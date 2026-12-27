import { Injectable, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { LogisticsService, TradeService } from 'api-client';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { acceptsDocuments, isEditable, submissionState } from '../documents/partner-document.logic';
import { isOpenForResponse } from '../orders/order-confirmation.logic';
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

const PARTNER_A = '10000000-0000-4000-8000-00000000000a';
const PARTNER_B = '10000000-0000-4000-8000-00000000000b';
const CONTRACT_A = '40000000-0000-4000-8000-0000000000a1';
const CONTRACT_B = '40000000-0000-4000-8000-0000000000b1';
const BRANCH_HN = '00000000-0000-4000-8000-000000000001';
const ORDER_A = '50000000-0000-4000-8000-0000000000a1';

/** Dữ liệu mẫu chỉ để xem giao diện khi chưa có backend. Không chứa thông tin thật. Có đơn của đối tác khác để kiểm tra phạm vi. */
const ORDERS: PartnerOrder[] = [
  order('50000000-0000-4000-8000-0000000000a1', 'DH-2026-0101', PARTNER_A, CONTRACT_A, TradeService.OrderStatus.InFulfillment, '2026-11-02', '186400.00'),
  order('50000000-0000-4000-8000-0000000000a2', 'DH-2026-0118', PARTNER_A, CONTRACT_A, TradeService.OrderStatus.Approved, '2026-12-01', '92150.00'),
  order('50000000-0000-4000-8000-0000000000a3', 'DH-2026-0124', PARTNER_A, CONTRACT_A, TradeService.OrderStatus.Submitted, '2026-12-15', '54020.00'),
  order('50000000-0000-4000-8000-0000000000b1', 'DH-2026-0190', PARTNER_B, CONTRACT_B, TradeService.OrderStatus.Approved, '2026-12-03', '310780.00'),
];

const DOCUMENTS: PartnerDocument[] = [
  makeDocument('60000000-0000-4000-8000-0000000000a1', 'CT-2026-0412', PARTNER_A, LogisticsService.DocumentStatus.Submitted, [
    file('70000000-0000-4000-8000-0000000000a1', 'commercial-invoice-lot18.pdf', LogisticsService.DocumentFileScanStatusEnum.Clean),
    file('70000000-0000-4000-8000-0000000000a2', 'packing-list-lot18.pdf', LogisticsService.DocumentFileScanStatusEnum.Pending),
  ]),
  makeDocument('60000000-0000-4000-8000-0000000000a2', 'CT-2026-0411', PARTNER_A, LogisticsService.DocumentStatus.Approved, [
    file('70000000-0000-4000-8000-0000000000a3', 'packing-list-lot17.pdf', LogisticsService.DocumentFileScanStatusEnum.Clean),
    file('70000000-0000-4000-8000-0000000000a4', 'unknown-attachment.xlsx', LogisticsService.DocumentFileScanStatusEnum.Infected),
  ]),
  makeDocument('60000000-0000-4000-8000-0000000000b1', 'CT-2026-0500', PARTNER_B, LogisticsService.DocumentStatus.Approved, [
    file('70000000-0000-4000-8000-0000000000b1', 'other-partner-invoice.pdf', LogisticsService.DocumentFileScanStatusEnum.Clean),
  ]),
  {
    ...makeDocument('60000000-0000-4000-8000-0000000000a3', 'CT-2026-0409', PARTNER_A, LogisticsService.DocumentStatus.Rejected, [
      file('70000000-0000-4000-8000-0000000000a5', 'packing-list-lot16.pdf', LogisticsService.DocumentFileScanStatusEnum.Clean),
    ]),
    type: LogisticsService.DocumentType.PackingList,
    source: 'PARTNER',
    rejectReason: 'Gross weight does not match the commercial invoice.',
  },
];

function order(id: string, no: string, partnerId: string, contractId: string, status: TradeService.OrderStatus, date: string, total: string): PartnerOrder {
  return {
    id,
    no,
    contractId,
    partnerId,
    branchId: BRANCH_HN,
    direction: TradeService.Direction.Export,
    currency: 'USD',
    orderDate: date,
    totalAmount: total,
    status,
    partnerConfirmation: 'PENDING',
    version: 1,
    lines: [
      { productId: '30000000-0000-4000-8000-000000000001', lineNo: 1, productSku: 'SP-001', hsCode: '8482.10', unit: 'Piece', quantity: '120', unitPrice: '1200.00', lineTotal: '144000.00' },
      { productId: '30000000-0000-4000-8000-000000000002', lineNo: 2, productSku: 'SP-002', hsCode: '8537.10', unit: 'Set', quantity: '35', unitPrice: '1200.00', lineTotal: '42000.00' },
    ],
  };
}

function file(id: string, fileName: string, scanStatus: LogisticsService.DocumentFileScanStatusEnum): PartnerDocumentFile {
  return { id, version: 1, fileName, contentType: 'application/pdf', sizeBytes: 204800, scanStatus };
}

function makeDocument(id: string, no: string, partnerId: string, status: LogisticsService.DocumentStatus, files: PartnerDocumentFile[]): PartnerDocument {
  return {
    id,
    no,
    type: LogisticsService.DocumentType.CommercialInvoice,
    orderId: ORDER_A,
    partnerId,
    branchId: BRANCH_HN,
    status,
    source: 'INTERNAL',
    currentVersion: 1,
    files,
    version: 1,
  };
}

/** Trang mẫu theo con trỏ: cursor là chỉ số bắt đầu của trang. */
function page<T>(items: T[], cursor: string | null | undefined): PartnerPage<T> {
  const start = cursor ? Number(cursor) : 0;
  const slice = items.slice(start, start + 20);
  const next = start + 20 < items.length ? String(start + 20) : null;
  return { items: slice, nextCursor: next };
}

function problem(status: number, code: string): Observable<never> {
  return throwError(() => new ApiProblemError({ code }, status));
}

/** Thời gian "quét" mẫu. Tệp có tên chứa "infected" cho kết quả nhiễm mã độc, để xem được màn hình đó. */
const FIXTURE_SCAN_MS = 4000;

/**
 * Cài đặt mẫu: chỉ trả dữ liệu thuộc đối tác đang đăng nhập, giống phạm vi của backend.
 * Thao tác ghi giữ trong bộ nhớ, mất khi tải lại trang.
 */
@Injectable()
export class FixturePartnerApi implements PartnerPortalApi {
  private readonly access = inject(AccessContextStore);
  private readonly orders = [...ORDERS];
  private readonly documents = [...DOCUMENTS];
  /** Kết quả theo khóa idempotency, như backend. */
  private readonly replies = new Map<string, unknown>();

  private get partnerId(): string | null {
    return this.access.user()?.partnerId ?? null;
  }

  listOrders(query: PartnerOrderQuery): Observable<PartnerPage<PartnerOrder>> {
    const mine = this.orders.filter(
      (o) => isOwnedByPartner(o.partnerId, this.partnerId) && (query.status === undefined || o.status === query.status),
    );
    return of(page(mine, query.cursor));
  }

  getOrder(id: string): Observable<PartnerOrder> {
    const found = this.orders.find((o) => o.id === id && isOwnedByPartner(o.partnerId, this.partnerId));
    return found ? of(found) : throwError(() => new Error('NOT_FOUND'));
  }

  listDocuments(query: PartnerDocumentQuery): Observable<PartnerPage<PartnerDocument>> {
    const mine = this.documents.filter(
      (d) => isOwnedByPartner(d.partnerId, this.partnerId) && (query.status === undefined || d.status === query.status),
    );
    return of(page(mine, query.cursor));
  }

  getDocument(id: string): Observable<PartnerDocument> {
    const found = this.documents.find((d) => d.id === id && isOwnedByPartner(d.partnerId, this.partnerId));
    return found ? of(found) : throwError(() => new Error('NOT_FOUND'));
  }

  getFileDownloadUrl(documentId: string, fileId: string): Observable<string> {
    const doc = this.documents.find((d) => d.id === documentId && isOwnedByPartner(d.partnerId, this.partnerId));
    const f = doc?.files?.find((x) => x.id === fileId);
    if (!f || f.scanStatus !== LogisticsService.DocumentFileScanStatusEnum.Clean) {
      return throwError(() => new Error('NOT_DOWNLOADABLE'));
    }
    return of(`https://files.invalid/fixture/${fileId}`);
  }

  respondToOrder(id: string, body: PartnerConfirmationBody, idempotencyKey: string): Observable<PartnerOrder> {
    return this.once(idempotencyKey, () => {
      const index = this.orders.findIndex((o) => o.id === id && isOwnedByPartner(o.partnerId, this.partnerId));
      const current = this.orders[index];
      if (!current) {
        return problem(404, 'NOT_FOUND');
      }
      if (!isOpenForResponse(current)) {
        return problem(409, 'INVALID_STATE_TRANSITION');
      }
      const updated: PartnerOrder = {
        ...current,
        partnerConfirmation: body.decision,
        partnerNote: body.note ?? null,
        partnerRespondedAt: new Date().toISOString(),
        version: (current.version ?? 0) + 1,
      };
      this.orders[index] = updated;
      return of(updated);
    });
  }

  createDocument(body: PartnerDocumentBody, idempotencyKey: string): Observable<PartnerDocument> {
    return this.once(idempotencyKey, () => {
      const target = this.orders.find((o) => o.id === body.orderId && isOwnedByPartner(o.partnerId, this.partnerId));
      if (!target) {
        return problem(404, 'NOT_FOUND');
      }
      if (!acceptsDocuments(target)) {
        return problem(422, 'VALIDATION_ERROR');
      }
      const created: PartnerDocument = {
        ...makeDocument(crypto.randomUUID(), `CT-2026-${600 + this.documents.length}`, target.partnerId, LogisticsService.DocumentStatus.Draft, []),
        type: body.type as LogisticsService.DocumentType,
        orderId: body.orderId,
        note: body.note ?? null,
        source: 'PARTNER',
      };
      this.documents.push(created);
      return of(created);
    });
  }

  uploadDocumentFile(id: string, upload: File): Observable<PartnerDocumentFile> {
    return defer(() => {
      const doc = this.ownDocument(id);
      if (!doc) {
        return problem(404, 'NOT_FOUND');
      }
      if (!isEditable(doc)) {
        return problem(409, 'INVALID_STATE_TRANSITION');
      }
      const added: PartnerDocumentFile = {
        id: crypto.randomUUID(),
        version: (doc.currentVersion ?? 1) + (doc.status === 'REJECTED' ? 1 : 0),
        fileName: upload.name,
        contentType: upload.type,
        sizeBytes: upload.size,
        scanStatus: 'PENDING',
      };
      this.replaceDocument({ ...doc, files: [...(doc.files ?? []), added] });
      setTimeout(() => this.finishScan(id, added), FIXTURE_SCAN_MS);
      return of(added);
    });
  }

  submitDocument(id: string, version: number, idempotencyKey: string): Observable<PartnerDocument> {
    return this.once(idempotencyKey, () => {
      const doc = this.ownDocument(id);
      if (!doc) {
        return problem(404, 'NOT_FOUND');
      }
      if (doc.version !== version || !isEditable(doc)) {
        return problem(409, 'VERSION_CONFLICT');
      }
      if (submissionState(doc) !== 'ready') {
        return problem(422, 'VALIDATION_ERROR');
      }
      const submitted: PartnerDocument = {
        ...doc,
        status: LogisticsService.DocumentStatus.Submitted,
        currentVersion: (doc.currentVersion ?? 1) + (doc.status === 'REJECTED' ? 1 : 0),
        rejectReason: null,
        version: version + 1,
      };
      this.replaceDocument(submitted);
      return of(submitted);
    });
  }

  /** Đối tác chỉ ghi được chứng từ do phía mình tạo; chứng từ khác coi như không có. */
  private ownDocument(id: string): PartnerDocument | undefined {
    return this.documents.find((d) => d.id === id && d.source === 'PARTNER' && isOwnedByPartner(d.partnerId, this.partnerId));
  }

  private replaceDocument(doc: PartnerDocument): void {
    this.documents[this.documents.findIndex((d) => d.id === doc.id)] = doc;
  }

  private finishScan(documentId: string, scanned: PartnerDocumentFile): void {
    const doc = this.ownDocument(documentId);
    if (doc) {
      const scanStatus = scanned.fileName?.toLowerCase().includes('infected') ? 'INFECTED' : 'CLEAN';
      this.replaceDocument({ ...doc, files: doc.files?.map((f) => (f.id === scanned.id ? { ...f, scanStatus } : f)) });
    }
  }

  private once<T>(key: string, action: () => Observable<T>): Observable<T> {
    return defer(() => {
      this.replies.set(key, this.replies.get(key) ?? action());
      return this.replies.get(key) as Observable<T>;
    });
  }
}
