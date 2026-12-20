/**
 * Logic thuần của màn hình quản lý AI tự duyệt đơn (docs/superpowers/specs/2026-12-20-ai-auto-approve-design.md).
 * Không phụ thuộc Angular để kiểm thử bằng vitest. Backend là nơi quyết định quyền và điều kiện; ở đây chỉ trình bày
 * và kiểm tra nhập liệu sơ bộ.
 */

export type DecisionOutcome = 'APPROVED' | 'SKIPPED' | 'REVOKED';

export const DECISION_OUTCOMES: readonly DecisionOutcome[] = ['APPROVED', 'SKIPPED', 'REVOKED'];

export interface Check {
  code: string;
  ok: boolean;
  detail: string;
}

export interface Decision {
  id: string;
  orderId: string;
  orderNo: string;
  branchId: string;
  outcome: DecisionOutcome;
  summary: string;
  checks: Check[];
  decidedBy: string;
  decidedAt: string;
}

export interface BranchConfig {
  branchId: string;
  enabled: boolean;
  maxOrderAmount: string | null;
  dailyCap: number;
  approvedToday: number;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface Overview {
  globalEnabled: boolean;
  branches: BranchConfig[];
}

export interface ConfigDraft {
  enabled: boolean;
  maxOrderAmount: string;
  dailyCap: string;
}

export interface ConfigWrite {
  enabled: boolean;
  maxOrderAmount: string | null;
  dailyCap: number;
}

export interface PriceBand {
  productId: string;
  currency: string;
  minPrice: string;
  maxPrice: string;
}

export interface BandDraft {
  productId: string;
  currency: string;
  minPrice: string;
  maxPrice: string;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export const DAILY_CAP_MAX = 1000;
const MONEY = /^\d{1,15}(\.\d{1,4})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURRENCY = /^[A-Z]{3}$/;

const OUTCOME_LABELS: Record<DecisionOutcome, string> = {
  APPROVED: 'AI đã duyệt',
  SKIPPED: 'Chuyển người duyệt',
  REVOKED: 'Đã hủy duyệt',
};

export function outcomeLabel(outcome: DecisionOutcome): string {
  return OUTCOME_LABELS[outcome];
}

/** Tên lớp màu trạng thái dùng chung (xnk-status--*). */
export function outcomeTone(outcome: DecisionOutcome): 'approved' | 'pending' | 'rejected' {
  switch (outcome) {
    case 'APPROVED':
      return 'approved';
    case 'REVOKED':
      return 'rejected';
    default:
      return 'pending';
  }
}

const CHECK_LABELS: Record<string, string> = {
  A_STATUS: 'Đơn đang chờ duyệt',
  B_CONTRACT: 'Hợp đồng đã duyệt và còn hiệu lực',
  C_CREDIT: 'Còn hạn mức hợp đồng',
  D_PRICE: 'Đơn giá trong khung giá',
  E_THRESHOLD: 'Dưới ngưỡng cần Giám đốc',
  F_CURRENCY: 'Đồng tiền khớp hợp đồng',
  G_ACTIVE: 'Sản phẩm và đối tác đang hoạt động',
  H_LIMITS: 'Trong giới hạn dòng hàng và trần tiền',
  I_AUTHORSHIP: 'Không phải đơn do AI soạn hoặc nộp',
  J_DAILY_CAP: 'Còn trong trần số đơn mỗi ngày',
  L_PARTNER_HISTORY: 'Đối tác đã có đơn do người duyệt',
};

export function checkLabel(code: string): string {
  return CHECK_LABELS[code] ?? code;
}

export function failedChecks(decision: Pick<Decision, 'checks'>): Check[] {
  return decision.checks.filter((c) => !c.ok);
}

/** Đơn đang do AI duyệt và còn có thể hủy duyệt: bản ghi APPROVED mới nhất của đơn chưa bị hủy duyệt. */
export function canRevoke(
  decision: Decision,
  all: readonly Decision[],
  canManage: boolean,
): boolean {
  if (!canManage || decision.outcome !== 'APPROVED') {
    return false;
  }
  return !all.some(
    (d) =>
      d.orderId === decision.orderId &&
      d.outcome === 'REVOKED' &&
      d.decidedAt >= decision.decidedAt,
  );
}

export function configToDraft(config: BranchConfig): ConfigDraft {
  return {
    enabled: config.enabled,
    maxOrderAmount: config.maxOrderAmount ?? '',
    dailyCap: String(config.dailyCap),
  };
}

export function isMoney(value: string): boolean {
  return MONEY.test(value);
}

/** Trả về khóa chuỗi lỗi (đi qua i18n) hoặc null khi hợp lệ. */
export function configDraftError(draft: ConfigDraft): string | null {
  const max = draft.maxOrderAmount.trim();
  if (max !== '') {
    if (!isMoney(max)) {
      return 'Trần tiền một đơn phải là số không âm, tối đa 4 chữ số thập phân.';
    }
    if (Number(max) <= 0) {
      return 'Trần tiền một đơn phải lớn hơn 0.';
    }
  }
  const cap = draft.dailyCap.trim();
  if (!/^\d{1,4}$/.test(cap) || Number(cap) > DAILY_CAP_MAX) {
    return 'Trần số đơn mỗi ngày phải là số nguyên từ 0 đến 1000.';
  }
  if (draft.enabled && max === '') {
    return 'Bật AI tự duyệt cần đặt trần tiền một đơn; chưa đặt thì AI sẽ không duyệt đơn nào.';
  }
  return null;
}

export function toConfigWrite(draft: ConfigDraft): ConfigWrite {
  const max = draft.maxOrderAmount.trim();
  return {
    enabled: draft.enabled,
    maxOrderAmount: max === '' ? null : max,
    dailyCap: Number(draft.dailyCap.trim()),
  };
}

export function bandDraftError(draft: BandDraft): string | null {
  if (!UUID.test(draft.productId.trim())) {
    return 'Mã sản phẩm phải là UUID.';
  }
  if (!CURRENCY.test(draft.currency.trim())) {
    return 'Đồng tiền gồm 3 chữ cái in hoa, ví dụ USD.';
  }
  if (!isMoney(draft.minPrice.trim()) || !isMoney(draft.maxPrice.trim())) {
    return 'Giá phải là số không âm, tối đa 4 chữ số thập phân.';
  }
  if (Number(draft.maxPrice) < Number(draft.minPrice)) {
    return 'Giá tối đa phải không nhỏ hơn giá tối thiểu.';
  }
  return null;
}

export function toBandWrite(draft: BandDraft): PriceBand {
  return {
    productId: draft.productId.trim(),
    currency: draft.currency.trim(),
    minPrice: draft.minPrice.trim(),
    maxPrice: draft.maxPrice.trim(),
  };
}

export const EMPTY_BAND_DRAFT: BandDraft = {
  productId: '',
  currency: 'USD',
  minPrice: '',
  maxPrice: '',
};

/** Câu trạng thái ở đầu màn hình theo công tắc tổng và số chi nhánh đang bật. */
export function statusLine(overview: Overview): { tone: 'ok' | 'error'; text: string } {
  if (!overview.globalEnabled) {
    return {
      tone: 'error',
      text: 'AI tự duyệt đang TẮT ở cấp ứng dụng: mọi chi nhánh đều không chạy, dù công tắc chi nhánh bật.',
    };
  }
  const on = overview.branches.filter((b) => b.enabled).length;
  return on === 0
    ? {
        tone: 'ok',
        text: 'Công tắc tổng đang bật, nhưng chưa chi nhánh nào được bật. AI chưa duyệt đơn nào.',
      }
    : { tone: 'ok', text: `AI tự duyệt đang chạy ở ${on} chi nhánh.` };
}

export function shortId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}
