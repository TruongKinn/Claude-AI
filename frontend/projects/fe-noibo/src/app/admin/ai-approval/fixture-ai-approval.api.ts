import { Injectable } from '@angular/core';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import type { AiApprovalApi } from './ai-approval.api';
import type {
  BandDraft,
  BranchConfig,
  ConfigWrite,
  CursorPage,
  Decision,
  DecisionOutcome,
  Overview,
  PriceBand,
} from './ai-approval.logic';
import { toBandWrite } from './ai-approval.logic';

const BRANCH_HN = '0196f000-0000-7000-8000-0000000000b1';
const BRANCH_HCM = '0196f000-0000-7000-8000-0000000000b2';
const PRODUCT_A = '0196f000-0000-7000-8000-0000000000c1';
const NOW = Date.parse('2026-12-20T03:00:00+07:00');

function at(minutesAgo: number): string {
  return new Date(NOW - minutesAgo * 60_000).toISOString();
}

const OK_CHECKS = [
  { code: 'A_STATUS', ok: true, detail: 'Đơn đang chờ duyệt' },
  { code: 'B_CONTRACT', ok: true, detail: 'Hợp đồng đã duyệt và còn hiệu lực' },
  { code: 'C_CREDIT', ok: true, detail: 'Còn trong hạn mức hợp đồng' },
  { code: 'D_PRICE', ok: true, detail: 'Đơn giá trong khung' },
  { code: 'E_THRESHOLD', ok: true, detail: 'Dưới ngưỡng cần Giám đốc' },
];

/** Dữ liệu mẫu khi chạy chế độ fixture (không có backend). Lưu trong bộ nhớ, mất khi tải lại trang. */
@Injectable()
export class FixtureAiApprovalApi implements AiApprovalApi {
  private branches: BranchConfig[] = [
    {
      branchId: BRANCH_HN,
      enabled: true,
      maxOrderAmount: '50000',
      dailyCap: 20,
      approvedToday: 2,
      updatedAt: at(600),
      updatedBy: 'gd.hn',
    },
    {
      branchId: BRANCH_HCM,
      enabled: false,
      maxOrderAmount: null,
      dailyCap: 20,
      approvedToday: 0,
      updatedAt: null,
      updatedBy: null,
    },
  ];
  private bands: PriceBand[] = [
    { productId: PRODUCT_A, currency: 'USD', minPrice: '8', maxPrice: '14' },
  ];
  private log: Decision[] = [
    {
      id: 'd3',
      orderId: 'o3',
      orderNo: 'DH-2026-000103',
      branchId: BRANCH_HN,
      outcome: 'SKIPPED',
      summary: 'Không tự duyệt, cần người duyệt. Điều kiện chưa đạt: D_PRICE',
      decidedBy: 'svc-ai-approver',
      decidedAt: at(10),
      checks: [
        ...OK_CHECKS.slice(0, 3),
        { code: 'D_PRICE', ok: false, detail: 'Dòng 1: đơn giá ngoài khung giá' },
      ],
    },
    {
      id: 'd2',
      orderId: 'o2',
      orderNo: 'DH-2026-000102',
      branchId: BRANCH_HN,
      outcome: 'APPROVED',
      summary: 'AI đã duyệt đơn DH-2026-000102',
      decidedBy: 'svc-ai-approver',
      decidedAt: at(45),
      checks: OK_CHECKS,
    },
    {
      id: 'd1',
      orderId: 'o1',
      orderNo: 'DH-2026-000101',
      branchId: BRANCH_HN,
      outcome: 'APPROVED',
      summary: 'AI đã duyệt đơn DH-2026-000101',
      decidedBy: 'svc-ai-approver',
      decidedAt: at(120),
      checks: OK_CHECKS,
    },
  ];

  overview(): Observable<Overview> {
    return of({ globalEnabled: true, branches: this.branches.map((b) => ({ ...b })) });
  }

  decisions(
    outcome: DecisionOutcome | null,
    _cursor: string | null,
    _limit: number,
  ): Observable<CursorPage<Decision>> {
    return of({
      items: this.log.filter((d) => outcome === null || d.outcome === outcome),
      nextCursor: null,
    });
  }

  updateConfig(branchId: string, body: ConfigWrite): Observable<BranchConfig> {
    const current = this.branches.find((b) => b.branchId === branchId);
    if (!current) {
      return throwError(() => new Error('Không tìm thấy chi nhánh'));
    }
    const next: BranchConfig = {
      ...current,
      enabled: body.enabled,
      maxOrderAmount: body.maxOrderAmount,
      dailyCap: body.dailyCap,
      updatedAt: new Date(NOW).toISOString(),
      updatedBy: 'gd.hn',
    };
    this.branches = this.branches.map((b) => (b.branchId === branchId ? next : b));
    return of({ ...next });
  }

  priceBands(_cursor: string | null, _limit: number): Observable<CursorPage<PriceBand>> {
    return of({ items: this.bands.map((b) => ({ ...b })), nextCursor: null });
  }

  upsertBand(body: BandDraft): Observable<PriceBand> {
    const band = toBandWrite(body);
    this.bands = [
      ...this.bands.filter(
        (b) => !(b.productId === band.productId && b.currency === band.currency),
      ),
      band,
    ];
    return of(band);
  }

  deleteBand(productId: string, currency: string): Observable<void> {
    this.bands = this.bands.filter((b) => !(b.productId === productId && b.currency === currency));
    return of(undefined);
  }

  revoke(orderId: string, reason: string): Observable<void> {
    const target = this.log.find((d) => d.orderId === orderId && d.outcome === 'APPROVED');
    if (!target) {
      return throwError(() => new Error('Chỉ hủy duyệt được đơn do AI duyệt'));
    }
    this.log = [
      {
        id: `r-${this.log.length}`,
        orderId,
        orderNo: target.orderNo,
        branchId: target.branchId,
        outcome: 'REVOKED',
        summary: `Đã hủy duyệt đơn ${target.orderNo}: ${reason}`,
        decidedBy: 'gd.hn',
        decidedAt: new Date(NOW).toISOString(),
        checks: [],
      },
      ...this.log,
    ];
    return of(undefined);
  }
}
