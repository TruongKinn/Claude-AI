import type { MasterService } from 'api-client';
import type { SearchHit, SearchType } from '../platform/platform.api';

export const SEARCH_MIN_LENGTH = 2;
/** Thứ tự nhóm kết quả và chip lọc. */
export const SEARCH_TYPES: readonly SearchType[] = ['order', 'document', 'partner'];

export type SearchFailure = 'rate' | 'failed' | null;

/** Chuẩn hóa ô tìm kiếm: bỏ khoảng trắng thừa ở hai đầu và gộp khoảng trắng liên tiếp. */
export function normalizeSearchQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function isSearchable(raw: string): boolean {
  return normalizeSearchQuery(raw).length >= SEARCH_MIN_LENGTH;
}

export function searchTypeLabel(type: SearchType): string {
  switch (type) {
    case 'order':
      return $localize`Đơn hàng`;
    case 'document':
      return $localize`Chứng từ`;
    case 'partner':
      return $localize`Đối tác`;
  }
}

/** Đường dẫn màn hình chi tiết của một kết quả. */
export function hitRoute(hit: SearchHit): string {
  switch (hit.type) {
    case 'order':
      return `/don-hang/${hit.id}`;
    case 'document':
      return `/chung-tu/${hit.id}`;
    case 'partner':
      return `/doi-tac/${hit.id}`;
  }
}

export interface SearchGroup {
  type: SearchType;
  label: string;
  items: SearchHit[];
}

/** Nhóm kết quả theo loại, giữ thứ tự SEARCH_TYPES, bỏ nhóm rỗng. Thứ tự trong nhóm giữ nguyên thứ tự backend (theo điểm). */
export function groupHits(hits: readonly SearchHit[]): SearchGroup[] {
  return SEARCH_TYPES.flatMap((type) => {
    const items = hits.filter((h) => h.type === type);
    return items.length ? [{ type, label: searchTypeLabel(type), items: [...items] }] : [];
  });
}

export interface ScopeContext {
  /** Tên chi nhánh theo id, lấy từ chi nhánh làm việc. */
  branchNames: ReadonlyMap<string, string>;
  /** Đăng nhập bằng tài khoản đối tác: chỉ thấy dữ liệu của chính đối tác đó. */
  isPartner: boolean;
}

/**
 * Nhãn phạm vi hiện trên màn hình tìm kiếm, để người dùng biết kết quả chỉ gồm dữ liệu nào.
 * Nguồn là scopes của GET /me; backend vẫn là nơi thu hẹp kết quả thật.
 */
export function scopeLabels(scopes: MasterService.ScopeSet | null | undefined, ctx: ScopeContext): string[] {
  const labels: string[] = [];
  if (ctx.isPartner) {
    labels.push($localize`Chỉ dữ liệu của đối tác bạn`);
  }
  const branchIds = scopes?.branchIds ?? [];
  if (branchIds.length) {
    const names = branchIds.map((id) => ctx.branchNames.get(id) ?? id.slice(0, 8)).join(', ');
    labels.push($localize`Chi nhánh: ${names}:branches:`);
  }
  const partnerCount = scopes?.partnerIds?.length ?? 0;
  if (!ctx.isPartner && partnerCount) {
    labels.push($localize`Số đối tác trong phạm vi: ${partnerCount}:count:`);
  }
  const currencies = scopes?.currencies ?? [];
  if (currencies.length) {
    labels.push($localize`Đồng tiền: ${currencies.join(', ')}:currencies:`);
  }
  return labels.length ? labels : [$localize`Toàn bộ dữ liệu bạn được xem`];
}

/** 429 là giới hạn tốc độ tìm kiếm; mọi lỗi khác là không tìm được. */
export function searchFailure(httpStatus: number | undefined): SearchFailure {
  if (httpStatus === undefined) return 'failed';
  return httpStatus === 429 ? 'rate' : 'failed';
}
