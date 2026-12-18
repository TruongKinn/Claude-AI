import { describe, expect, it } from 'vitest';
import { NavItem, filterNavItems, isWithinRoute } from './app-shell.component';

describe('filterNavItems', () => {
  const items: NavItem[] = [
    { label: 'Tổng quan', route: '/' },
    { label: 'Công nợ', route: '/cong-no', permissions: ['finance:read'] },
    {
      label: 'Hải Phòng',
      route: '/chi-nhanh/hp',
      children: [
        { label: 'Lô hàng', route: '/chi-nhanh/hp/lo-hang' },
        { label: 'Công nợ', route: '/chi-nhanh/hp/cong-no', permissions: ['finance:read'] },
      ],
    },
  ];

  it('bỏ mục và mục con không đủ quyền', () => {
    const result = filterNavItems(items, () => false);
    expect(result.map((i) => i.label)).toEqual(['Tổng quan', 'Hải Phòng']);
    expect(result[1].children?.map((i) => i.label)).toEqual(['Lô hàng']);
  });

  it('giữ nguyên khi đủ quyền', () => {
    const result = filterNavItems(items, () => true);
    expect(result).toHaveLength(3);
    expect(result[2].children).toHaveLength(2);
  });
});

describe('isWithinRoute', () => {
  it('khớp theo đoạn đường dẫn', () => {
    expect(isWithinRoute('/chi-nhanh/hp/lo-hang', '/chi-nhanh/hp')).toBe(true);
    expect(isWithinRoute('/chi-nhanh/hp', '/chi-nhanh/hp')).toBe(true);
    expect(isWithinRoute('/chi-nhanh/hpx', '/chi-nhanh/hp')).toBe(false);
  });

  it('bỏ query và fragment', () => {
    expect(isWithinRoute('/chi-nhanh/hp?tab=1#a', '/chi-nhanh/hp')).toBe(true);
  });

  it('route gốc chỉ khớp trang gốc', () => {
    expect(isWithinRoute('/', '/')).toBe(true);
    expect(isWithinRoute('/chung-tu', '/')).toBe(false);
  });
});
