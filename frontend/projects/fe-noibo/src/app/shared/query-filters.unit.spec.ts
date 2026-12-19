import { describe, expect, it } from 'vitest';
import { initialFiltersFrom } from './query-filters';

const params = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });

describe('initialFiltersFrom', () => {
  it('đọc status từ đường dẫn, bỏ giá trị rỗng', () => {
    expect(initialFiltersFrom(params({ status: 'DRAFT' }))).toEqual({ status: 'DRAFT' });
    expect(initialFiltersFrom(params({ status: '  ' }))).toEqual({});
    expect(initialFiltersFrom(params({}))).toEqual({});
  });

  it('chỉ lấy các khóa được phép', () => {
    expect(initialFiltersFrom(params({ kind: 'AR', status: 'OPEN', evil: 'x' }), ['kind', 'status'])).toEqual({ kind: 'AR', status: 'OPEN' });
    expect(initialFiltersFrom(params({ kind: 'AR' }))).toEqual({});
  });
});
