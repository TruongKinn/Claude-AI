import type { ChartBar, ChartTone, ChartWidgetKey } from './dashboard-charts.logic';

/**
 * Dạng biểu đồ của từng widget, chọn theo bản chất dữ liệu:
 * - columns: đơn hàng đi theo quy trình, so sánh số lượng giữa các giai đoạn.
 * - donut: hợp đồng, tỷ trọng từng trạng thái trên toàn bộ.
 * - stacked: chứng từ, một thanh 100% chia theo trạng thái.
 * - pipeline: lô hàng đang đi, chuỗi giai đoạn từ trái sang phải.
 * - gauge: job định kỳ, tỷ lệ ổn định.
 * - debt: công nợ, thanh ngang theo nhóm kỳ hạn cho từng đồng tiền.
 */
export type ChartVisual = 'columns' | 'donut' | 'stacked' | 'pipeline' | 'gauge' | 'debt';

export const CHART_VISUAL: Record<ChartWidgetKey, ChartVisual> = {
  'orders-by-status': 'columns',
  'contracts-by-status': 'donut',
  'documents-by-status': 'stacked',
  'shipments-in-flight': 'pipeline',
  'receivables-due': 'debt',
  'jobs-health': 'gauge',
};

// ---- Thanh xếp chồng 100% ----

export interface StackSegment extends ChartBar {
  /** Tỷ trọng thực (số thập phân) để vẽ chính xác. */
  share: number;
  /** Vị trí bắt đầu, theo phần trăm chiều rộng. */
  left: number;
  /** Độ rộng, theo phần trăm chiều rộng. */
  width: number;
}

/** Chia một thanh 100% theo giá trị các cột; tổng bằng 0 thì không có đoạn nào. */
export function stackSegments(bars: readonly ChartBar[]): StackSegment[] {
  const total = bars.reduce((sum, b) => sum + Math.max(0, b.value), 0);
  let cursor = 0;
  return bars.map((bar) => {
    const share = total > 0 ? (Math.max(0, bar.value) / total) * 100 : 0;
    const segment: StackSegment = { ...bar, share, left: cursor, width: share };
    cursor += share;
    return segment;
  });
}

// ---- Đồng hồ đo tỷ lệ ổn định ----

export interface GaugeView {
  /** Số job đang ổn định (tình trạng "ok"). */
  healthy: number;
  /** Số job được tính: tất cả trừ job đã tắt. */
  counted: number;
  /** Tỷ lệ ổn định, 0-100, làm tròn. */
  percent: number;
}

export function gaugeOf(bars: readonly ChartBar[]): GaugeView {
  const valueOf = (key: string): number => bars.find((b) => b.key === key)?.value ?? 0;
  const healthy = valueOf('ok');
  const counted = bars.reduce((sum, b) => sum + b.value, 0) - valueOf('disabled');
  const percent = counted > 0 ? Math.round((healthy / counted) * 100) : 0;
  return { healthy, counted, percent };
}

/** Màu đồng hồ theo mức ổn định: dùng bộ màu trạng thái có sẵn (xanh, hổ phách, đỏ). */
export function gaugeTone(percent: number): ChartTone {
  if (percent >= 80) return 'approved';
  if (percent >= 50) return 'pending';
  return 'rejected';
}
