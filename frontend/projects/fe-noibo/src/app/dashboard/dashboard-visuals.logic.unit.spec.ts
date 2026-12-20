import { describe, expect, it } from 'vitest';
import type { ChartBar, ChartWidgetKey } from './dashboard-charts.logic';
import { CHART_VISUAL, gaugeOf, gaugeTone, stackSegments } from './dashboard-visuals.logic';

const bar = (key: string, value: number, tone: ChartBar['tone'] = 'pending'): ChartBar => ({
  key,
  label: key,
  value,
  valueText: String(value),
  percent: 0,
  tone,
  link: null,
  aria: key,
});

describe('CHART_VISUAL (mỗi widget một dạng biểu đồ)', () => {
  it('mỗi widget có đúng một dạng và các dạng không trùng nhau ở widget trạng thái', () => {
    const keys: ChartWidgetKey[] = [
      'orders-by-status',
      'contracts-by-status',
      'documents-by-status',
      'shipments-in-flight',
      'receivables-due',
      'jobs-health',
    ];
    const visuals = keys.map((k) => CHART_VISUAL[k]);
    expect(new Set(visuals).size).toBe(keys.length);
  });
});

describe('stackSegments (thanh xếp chồng 100%)', () => {
  it('các đoạn nối tiếp nhau và cộng lại đúng 100%', () => {
    const segs = stackSegments([bar('a', 1), bar('b', 2), bar('c', 1)]);
    expect(segs.map((s) => s.width)).toEqual([25, 50, 25]);
    expect(segs.map((s) => s.left)).toEqual([0, 25, 75]);
    const total = segs.reduce((sum, s) => sum + s.width, 0);
    expect(total).toBeCloseTo(100, 6);
  });

  it('tổng bằng 0 thì không có đoạn nào rộng', () => {
    expect(stackSegments([bar('a', 0), bar('b', 0)]).every((s) => s.width === 0)).toBe(true);
  });
});

describe('gaugeOf (đồng hồ ổn định)', () => {
  it('tính tỷ lệ trên các job không bị tắt', () => {
    const g = gaugeOf([bar('failing', 1), bar('running', 1), bar('ok', 6), bar('disabled', 2)]);
    expect(g).toEqual({ healthy: 6, counted: 8, percent: 75 });
  });

  it('không có job nào được tính thì tỷ lệ bằng 0', () => {
    expect(gaugeOf([bar('disabled', 3)]).percent).toBe(0);
  });
});

describe('gaugeTone (màu đồng hồ theo mức ổn định)', () => {
  it('xanh từ 80%, hổ phách từ 50%, đỏ dưới 50%', () => {
    expect(gaugeTone(80)).toBe('approved');
    expect(gaugeTone(50)).toBe('pending');
    expect(gaugeTone(49)).toBe('rejected');
  });
});
