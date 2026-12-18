import { describe, expect, it } from 'vitest';
import { resolveMasterDataSource } from './provide-master-data';

function docWithMeta(content: string | null): Document {
  return {
    querySelector: (selector: string) =>
      selector === 'meta[name="xnk-data-source"]' && content !== null ? { getAttribute: () => content } : null,
  } as unknown as Document;
}

describe('resolveMasterDataSource', () => {
  it('uses the real API unless the fixture mode is requested explicitly', () => {
    expect(resolveMasterDataSource(docWithMeta('api'))).toBe('api');
    expect(resolveMasterDataSource(docWithMeta(null))).toBe('api');
    expect(resolveMasterDataSource(docWithMeta('anything else'))).toBe('api');
  });

  it('switches to fixtures only on an exact match', () => {
    expect(resolveMasterDataSource(docWithMeta('fixture'))).toBe('fixture');
  });
});
