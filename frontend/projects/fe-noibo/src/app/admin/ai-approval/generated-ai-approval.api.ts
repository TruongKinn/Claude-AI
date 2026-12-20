import { Injectable, inject } from '@angular/core';
import { map, switchMap } from 'rxjs';
import type { Observable } from 'rxjs';
import { AiApprovalService, TradeService } from 'api-client';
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

/**
 * Cài đặt thật: gọi client sinh từ contracts/openapi/ai-approval.yaml. Lỗi HTTP đi qua problemDetailsInterceptor.
 * Hủy duyệt đọc ETag hiện tại của đơn (TradeService.OrdersApi) để gửi If-Match; đơn đã đổi thì backend trả 409.
 */
@Injectable()
export class GeneratedAiApprovalApi implements AiApprovalApi {
  private readonly api = inject(AiApprovalService.AiApprovalApi);
  private readonly orders = inject(TradeService.OrdersApi);

  overview(): Observable<Overview> {
    return this.api.getAiApprovalOverview() as Observable<Overview>;
  }

  decisions(
    outcome: DecisionOutcome | null,
    cursor: string | null,
    limit: number,
  ): Observable<CursorPage<Decision>> {
    return this.api
      .listAiApprovalDecisions({
        limit,
        cursor: cursor ?? undefined,
        outcome: outcome ?? undefined,
      })
      .pipe(
        map((page) => ({
          items: page.items as unknown as Decision[],
          nextCursor: page.nextCursor ?? null,
        })),
      );
  }

  updateConfig(branchId: string, body: ConfigWrite): Observable<BranchConfig> {
    return this.api.updateAiApprovalConfig({
      branchId,
      configWrite: body,
    }) as Observable<BranchConfig>;
  }

  priceBands(cursor: string | null, limit: number): Observable<CursorPage<PriceBand>> {
    return this.api
      .listAiPriceBands({ limit, cursor: cursor ?? undefined })
      .pipe(
        map((page) => ({ items: page.items as PriceBand[], nextCursor: page.nextCursor ?? null })),
      );
  }

  upsertBand(body: BandDraft): Observable<PriceBand> {
    return this.api.upsertAiPriceBand({
      priceBandWrite: toBandWrite(body),
    }) as Observable<PriceBand>;
  }

  deleteBand(productId: string, currency: string): Observable<void> {
    return this.api.deleteAiPriceBand({ productId, currency }).pipe(map(() => undefined));
  }

  revoke(orderId: string, reason: string): Observable<void> {
    return this.orders.getOrder({ id: orderId }, 'response').pipe(
      switchMap((res) =>
        this.api.revokeAiApproval({
          orderId,
          ifMatch: res.headers.get('ETag') ?? '',
          revokeRequest: { reason },
        }),
      ),
      map(() => undefined),
    );
  }
}
