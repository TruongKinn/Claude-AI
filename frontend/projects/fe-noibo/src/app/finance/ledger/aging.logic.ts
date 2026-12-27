import { parseDecimal, sumDecimal } from '../../trade/trade.logic';
import type { AccountKind, AgingRowItem } from '../finance.models';

/** Các nhóm tuổi nợ theo thứ tự cột. */
export const AGING_BUCKETS = ['notDue', 'days1To30', 'days31To60', 'days61To90', 'daysOver90', 'noDueDate', 'total'] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];

export interface AgingGroup {
  currency: string;
  rows: AgingRowItem[];
  /** Tổng từng cột của riêng đồng tiền này; null khi có số sai định dạng. */
  totals: Record<AgingBucket, string | null>;
}

/** Nhóm theo đồng tiền, không bao giờ cộng khác đồng tiền. Trong nhóm: tổng nợ lớn trước. */
export function agingGroups(rows: readonly AgingRowItem[], kind: AccountKind): AgingGroup[] {
  const byCurrency = new Map<string, AgingRowItem[]>();
  for (const row of rows) {
    if (row.kind === kind) {
      byCurrency.set(row.currency, [...(byCurrency.get(row.currency) ?? []), row]);
    }
  }
  return [...byCurrency.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, list]) => ({
      currency,
      rows: list.sort((a, b) => compareAmountDesc(a.total, b.total)),
      totals: Object.fromEntries(
        AGING_BUCKETS.map((bucket) => [bucket, sumDecimal(list.map((r) => r[bucket]))]),
      ) as Record<AgingBucket, string | null>,
    }));
}

function compareAmountDesc(a: string, b: string): number {
  const x = parseDecimal(a) ?? 0n;
  const y = parseDecimal(b) ?? 0n;
  return x === y ? 0 : x > y ? -1 : 1;
}

export function isPositiveAmount(value: string | null): boolean {
  const amount = parseDecimal(value);
  return amount !== null && amount > 0n;
}

/** Nhóm tuổi nợ của một khoản: mốc 1, 30, 31, 60, 61, 90 thuộc nhóm có số đó. Dùng cho dữ liệu mẫu. */
export function agingBucketOf(overdueDays: number | null): Exclude<AgingBucket, 'total'> {
  if (overdueDays === null) {
    return 'noDueDate';
  }
  if (overdueDays <= 0) {
    return 'notDue';
  }
  if (overdueDays <= 30) {
    return 'days1To30';
  }
  if (overdueDays <= 60) {
    return 'days31To60';
  }
  return overdueDays <= 90 ? 'days61To90' : 'daysOver90';
}
