const DAY_MS = 86_400_000;

/** Nhóm số ngày chờ duyệt. `max` là cận trên (gồm), nhóm cuối không giới hạn. */
export const AGING_BUCKETS = [
  { key: '0–7', max: 7 },
  { key: '8–14', max: 14 },
  { key: '15–30', max: 30 },
  { key: '31+', max: Number.POSITIVE_INFINITY },
] as const;

export interface AgingBucket {
  key: (typeof AGING_BUCKETS)[number]['key'];
  count: number;
}

/**
 * Số ngày lịch từ `isoDate` (yyyy-mm-dd) đến `today`. Trả về null nếu thiếu hoặc sai định dạng.
 * Ngày trong tương lai coi như 0.
 */
export function ageInDays(isoDate: string | null | undefined, today: Date): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate ?? '');
  if (!match) {
    return null;
  }
  const start = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(0, Math.round((todayUtc - start) / DAY_MS));
}

/** Đếm số mục rơi vào từng nhóm tuổi. Mục không có tuổi (null) bị bỏ qua. */
export function agingBuckets(ages: readonly (number | null)[]): AgingBucket[] {
  const buckets: AgingBucket[] = AGING_BUCKETS.map((b) => ({ key: b.key, count: 0 }));
  for (const age of ages) {
    if (age === null) {
      continue;
    }
    const index = AGING_BUCKETS.findIndex((b) => age <= b.max);
    buckets[index].count += 1;
  }
  return buckets;
}

/** Chiều cao cột theo phần trăm, so với cột cao nhất. Cột 0 thì 0. */
export function barPercent(count: number, counts: readonly number[]): number {
  const max = Math.max(0, ...counts);
  return max === 0 ? 0 : Math.round((count / max) * 100);
}
