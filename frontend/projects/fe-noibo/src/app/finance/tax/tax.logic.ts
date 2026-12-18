import { sumDecimal } from '../../trade/trade.logic';
import type { TaxCalculationItem, TaxRateItem, TaxStage, TaxType } from '../finance.models';

/**
 * Thuế ước tính và thuế chốt (FR-021). ESTIMATE tính khi duyệt đơn; FINAL chốt khi thông quan.
 * Với mỗi dòng và loại thuế, nếu đã có FINAL thì FINAL thay ESTIMATE; nếu không thì dùng ESTIMATE.
 */

/** Chọn bản ghi có hiệu lực cho từng (dòng hàng, loại thuế). */
export function effectiveTaxCalculations(calcs: readonly TaxCalculationItem[]): TaxCalculationItem[] {
  const chosen = new Map<string, TaxCalculationItem>();
  for (const c of calcs) {
    const key = `${c.orderLineId ?? ''}|${c.taxType}`;
    const prev = chosen.get(key);
    if (!prev || (c.stage === 'FINAL' && prev.stage !== 'FINAL')) {
      chosen.set(key, c);
    }
  }
  return [...chosen.values()];
}

/** Giai đoạn của cả đơn: FINAL nếu có bất kỳ dòng nào đã chốt, ESTIMATE nếu toàn bộ còn ước tính, null nếu chưa có. */
export function taxStageOfOrder(calcs: readonly TaxCalculationItem[]): TaxStage | null {
  if (calcs.length === 0) {
    return null;
  }
  return calcs.some((c) => c.stage === 'FINAL') ? 'FINAL' : 'ESTIMATE';
}

/** Tổng thuế theo loại, cộng bằng số nguyên (không qua số thực). Trả chuỗi 4 chữ số hoặc null nếu sai định dạng. */
export function taxTotal(calcs: readonly TaxCalculationItem[], taxType: TaxType): string | null {
  return sumDecimal(calcs.filter((c) => c.taxType === taxType).map((c) => c.taxAmount));
}

/** Chênh lệch thuế chốt so với ước tính, theo loại thuế (dương là tăng). Null nếu thiếu số liệu. */
export function estimateDelta(calcs: readonly TaxCalculationItem[], taxType: TaxType): string | null {
  const estimate = sumDecimal(calcs.filter((c) => c.taxType === taxType && c.stage === 'ESTIMATE').map((c) => c.taxAmount));
  const final = sumDecimal(calcs.filter((c) => c.taxType === taxType && c.stage === 'FINAL').map((c) => c.taxAmount));
  if (estimate === null || final === null) {
    return null;
  }
  return sumDecimal([final, `-${estimate}`]);
}

/** Hai khoảng ngày hiệu lực chồng nhau khi mỗi đầu mút không nằm sau đầu mút kia. Hết hạn (null) là mở (ràng buộc loại trừ, FR-021). */
export function taxRangesOverlap(
  a: Pick<TaxRateItem, 'effectiveFrom' | 'effectiveTo'>,
  b: Pick<TaxRateItem, 'effectiveFrom' | 'effectiveTo'>,
): boolean {
  const aEnd = a.effectiveTo ?? '9999-12-31';
  const bEnd = b.effectiveTo ?? '9999-12-31';
  return a.effectiveFrom <= bEnd && b.effectiveFrom <= aEnd;
}

/** Thuế suất dạng tỷ lệ (0.1) hiển thị theo phần trăm (10 %). */
export function formatRatePercent(rate: string): string {
  const n = Number(rate);
  if (!Number.isFinite(n)) {
    return rate;
  }
  const text = (n * 100).toFixed(4).replace(/\.?0+$/, '');
  return `${text} %`;
}

/** Thuế suất theo tỷ lệ: đúng định dạng của master-service (0 đến 1, tối đa 6 chữ số thập phân). */
export const TAX_RATE_PATTERN = /^(0|0\.\d{1,6}|1(\.0{1,6})?)$/;
