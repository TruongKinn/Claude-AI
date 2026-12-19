import type { FilterValues } from 'shared-ui';

/** Bộ lọc đọc từ đường dẫn (ví dụ ?status=DRAFT). Khóa rỗng hoặc thiếu thì bỏ, nghĩa là không lọc. */
export function initialFiltersFrom(
  params: { get(name: string): string | null },
  keys: readonly string[] = ['status'],
): FilterValues {
  const out: FilterValues = {};
  for (const key of keys) {
    const value = params.get(key)?.trim();
    if (value) out[key] = value;
  }
  return out;
}
