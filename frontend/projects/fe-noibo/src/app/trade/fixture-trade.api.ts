import { Injectable, inject } from '@angular/core';
import { Observable, defer, of, throwError } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import {
  lineTotal,
  canTransitionContract,
  canTransitionOrder,
  directorCheck,
  todayInVietnam,
  DIRECTOR_ROLE,
} from './trade.logic';
import {
  canEditLc,
  canTransitionLc,
  daysBetween,
  lcNoteRequired,
  nextLcDeadline,
  presentationDeadline,
} from './lc/lc.logic';
import type { TradeApi } from './trade.api';
import type {
  ApprovalThreshold,
  ContractItem,
  ContractQuery,
  ContractStatus,
  ContractWriteBody,
  CursorPage,
  OffsetPage,
  LcItem,
  LcQuery,
  LcStatus,
  LcWriteBody,
  OrderImportErrorPage,
  OrderImportError,
  OrderImportJob,
  OrderItem,
  OrderQuery,
  OrderStatus,
  OrderWriteBody,
  WithEtag,
} from './models';

/** Id khớp với dữ liệu mẫu của master (master-data/fixture-master-data.api.ts). */
const BRANCH_HN = '00000000-0000-4000-8000-000000000001';
const PARTNER_A = '10000000-0000-4000-8000-00000000000a';
const PARTNER_B = '10000000-0000-4000-8000-00000000000b';
const PRODUCT_1 = '30000000-0000-4000-8000-000000000001';
const PRODUCT_2 = '30000000-0000-4000-8000-000000000002';
const USER_KD_HN = '20000000-0000-4000-8000-000000000001';

const CURRENCY_SCALE: Record<string, number> = { USD: 2, EUR: 2, JPY: 0, VND: 0 };

const PRODUCTS: Record<string, { sku: string; hsCode: string; unit: string }> = {
  [PRODUCT_1]: { sku: 'SP-001', hsCode: '8482.10', unit: 'Cái' },
  [PRODUCT_2]: { sku: 'SP-002', hsCode: '8537.10', unit: 'Bộ' },
};

const THRESHOLDS: ApprovalThreshold[] = [
  { currency: 'USD', amount: '100000.0000', effectiveFrom: '2026-01-01' },
];

/** Dữ liệu mẫu trong bộ nhớ, chỉ để xem giao diện khi chưa có backend. Không chứa thông tin thật. */
const SEED_CONTRACTS: ContractItem[] = [
  {
    id: '40000000-0000-4000-8000-000000000001',
    no: 'HD-2026-0001',
    partnerId: PARTNER_A,
    branchId: BRANCH_HN,
    direction: 'IMPORT',
    incoterm: 'FOB',
    incotermPlace: 'Shenzhen',
    currency: 'USD',
    totalValue: '80000.0000',
    signedDate: '2026-11-02',
    validFrom: '2026-11-02',
    validTo: '2027-06-30',
    status: 'APPROVED',
    requiresDirectorApproval: false,
    submittedBy: USER_KD_HN,
    approvedBy: '20000000-0000-4000-8000-000000000002',
    version: 3,
    paymentTerms: [
      { percent: '30', trigger: 'ORDER_DATE', days: 0 },
      { percent: '70', trigger: 'BL_DATE', days: 30 },
    ],
  },
  {
    id: '40000000-0000-4000-8000-000000000002',
    no: 'HD-2026-0002',
    partnerId: PARTNER_A,
    branchId: BRANCH_HN,
    direction: 'IMPORT',
    incoterm: 'CIF',
    currency: 'USD',
    totalValue: '150000.0000',
    signedDate: '2026-12-10',
    validFrom: '2026-12-10',
    validTo: '2027-12-31',
    status: 'PENDING_APPROVAL',
    requiresDirectorApproval: true,
    submittedBy: USER_KD_HN,
    version: 2,
  },
  {
    id: '40000000-0000-4000-8000-000000000003',
    no: 'HD-2026-0003',
    partnerId: PARTNER_B,
    branchId: BRANCH_HN,
    direction: 'EXPORT',
    incoterm: 'DAP',
    currency: 'JPY',
    totalValue: '12000000.0000',
    signedDate: '2026-12-15',
    status: 'DRAFT',
    version: 1,
  },
  {
    id: '40000000-0000-4000-8000-000000000004',
    no: 'HD-2026-0004',
    partnerId: PARTNER_A,
    branchId: BRANCH_HN,
    direction: 'IMPORT',
    incoterm: 'EXW',
    currency: 'EUR',
    totalValue: '40000.0000',
    signedDate: '2026-12-12',
    status: 'PENDING_APPROVAL',
    requiresDirectorApproval: false,
    submittedBy: USER_KD_HN,
    version: 1,
  },
];

const SEED_ORDERS: OrderItem[] = [
  {
    id: '50000000-0000-4000-8000-000000000001',
    no: 'DH-2026-0001',
    contractId: '40000000-0000-4000-8000-000000000001',
    partnerId: PARTNER_A,
    branchId: BRANCH_HN,
    direction: 'IMPORT',
    currency: 'USD',
    orderDate: '2026-11-05',
    totalAmount: '4550.00',
    status: 'APPROVED',
    version: 2,
    partnerConfirmation: 'CHANGE_REQUESTED',
    partnerNote: 'Xin dời ngày giao sang tuần sau.',
    partnerRespondedAt: '2026-11-06T03:20:00Z',
    lines: [
      {
        lineNo: 1,
        productId: PRODUCT_1,
        productSku: 'SP-001',
        hsCode: '8482.10',
        unit: 'Cái',
        quantity: '100.0000',
        unitPrice: '45.5000',
        lineTotal: '4550.00',
      },
    ],
  },
  {
    id: '50000000-0000-4000-8000-000000000002',
    no: 'DH-2026-0002',
    contractId: '40000000-0000-4000-8000-000000000001',
    partnerId: PARTNER_A,
    branchId: BRANCH_HN,
    direction: 'IMPORT',
    currency: 'USD',
    orderDate: '2026-12-01',
    totalAmount: '2400.00',
    status: 'SUBMITTED',
    version: 1,
    partnerConfirmation: 'PENDING',
    lines: [
      {
        lineNo: 1,
        productId: PRODUCT_2,
        productSku: 'SP-002',
        hsCode: '8537.10',
        unit: 'Bộ',
        quantity: '10.0000',
        unitPrice: '240.0000',
        lineTotal: '2400.00',
      },
    ],
  },
];

/** L/C mẫu: một đang chờ giao hàng, một có sai biệt và đã quá hạn xuất trình. Hạn được tính khi đọc. */
const SEED_LCS: LcItem[] = [
  {
    id: '60000000-0000-4000-8000-000000000001',
    lcNo: 'LC-2026-0001',
    contractId: '40000000-0000-4000-8000-000000000001',
    contractNo: 'HD-2026-0001',
    orderId: '50000000-0000-4000-8000-000000000001',
    partnerId: PARTNER_A,
    branchId: BRANCH_HN,
    direction: 'IMPORT',
    issuingBank: 'Ngân hàng mẫu A',
    advisingBank: 'Sample Bank B',
    currency: 'USD',
    amount: '4550.0000',
    tolerancePercent: '5',
    issueDate: '2026-11-10',
    expiryDate: '2027-02-28',
    latestShipmentDate: '2026-12-31',
    presentationDays: 21,
    shippedDate: null,
    note: null,
    status: 'ISSUED',
    version: 2,
    history: [
      {
        fromStatus: null,
        toStatus: 'DRAFT',
        actorId: USER_KD_HN,
        note: null,
        at: '2026-11-08T02:00:00Z',
      },
      {
        fromStatus: 'DRAFT',
        toStatus: 'ISSUED',
        actorId: USER_KD_HN,
        note: null,
        at: '2026-11-10T03:30:00Z',
      },
    ],
  },
  {
    id: '60000000-0000-4000-8000-000000000002',
    lcNo: 'LC-2026-0002',
    contractId: '40000000-0000-4000-8000-000000000001',
    contractNo: 'HD-2026-0001',
    orderId: null,
    partnerId: PARTNER_A,
    branchId: BRANCH_HN,
    direction: 'IMPORT',
    issuingBank: 'Ngân hàng mẫu A',
    advisingBank: null,
    currency: 'USD',
    amount: '20000.0000',
    tolerancePercent: null,
    issueDate: '2026-11-01',
    expiryDate: '2027-01-31',
    latestShipmentDate: '2026-12-10',
    presentationDays: 21,
    shippedDate: '2026-12-01',
    note: null,
    status: 'DISCREPANT',
    version: 4,
    history: [
      {
        fromStatus: null,
        toStatus: 'DRAFT',
        actorId: USER_KD_HN,
        note: null,
        at: '2026-10-30T02:00:00Z',
      },
      {
        fromStatus: 'DRAFT',
        toStatus: 'ISSUED',
        actorId: USER_KD_HN,
        note: null,
        at: '2026-11-01T02:00:00Z',
      },
      {
        fromStatus: 'ISSUED',
        toStatus: 'PRESENTED',
        actorId: USER_KD_HN,
        note: null,
        at: '2026-12-08T02:00:00Z',
      },
      {
        fromStatus: 'PRESENTED',
        toStatus: 'DISCREPANT',
        actorId: USER_KD_HN,
        note: 'Sai trọng lượng trên phiếu đóng gói',
        at: '2026-12-11T02:00:00Z',
      },
    ],
  },
];

/** Lỗi giống hệt cách trade-service trả về (RFC 9457 với mã nghiệp vụ). */
function problem(httpStatus: number, code: string, title: string): ApiProblemError {
  return new ApiProblemError({ status: httpStatus, code, title, detail: title }, httpStatus);
}

const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

/** 50 dòng lỗi rải đều trên 5.000 dòng, với các lý do thường gặp. Dòng 1 là tiêu đề nên dữ liệu bắt đầu từ dòng 2. */
function seedImportErrors(): OrderImportError[] {
  const reasons: { field: string; message: string }[] = [
    { field: 'partnerCode', message: 'Mã đối tác không tồn tại' },
    { field: 'productSku', message: 'Sản phẩm chưa có trong danh mục' },
    { field: 'quantity', message: 'Số lượng phải lớn hơn 0' },
    { field: 'orderDate', message: 'Ngày đơn không đúng định dạng yyyy-mm-dd' },
  ];
  return Array.from({ length: 50 }, (_, i) => {
    const reason = reasons[i % reasons.length] ?? reasons[0]!;
    return { rowNo: (i + 1) * 100, field: reason.field, message: reason.message };
  });
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function page<T>(items: T[], query: { limit?: number; cursor?: string }): CursorPage<T> {
  const limit = query.limit ?? 20;
  const start = query.cursor ? Number(query.cursor) : 0;
  const slice = items.slice(start, start + limit);
  const next = start + limit < items.length ? String(start + limit) : null;
  return { items: clone(slice), nextCursor: next };
}

/**
 * Dữ liệu mẫu trong bộ nhớ cho trade. Áp cùng bảng chuyển trạng thái và quy tắc duyệt với backend,
 * để giao diện chạy được khi trade-service chưa lên. Không thay thế kiểm thử với backend thật.
 */
@Injectable()
export class FixtureTradeApi implements TradeApi {
  private readonly access = inject(AccessContextStore);

  private contracts: ContractItem[] = clone(SEED_CONTRACTS);
  private orders: OrderItem[] = clone(SEED_ORDERS);
  private lcs: LcItem[] = clone(SEED_LCS);
  private seq = 100;
  private readonly imports: {
    idempotencyKey: string;
    job: OrderImportJob;
    errors: OrderImportError[];
  }[] = [];

  listContracts(query: ContractQuery): Observable<OffsetPage<ContractItem>> {
    return defer(() => {
      const rows = this.contracts.filter(
        (c) =>
          (!query.branchId || c.branchId === query.branchId) &&
          (!query.status || c.status === query.status) &&
          (!query.partnerId || c.partnerId === query.partnerId) &&
          (!query.direction || c.direction === query.direction) &&
          (!query.currency || c.currency === query.currency),
      );
      const pageNo = query.page ?? 0;
      const size = query.size ?? 20;
      return [
        {
          items: clone(rows.slice(pageNo * size, pageNo * size + size)),
          page: pageNo,
          size,
          totalItems: rows.length,
        },
      ];
    });
  }

  getContract(id: string): Observable<WithEtag<ContractItem>> {
    return defer(() => {
      const c = this.findContract(id);
      return c
        ? [{ value: clone(c), etag: String(c.version ?? 1) }]
        : throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy hợp đồng'));
    });
  }

  createContract(body: ContractWriteBody): Observable<ContractItem> {
    return defer(() => {
      const created: ContractItem = {
        ...clone(body),
        id: this.newId(),
        no: `HD-2026-${String(this.seq++).padStart(4, '0')}`,
        status: 'DRAFT',
        version: 1,
      };
      this.contracts = [created, ...this.contracts];
      return [clone(created)];
    });
  }

  updateContract(id: string, etag: string, body: ContractWriteBody): Observable<ContractItem> {
    return defer(() => {
      const c = this.requireContract(id, etag);
      if (c.status !== 'DRAFT' && c.status !== 'APPROVED') {
        return throwError(() =>
          problem(409, 'INVALID_STATE_TRANSITION', 'Không sửa được hợp đồng ở trạng thái này'),
        );
      }
      Object.assign(c, clone(body));
      // Sửa hợp đồng đã duyệt đưa về chờ duyệt lại.
      if (c.status === 'APPROVED') {
        c.status = 'PENDING_APPROVAL';
        c.approvedBy = null;
      }
      c.version = (c.version ?? 1) + 1;
      return [clone(c)];
    });
  }

  submitContract(id: string, etag: string): Observable<ContractItem> {
    return this.transitionContract(id, etag, 'PENDING_APPROVAL', (c) => {
      const check = directorCheck(c.totalValue, c.currency, todayInVietnam(), THRESHOLDS);
      c.requiresDirectorApproval = check.required;
      c.submittedBy = this.access.user()?.id ?? null;
    });
  }

  approveContract(id: string, etag: string): Observable<ContractItem> {
    return defer(() => {
      const c = this.requireContract(id, etag);
      const user = this.access.user();
      if (user && c.submittedBy === user.id) {
        return throwError(() =>
          problem(403, 'SELF_APPROVAL_FORBIDDEN', 'Người nộp không được tự duyệt'),
        );
      }
      if (c.requiresDirectorApproval && !(user?.roles ?? []).includes(DIRECTOR_ROLE)) {
        return throwError(() => problem(403, 'APPROVAL_ROLE_REQUIRED', 'Cần Giám đốc XNK duyệt'));
      }
      return this.transitionContract(id, etag, 'APPROVED', (x) => {
        x.approvedBy = user?.id ?? null;
      });
    });
  }

  rejectContract(id: string, etag: string, reason: string): Observable<ContractItem> {
    return this.transitionContract(id, etag, 'DRAFT', (c) => {
      c.rejectReason = reason;
    });
  }

  cancelContract(id: string, etag: string): Observable<ContractItem> {
    return this.transitionContract(id, etag, 'CANCELLED');
  }

  listOrders(query: OrderQuery): Observable<CursorPage<OrderItem>> {
    return defer(() => {
      const rows = this.orders.filter(
        (o) =>
          (!query.branchId || o.branchId === query.branchId) &&
          (!query.status || o.status === query.status) &&
          (!query.contractId || o.contractId === query.contractId) &&
          (!query.direction || o.direction === query.direction) &&
          (!query.partnerId || o.partnerId === query.partnerId),
      );
      return [page(rows, query)];
    });
  }

  getOrder(id: string): Observable<WithEtag<OrderItem>> {
    return defer(() => {
      const o = this.orders.find((x) => x.id === id);
      return o
        ? [{ value: clone(o), etag: String(o.version ?? 1) }]
        : throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng'));
    });
  }

  createOrder(body: OrderWriteBody): Observable<OrderItem> {
    return defer(() => {
      const contract = this.findContract(body.contractId);
      if (!contract || contract.status !== 'APPROVED') {
        return throwError(() => problem(422, 'CONTRACT_NOT_APPROVED', 'Hợp đồng chưa được duyệt'));
      }
      const created = this.buildOrder(
        contract,
        body,
        this.newId(),
        `DH-2026-${String(this.seq++).padStart(4, '0')}`,
      );
      this.orders = [created, ...this.orders];
      return [clone(created)];
    });
  }

  updateOrder(id: string, etag: string, body: OrderWriteBody): Observable<OrderItem> {
    return defer(() => {
      const o = this.requireOrder(id, etag);
      if (o.status !== 'DRAFT' && o.status !== 'REJECTED') {
        return throwError(() =>
          problem(409, 'INVALID_STATE_TRANSITION', 'Chỉ sửa đơn ở trạng thái nháp hoặc bị từ chối'),
        );
      }
      const contract = this.findContract(body.contractId);
      if (!contract) {
        return throwError(() => problem(422, 'CONTRACT_NOT_APPROVED', 'Hợp đồng chưa được duyệt'));
      }
      const rebuilt = this.buildOrder(contract, body, o.id, o.no);
      Object.assign(o, { ...rebuilt, status: o.status, version: (o.version ?? 1) + 1 });
      return [clone(o)];
    });
  }

  submitOrder(id: string, etag: string): Observable<OrderItem> {
    return this.transitionOrder(id, etag, 'SUBMITTED');
  }

  approveOrder(id: string, etag: string): Observable<OrderItem> {
    return this.transitionOrder(id, etag, 'APPROVED');
  }

  rejectOrder(id: string, etag: string): Observable<OrderItem> {
    return this.transitionOrder(id, etag, 'REJECTED');
  }

  cancelOrder(id: string, etag: string): Observable<OrderItem> {
    return this.transitionOrder(id, etag, 'CANCELLED');
  }

  listLettersOfCredit(query: LcQuery): Observable<CursorPage<LcItem>> {
    return defer(() => {
      const rows = this.lcs
        .filter(
          (l) =>
            (!query.branchId || l.branchId === query.branchId) &&
            (!query.status || l.status === query.status) &&
            (!query.contractId || l.contractId === query.contractId),
        )
        .map((l) => ({ ...this.withDeadlines(l), history: undefined }))
        .sort((a, b) => (a.nextDeadline ?? '9999').localeCompare(b.nextDeadline ?? '9999'));
      return [page(rows, query)];
    });
  }

  getLetterOfCredit(id: string): Observable<WithEtag<LcItem>> {
    return defer(() => {
      const lc = this.lcs.find((l) => l.id === id);
      return lc
        ? [{ value: this.withDeadlines(lc), etag: String(lc.version) }]
        : throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy L/C'));
    });
  }

  createLetterOfCredit(body: LcWriteBody): Observable<LcItem> {
    return defer(() => {
      const contract = this.findContract(body.contractId);
      if (!contract || contract.status !== 'APPROVED') {
        return throwError(() => problem(422, 'CONTRACT_NOT_APPROVED', 'Hợp đồng chưa được duyệt'));
      }
      const created: LcItem = {
        ...clone(body),
        id: this.newId(),
        contractNo: contract.no,
        partnerId: contract.partnerId,
        branchId: contract.branchId,
        direction: contract.direction,
        currency: contract.currency,
        status: 'DRAFT',
        version: 1,
        history: [
          {
            fromStatus: null,
            toStatus: 'DRAFT',
            actorId: this.actorId(),
            note: null,
            at: new Date().toISOString(),
          },
        ],
      };
      this.lcs = [created, ...this.lcs];
      return [this.withDeadlines(created)];
    });
  }

  updateLetterOfCredit(id: string, etag: string, body: LcWriteBody): Observable<LcItem> {
    return defer(() => {
      const lc = this.requireLc(id, etag);
      if (!canEditLc(lc.status)) {
        return throwError(() =>
          problem(409, 'INVALID_STATE_TRANSITION', 'Không sửa được L/C ở trạng thái này'),
        );
      }
      Object.assign(lc, clone(body), { contractId: lc.contractId, version: lc.version + 1 });
      return [this.withDeadlines(lc)];
    });
  }

  changeLetterOfCreditStatus(
    id: string,
    etag: string,
    toStatus: LcStatus,
    note?: string,
  ): Observable<LcItem> {
    return defer(() => {
      const lc = this.requireLc(id, etag);
      if (!canTransitionLc(lc.status, toStatus)) {
        return throwError(() =>
          problem(409, 'INVALID_STATE_TRANSITION', `Không chuyển từ ${lc.status} sang ${toStatus}`),
        );
      }
      if (lcNoteRequired(toStatus) && !note?.trim()) {
        return throwError(() => problem(422, 'VALIDATION_FAILED', 'Cần ghi lý do'));
      }
      lc.history = [
        ...(lc.history ?? []),
        {
          fromStatus: lc.status,
          toStatus,
          actorId: this.actorId(),
          note: note ?? null,
          at: new Date().toISOString(),
        },
      ];
      lc.status = toStatus;
      lc.version += 1;
      return [this.withDeadlines(lc)];
    });
  }

  /** Backend tính hạn khi trả về; bản mẫu làm giống vậy theo ngày hôm nay. */
  private withDeadlines(lc: LcItem): LcItem {
    const next = nextLcDeadline(lc);
    return clone({
      ...lc,
      presentationDeadline: presentationDeadline(lc),
      nextDeadlineType: next?.type ?? null,
      nextDeadline: next?.date ?? null,
      daysLeft: next ? daysBetween(todayInVietnam(), next.date) : null,
    });
  }

  private requireLc(id: string, etag: string): LcItem {
    const lc = this.lcs.find((l) => l.id === id);
    if (!lc) {
      throw problem(404, 'NOT_FOUND', 'Không tìm thấy L/C');
    }
    if (String(lc.version) !== etag) {
      throw problem(409, 'VERSION_CONFLICT', 'Dữ liệu đã thay đổi');
    }
    return lc;
  }

  private actorId(): string {
    return this.access.user()?.id ?? USER_KD_HN;
  }

  listApprovalThresholds(): Observable<ApprovalThreshold[]> {
    return defer(() => [clone(THRESHOLDS)]);
  }

  private transitionContract(
    id: string,
    etag: string,
    to: ContractStatus,
    mutate?: (c: ContractItem) => void,
  ): Observable<ContractItem> {
    return defer(() => {
      const c = this.requireContract(id, etag);
      if (!canTransitionContract(c.status, to)) {
        return throwError(() =>
          problem(409, 'INVALID_STATE_TRANSITION', `Không chuyển từ ${c.status} sang ${to}`),
        );
      }
      c.status = to;
      mutate?.(c);
      c.version = (c.version ?? 1) + 1;
      return [clone(c)];
    });
  }

  private transitionOrder(id: string, etag: string, to: OrderStatus): Observable<OrderItem> {
    return defer(() => {
      const o = this.requireOrder(id, etag);
      if (!canTransitionOrder(o.status, to)) {
        return throwError(() =>
          problem(409, 'INVALID_STATE_TRANSITION', `Không chuyển từ ${o.status} sang ${to}`),
        );
      }
      o.status = to;
      o.version = (o.version ?? 1) + 1;
      return [clone(o)];
    });
  }

  private buildOrder(
    contract: ContractItem,
    body: OrderWriteBody,
    id: string,
    no: string,
  ): OrderItem {
    const scale = CURRENCY_SCALE[contract.currency] ?? 2;
    const lines = body.lines.map((l, i) => {
      const product = PRODUCTS[l.productId];
      return {
        productId: l.productId,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineNo: i + 1,
        productSku: product?.sku,
        hsCode: product?.hsCode,
        unit: product?.unit,
        lineTotal: lineTotal(l.quantity, l.unitPrice, scale) ?? '0',
      };
    });
    const sum = lines.reduce((acc, l) => acc + Number(l.lineTotal), 0);
    return {
      id,
      no,
      contractId: contract.id,
      partnerId: contract.partnerId,
      branchId: contract.branchId,
      direction: contract.direction,
      currency: contract.currency,
      orderDate: body.orderDate,
      totalAmount: (Math.round(sum * 10 ** scale) / 10 ** scale).toFixed(scale),
      status: 'DRAFT',
      partnerConfirmation: 'PENDING',
      lines,
      version: 1,
    };
  }

  private findContract(id: string): ContractItem | undefined {
    return this.contracts.find((c) => c.id === id);
  }

  private requireContract(id: string, etag: string): ContractItem {
    const c = this.findContract(id);
    if (!c) {
      throw problem(404, 'NOT_FOUND', 'Không tìm thấy hợp đồng');
    }
    if (String(c.version ?? 1) !== etag) {
      throw problem(409, 'VERSION_CONFLICT', 'Dữ liệu đã thay đổi');
    }
    return c;
  }

  private requireOrder(id: string, etag: string): OrderItem {
    const o = this.orders.find((x) => x.id === id);
    if (!o) {
      throw problem(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng');
    }
    if (String(o.version ?? 1) !== etag) {
      throw problem(409, 'VERSION_CONFLICT', 'Dữ liệu đã thay đổi');
    }
    return o;
  }

  private newId(): string {
    return crypto.randomUUID();
  }

  /** Mô phỏng nhập nền: job đi từ QUEUED sang DONE sau vài giây, với 50 dòng lỗi trên 5.000 dòng (giống kịch bản quickstart). */
  startOrderImport(file: File, idempotencyKey: string): Observable<OrderImportJob> {
    return defer(() => {
      if (!/\.xlsx$/i.test(file.name))
        return throwError(() => problem(415, 'UNSUPPORTED_MEDIA_TYPE', 'Chỉ nhận tệp .xlsx'));
      if (file.size > MAX_IMPORT_BYTES)
        return throwError(() => problem(413, 'PAYLOAD_TOO_LARGE', 'Tệp vượt quá 20 MB'));
      const existing = this.imports.find((j) => j.idempotencyKey === idempotencyKey);
      if (existing) return of(clone(existing.job));
      const job: OrderImportJob = {
        id: crypto.randomUUID(),
        status: 'QUEUED',
        totalRows: 5000,
        okRows: 0,
        errorRows: 0,
        createdAt: new Date().toISOString(),
        finishedAt: null,
      };
      const record = { idempotencyKey, job, errors: seedImportErrors() };
      this.imports.push(record);
      setTimeout(() => (job.status = 'RUNNING'), 500);
      setTimeout(() => {
        job.status = 'DONE';
        job.okRows = 4950;
        job.errorRows = record.errors.length;
        job.finishedAt = new Date().toISOString();
      }, 4000);
      return of(clone(job));
    });
  }

  listOrderImports(
    query: { cursor?: string; limit?: number } = {},
  ): Observable<CursorPage<OrderImportJob>> {
    return defer(() =>
      of(
        page(
          this.imports.map((r) => r.job),
          query,
        ),
      ),
    );
  }

  getOrderImport(id: string): Observable<OrderImportJob> {
    return defer(() => {
      const r = this.imports.find((x) => x.job.id === id);
      return r
        ? of(clone(r.job))
        : throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy lần nhập'));
    });
  }

  listOrderImportErrors(
    id: string,
    pageNo: number,
    size: number,
  ): Observable<OrderImportErrorPage> {
    return defer(() => {
      const r = this.imports.find((x) => x.job.id === id);
      if (!r) return throwError(() => problem(404, 'NOT_FOUND', 'Không tìm thấy lần nhập'));
      const items = r.errors.slice(pageNo * size, (pageNo + 1) * size);
      return of({ page: pageNo, size, totalItems: r.errors.length, items: clone(items) });
    });
  }
}
