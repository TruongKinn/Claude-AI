import type { StatusCount } from './dashboard-charts.logic';

/** Một đoạn của biểu đồ vòng: tỉ lệ và vị trí (phần trăm vòng tròn) để ghép conic-gradient. */
export interface DonutSegment {
  key: string;
  label: string;
  count: number;
  /** Tỉ lệ làm tròn một chữ số, dùng cho thanh tiến độ bên dưới. */
  percent: number;
  start: number;
  end: number;
  color: string;
}

/**
 * Chia vòng tròn theo số lượng từng trạng thái. Bỏ các trạng thái bằng 0; tổng bằng 0 thì không có đoạn nào.
 * Đoạn đi theo đúng thứ tự đầu vào, tổng vòng luôn đủ 100%.
 */
export function donutSegments<S extends string>(
  items: readonly StatusCount<S>[],
  labelOf: (s: S) => string,
  colorOf: (s: S) => string,
): DonutSegment[] {
  const total = items.reduce((sum, i) => sum + i.count, 0);
  if (total <= 0) return [];
  let cursor = 0;
  return items
    .filter((i) => i.count > 0)
    .map((i) => {
      const share = i.count / total;
      const seg: DonutSegment = {
        key: i.status,
        label: labelOf(i.status),
        count: i.count,
        percent: Math.round(share * 1000) / 10,
        start: cursor,
        end: cursor + share * 100,
        color: colorOf(i.status),
      };
      cursor = seg.end;
      return seg;
    });
}

/** Chuỗi conic-gradient từ các đoạn; vòng rỗng hiện bằng màu nền track. */
export function donutGradient(segments: readonly DonutSegment[], trackColor: string): string {
  if (segments.length === 0) return `conic-gradient(${trackColor} 0% 100%)`;
  const stops = segments.map((s) => `${s.color} ${s.start.toFixed(2)}% ${s.end.toFixed(2)}%`);
  const last = segments[segments.length - 1].end;
  if (last < 100) stops.push(`${trackColor} ${last.toFixed(2)}% 100%`);
  return `conic-gradient(${stops.join(', ')})`;
}
