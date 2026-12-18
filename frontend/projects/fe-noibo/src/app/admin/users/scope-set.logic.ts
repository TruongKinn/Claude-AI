import type { ContractValueLimit, ScopeSetBody } from '../../master-data/models';

export type ScopeEditError = 'CURRENCY_REQUIRED' | 'AMOUNT_INVALID' | 'AMOUNT_NOT_POSITIVE' | 'AMOUNT_SCALE';

/** Thêm hoặc bỏ một id trong danh sách chọn, giữ thứ tự xuất hiện và không trùng. */
export function toggleId(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** Một mã đồng tiền chỉ có một hạn mức: thay thế dòng cũ nếu đã có. */
export function upsertValueLimit(
  list: readonly ContractValueLimit[],
  currency: string,
  amount: string,
  scale: number,
): { ok: true; list: ContractValueLimit[] } | { ok: false; error: ScopeEditError } {
  if (!currency) {
    return { ok: false, error: 'CURRENCY_REQUIRED' };
  }
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return { ok: false, error: 'AMOUNT_INVALID' };
  }
  if (Number(trimmed) <= 0) {
    return { ok: false, error: 'AMOUNT_NOT_POSITIVE' };
  }
  const decimals = trimmed.split('.')[1]?.length ?? 0;
  if (decimals > scale) {
    return { ok: false, error: 'AMOUNT_SCALE' };
  }
  const next = list.filter((l) => l.currency !== currency);
  next.push({ currency, maxContractValue: trimmed });
  return { ok: true, list: next };
}

/**
 * Chuẩn hóa trước khi gửi PUT /users/{id}/scopes (thay toàn bộ):
 * bỏ id trùng, bỏ mảng rỗng để không ghi thành phạm vi rỗng ngoài ý muốn.
 */
export function cleanScopeSet(scopes: {
  branchIds?: readonly string[];
  partnerIds?: readonly string[];
  currencies?: readonly string[];
  contractValueLimits?: readonly ContractValueLimit[];
}): ScopeSetBody {
  const out: ScopeSetBody = {};
  const branchIds = uniq(scopes.branchIds);
  const partnerIds = uniq(scopes.partnerIds);
  const currencies = uniq(scopes.currencies);
  const limits = scopes.contractValueLimits ?? [];
  if (branchIds.length) out.branchIds = branchIds;
  if (partnerIds.length) out.partnerIds = partnerIds;
  if (currencies.length) out.currencies = currencies;
  if (limits.length) out.contractValueLimits = limits.map((l) => ({ ...l }));
  return out;
}

export function isEmptyScopeSet(scopes: ScopeSetBody): boolean {
  return (
    !scopes.branchIds?.length &&
    !scopes.partnerIds?.length &&
    !scopes.currencies?.length &&
    !scopes.contractValueLimits?.length
  );
}

function uniq(values: readonly string[] | undefined): string[] {
  return [...new Set(values ?? [])];
}
