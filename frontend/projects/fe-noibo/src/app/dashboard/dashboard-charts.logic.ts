import { xnkT } from 'shared-ui';
import type { JobSummary } from '../admin/jobs/jobs.logic';
import type { DocumentStatus, ShipmentStatus } from '../logistics/logistics.models';
import { documentStatusLabel, documentStatusTone, shipmentStatusLabel, shipmentStatusTone } from '../logistics/logistics-labels';
import type { ContractStatus, OrderStatus } from '../trade/models';
import { contractStatusLabel, contractStatusTone, formatMoney, orderStatusLabel, orderStatusTone } from '../trade/trade-labels';

/** Logic thuần của các biểu đồ bảng điều khiển: widget theo vai trò, thanh biểu đồ, nhóm công nợ, sức khỏe job. */

export type ChartTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

/** Đích khi bấm một cột: màn hình danh sách đã lọc (query là bộ lọc phẳng của danh sách). */
export interface ChartLink {
  route: string;
  query: Record<string, string>;
}

export interface ChartBar {
  key: string;
  label: string;
  value: number;
  /** Số hiển thị cạnh cột (đã định dạng). */
  valueText: string;
  /** Độ dài cột theo phần trăm của giá trị lớn nhất cùng nhóm; cột có giá trị luôn thấy được. */
  percent: number;
  tone: ChartTone;
  link: ChartLink | null;
  /** Nhãn đọc cho trình đọc màn hình, gồm tên, số liệu và đơn vị. */
  aria: string;
}

// ---- Widget biểu đồ theo vai trò ----

export type ChartWidgetKey =
  | 'orders-by-status'
  | 'contracts-by-status'
  | 'documents-by-status'
  | 'shipments-in-flight'
  | 'receivables-due'
  | 'jobs-health';

export interface ChartWidgetDef {
  key: ChartWidgetKey;
  title: string;
  /** Quyền tối thiểu để thấy widget (lớp giao diện; backend vẫn kiểm tra và thu hẹp theo phạm vi). */
  permission: string;
  /** Màn hình mở bằng liên kết "Xem tất cả". */
  route: string;
}

export const CHART_WIDGETS: readonly ChartWidgetDef[] = [
  { key: 'orders-by-status', title: 'Đơn hàng theo trạng thái', permission: 'order:read', route: '/don-hang' },
  { key: 'contracts-by-status', title: 'Hợp đồng theo trạng thái', permission: 'contract:read', route: '/hop-dong' },
  { key: 'documents-by-status', title: 'Chứng từ theo trạng thái', permission: 'document:read', route: '/chung-tu' },
  { key: 'shipments-in-flight', title: 'Lô hàng đang đi', permission: 'shipment:read', route: '/lo-hang' },
  { key: 'receivables-due', title: 'Công nợ đến hạn', permission: 'finance:view', route: '/cong-no' },
  { key: 'jobs-health', title: 'Tình trạng job định kỳ', permission: 'user:manage', route: '/job-dinh-ky' },
];

/** Widget biểu đồ theo vai trò nội bộ (contracts/permissions.md); thứ tự là thứ tự hiển thị. */
export const ROLE_CHART_WIDGETS: Readonly<Record<string, readonly ChartWidgetKey[]>> = {
  GIAM_DOC_XNK: ['orders-by-status', 'receivables-due', 'shipments-in-flight', 'contracts-by-status', 'documents-by-status'],
  NV_KINH_DOANH: ['orders-by-status', 'contracts-by-status'],
  NV_CHUNG_TU: ['documents-by-status'],
  LOGISTICS: ['shipments-in-flight'],
  THU_KHO: ['shipments-in-flight'],
  KE_TOAN: ['receivables-due'],
  HAI_QUAN_XEM: ['shipments-in-flight', 'documents-by-status'],
  QUAN_TRI: ['jobs-health'],
};

/** Hợp widget của mọi vai trò được gán (giữ thứ tự, không trùng), rồi lọc theo quyền. */
export function chartWidgetsFor(roles: readonly string[], permissions: readonly string[]): ChartWidgetDef[] {
  const granted = new Set(permissions);
  const keys = new Set<ChartWidgetKey>();
  for (const role of roles) {
    for (const key of ROLE_CHART_WIDGETS[role] ?? []) keys.add(key);
  }
  return [...keys]
    .map((key) => CHART_WIDGETS.find((w) => w.key === key))
    .filter((w): w is ChartWidgetDef => !!w && granted.has(w.permission));
}

// ---- Thanh biểu đồ ----

const MIN_VISIBLE_PERCENT = 2;

export function barPercent(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(100, Math.max(MIN_VISIBLE_PERCENT, Math.round((value / max) * 100)));
}

export interface StatusCount<S extends string> {
  status: S;
  count: number;
}

function statusBars<S extends string>(
  items: readonly StatusCount<S>[],
  route: string,
  labelOf: (s: S) => string,
  toneOf: (s: S) => ChartTone,
  unit: string,
): ChartBar[] {
  const max = Math.max(0, ...items.map((i) => i.count));
  return items.map((i) => {
    const label = labelOf(i.status);
    return {
      key: i.status,
      label,
      value: i.count,
      valueText: String(i.count),
      percent: barPercent(i.count, max),
      tone: toneOf(i.status),
      link: { route, query: { status: i.status } },
      aria: `${label}: ${i.count} ${unit}`,
    };
  });
}

export function orderBars(items: readonly StatusCount<OrderStatus>[]): ChartBar[] {
  return statusBars(items, '/don-hang', orderStatusLabel, orderStatusTone, xnkT('đơn hàng'));
}

export function contractBars(items: readonly StatusCount<ContractStatus>[]): ChartBar[] {
  return statusBars(items, '/hop-dong', contractStatusLabel, contractStatusTone, xnkT('hợp đồng'));
}

export function shipmentBars(items: readonly StatusCount<ShipmentStatus>[]): ChartBar[] {
  return statusBars(items, '/lo-hang', shipmentStatusLabel, shipmentStatusTone, xnkT('lô hàng'));
}

export function documentBars(items: readonly StatusCount<DocumentStatus>[]): ChartBar[] {
  return statusBars(items, '/chung-tu', documentStatusLabel, documentStatusTone, xnkT('chứng từ'));
}

export function sumOf(items: readonly { count: number }[]): number {
  return items.reduce((sum, i) => sum + i.count, 0);
}

// ---- Công nợ đến hạn ----

export type DueKind = 'AR' | 'AP';
export type DueBucketKey = 'OVERDUE' | 'DUE_7D' | 'DUE_30D';

export interface DueItem {
  kind: DueKind;
  bucket: DueBucketKey;
  currency: string;
  count: number;
  outstandingAmount: string;
}

export interface DebtGroup {
  currency: string;
  /** Tổng ba nhóm, đã định dạng. */
  totalText: string;
  bars: ChartBar[];
}

export const DUE_BUCKETS: readonly DueBucketKey[] = ['OVERDUE', 'DUE_7D', 'DUE_30D'];

export function dueBucketLabel(bucket: DueBucketKey): string {
  switch (bucket) {
    case 'OVERDUE':
      return xnkT('Quá hạn');
    case 'DUE_7D':
      return xnkT('Đến hạn trong 7 ngày');
    case 'DUE_30D':
      return xnkT('Đến hạn trong 30 ngày');
  }
}

function dueBucketTone(bucket: DueBucketKey): ChartTone {
  return bucket === 'OVERDUE' ? 'rejected' : bucket === 'DUE_7D' ? 'pending' : 'approved';
}

export function dueKindLabel(kind: DueKind): string {
  return kind === 'AR' ? xnkT('Phải thu') : xnkT('Phải trả');
}

/** Thứ tự đồng tiền: VND trước, còn lại theo bảng chữ cái. */
export function compareCurrency(a: string, b: string): number {
  if (a === b) return 0;
  if (a === 'VND') return -1;
  if (b === 'VND') return 1;
  return a < b ? -1 : 1;
}

/**
 * Nhóm công nợ theo đồng tiền cho một loại (phải thu hoặc phải trả). Mỗi đồng tiền có thang riêng vì không thể so
 * sánh số tiền khác đồng tiền; luôn đủ ba nhóm hạn để trục ổn định. Cột dẫn tới danh sách công nợ cùng loại.
 */
export function debtGroups(items: readonly DueItem[], kind: DueKind): DebtGroup[] {
  const mine = items.filter((i) => i.kind === kind);
  const currencies = [...new Set(mine.map((i) => i.currency))].sort(compareCurrency);
  return currencies.map((currency) => {
    const amounts = DUE_BUCKETS.map((bucket) => {
      const rows = mine.filter((i) => i.currency === currency && i.bucket === bucket);
      return {
        bucket,
        count: rows.reduce((s, r) => s + r.count, 0),
        amount: rows.reduce((s, r) => s + Number(r.outstandingAmount), 0),
      };
    });
    const max = Math.max(0, ...amounts.map((a) => a.amount));
    const total = amounts.reduce((s, a) => s + a.amount, 0);
    const bars = amounts.map<ChartBar>((a) => {
      const label = dueBucketLabel(a.bucket);
      const valueText = `${formatMoney(String(a.amount))} ${currency}`;
      return {
        key: a.bucket,
        label,
        value: a.amount,
        valueText,
        percent: barPercent(a.amount, max),
        tone: dueBucketTone(a.bucket),
        link: { route: '/cong-no', query: { kind } },
        aria: `${label}: ${valueText}, ${a.count} ${xnkT('khoản')}`,
      };
    });
    return { currency, totalText: `${formatMoney(String(total))} ${currency}`, bars };
  });
}

/** Có số liệu để vẽ không (tránh biểu đồ toàn 0 trông như lỗi). */
export function hasDebt(items: readonly DueItem[], kind: DueKind): boolean {
  return items.some((i) => i.kind === kind && Number(i.outstandingAmount) > 0);
}

// ---- Sức khỏe job (QUAN_TRI) ----

export type JobHealth = 'ok' | 'running' | 'failing' | 'disabled';

export function jobHealthOf(job: JobSummary): JobHealth {
  if (!job.enabled) return 'disabled';
  if (job.running) return 'running';
  if (job.failureAlert || job.lastRun?.status === 'FAILED') return 'failing';
  return 'ok';
}

const JOB_HEALTH_ORDER: readonly JobHealth[] = ['failing', 'running', 'ok', 'disabled'];

function jobHealthLabel(health: JobHealth): string {
  switch (health) {
    case 'ok':
      return xnkT('Ổn định');
    case 'running':
      return xnkT('Đang chạy');
    case 'failing':
      return xnkT('Có lỗi');
    case 'disabled':
      return xnkT('Đã tắt');
  }
}

function jobHealthTone(health: JobHealth): ChartTone {
  switch (health) {
    case 'ok':
      return 'approved';
    case 'running':
      return 'pending';
    case 'failing':
      return 'rejected';
    case 'disabled':
      return 'cancelled';
  }
}

export function jobHealthBars(jobs: readonly JobSummary[]): ChartBar[] {
  const counts = new Map<JobHealth, number>();
  for (const job of jobs) counts.set(jobHealthOf(job), (counts.get(jobHealthOf(job)) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  return JOB_HEALTH_ORDER.map((health) => {
    const value = counts.get(health) ?? 0;
    const label = jobHealthLabel(health);
    return {
      key: health,
      label,
      value,
      valueText: String(value),
      percent: barPercent(value, max),
      tone: jobHealthTone(health),
      link: { route: '/job-dinh-ky', query: {} },
      aria: `${label}: ${value} ${xnkT('job')}`,
    };
  });
}
