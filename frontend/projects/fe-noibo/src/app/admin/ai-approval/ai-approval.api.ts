import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  BandDraft,
  ConfigWrite,
  BranchConfig,
  CursorPage,
  Decision,
  DecisionOutcome,
  Overview,
  PriceBand,
} from './ai-approval.logic';

/** Cổng dữ liệu màn hình AI tự duyệt. Hai cài đặt: GeneratedAiApprovalApi (client sinh) và FixtureAiApprovalApi. */
export interface AiApprovalApi {
  overview(): Observable<Overview>;
  decisions(
    outcome: DecisionOutcome | null,
    cursor: string | null,
    limit: number,
  ): Observable<CursorPage<Decision>>;
  /** Cần ai_approval:manage; lỗi 404 khi chi nhánh ngoài phạm vi, 422 khi dữ liệu sai. */
  updateConfig(branchId: string, body: ConfigWrite): Observable<BranchConfig>;
  priceBands(cursor: string | null, limit: number): Observable<CursorPage<PriceBand>>;
  upsertBand(body: BandDraft): Observable<PriceBand>;
  deleteBand(productId: string, currency: string): Observable<void>;
  /** Hủy duyệt đơn do AI duyệt. Bộ chuyển đổi tự đọc phiên bản đơn hiện tại (If-Match); lỗi 409 khi lệch hoặc sai trạng thái. */
  revoke(orderId: string, reason: string): Observable<void>;
}

export const AI_APPROVAL_API = new InjectionToken<AiApprovalApi>('AI_APPROVAL_API');
