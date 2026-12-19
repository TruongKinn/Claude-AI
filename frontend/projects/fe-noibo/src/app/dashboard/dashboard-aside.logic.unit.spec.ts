import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { donutGradient, donutSegments } from './dashboard-aside.logic';

const label = (s: string) => `L-${s}`;
const color = (s: string) => `c-${s}`;

describe('donutSegments (biểu đồ vòng thống kê)', () => {
  it('chia vòng theo số lượng và bỏ trạng thái bằng 0', () => {
    const segs = donutSegments(
      [
        { status: 'A', count: 3 },
        { status: 'B', count: 0 },
        { status: 'C', count: 1 },
      ],
      label,
      color,
    );
    expect(segs.map((s) => s.key)).toEqual(['A', 'C']);
    expect(segs[0]).toMatchObject({ start: 0, end: 75, percent: 75, label: 'L-A', color: 'c-A' });
    expect(segs[1]).toMatchObject({ start: 75, end: 100, percent: 25 });
  });

  it('tổng bằng 0 thì không có đoạn nào', () => {
    expect(donutSegments([{ status: 'A', count: 0 }], label, color)).toEqual([]);
    expect(donutSegments([], label, color)).toEqual([]);
  });
});

describe('donutGradient', () => {
  it('vòng rỗng là một màu track', () => {
    expect(donutGradient([], '#222')).toBe('conic-gradient(#222 0% 100%)');
  });

  it('thêm đoạn track khi các đoạn chưa phủ kín 100%', () => {
    const segs = donutSegments([{ status: 'A', count: 1 }, { status: 'B', count: 1 }], label, color);
    const g = donutGradient(segs.slice(0, 1), '#222');
    expect(g).toBe('conic-gradient(c-A 0.00% 50.00%, #222 50.00% 100%)');
  });

  it('vòng đã phủ kín thì không thêm track', () => {
    const segs = donutSegments([{ status: 'A', count: 1 }], label, color);
    expect(donutGradient(segs, '#222')).toBe('conic-gradient(c-A 0.00% 100.00%)');
  });
});
