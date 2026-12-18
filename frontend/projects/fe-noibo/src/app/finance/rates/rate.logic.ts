import type { ExchangeRateItem } from '../finance.models';

/** Số ngày được phép chậm so với hôm nay trước khi cảnh báo tỷ giá quá hạn cập nhật (FR-020). */
export const RATE_STALE_AFTER_DAYS = 1;

/** Số ngày từ a đến b (YYYY-MM-DD). Âm nếu b trước a. */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

/**
 * Tỷ giá mang sang (is_carried_over): nguồn lỗi nên giá của ngày này là giá của ngày trước.
 * Dùng để hiện cảnh báo; backend quyết định giá trị thật.
 */
export function isCarryOverRate(rate: Pick<ExchangeRateItem, 'isCarriedOver'> | null | undefined): boolean {
  return rate?.isCarriedOver === true;
}

/** Tỷ giá mới nhất đã quá hạn cập nhật so với hôm nay. Không có tỷ giá nào thì coi là quá hạn. */
export function isRateStale(latestRateDate: string | null, today: string, maxDays = RATE_STALE_AFTER_DAYS): boolean {
  if (latestRateDate === null) {
    return true;
  }
  return daysBetween(latestRateDate, today) > maxDays;
}

/** Tệp nhập tỷ giá phải là CSV và không rỗng. Giới hạn 5 MB là phạm vi UI, backend kiểm tra lại. */
export const MAX_RATE_CSV_BYTES = 5 * 1024 * 1024;

export function checkRateCsvFile(file: { name: string; size: number }): 'EMPTY' | 'TOO_LARGE' | 'NOT_CSV' | null {
  if (file.size <= 0) {
    return 'EMPTY';
  }
  if (file.size > MAX_RATE_CSV_BYTES) {
    return 'TOO_LARGE';
  }
  return file.name.toLowerCase().endsWith('.csv') ? null : 'NOT_CSV';
}
