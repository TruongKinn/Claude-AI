import { Injectable, inject } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { LogisticsService, TradeService } from 'api-client';
import { AccessContextStore } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import type {
  PartnerDocument,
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

/**
 * Cài đặt mẫu: chỉ trả dữ liệu thuộc đối tác đang đăng nhập, giống phạm vi của backend.
 */
@Injectable()
export class FixturePartnerApi implements PartnerPortalApi {
  private readonly access = inject(AccessContextStore);

  private get partnerId(): string | null {
    return this.access.user()?.partnerId ?? null;
  }

  listOrders(query: PartnerOrderQuery): Observable<PartnerPage<PartnerOrder>> {
    const mine = ORDERS.filter(
      (o) => isOwnedByPartner(o.partnerId, this.partnerId) && (query.status === undefined || o.status === query.status),
    );
    return of(page(mine, query.cursor));
  }

  getOrder(id: string): Observable<PartnerOrder> {
    const found = ORDERS.find((o) => o.id === id && isOwnedByPartner(o.partnerId, this.partnerId));
    return found ? of(found) : throwError(() => new Error('NOT_FOUND'));
  }

  listDocuments(query: PartnerDocumentQuery): Observable<PartnerPage<PartnerDocument>> {
    const mine = DOCUMENTS.filter(
      (d) => isOwnedByPartner(d.partnerId, this.partnerId) && (query.status === undefined || d.status === query.status),
    );
    return of(page(mine, query.cursor));
  }

  getDocument(id: string): Observable<PartnerDocument> {
    const found = DOCUMENTS.find((d) => d.id === id && isOwnedByPartner(d.partnerId, this.partnerId));
    return found ? of(found) : throwError(() => new Error('NOT_FOUND'));
  }

  getFileDownloadUrl(documentId: string, fileId: string): Observable<string> {
    const doc = DOCUMENTS.find((d) => d.id === documentId && isOwnedByPartner(d.partnerId, this.partnerId));
    const f = doc?.files?.find((x) => x.id === fileId);
    if (!f || f.scanStatus !== LogisticsService.DocumentFileScanStatusEnum.Clean) {
      return throwError(() => new Error('NOT_DOWNLOADABLE'));
    }
    return of(`https://files.invalid/fixture/${fileId}`);
  }
}
