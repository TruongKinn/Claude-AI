/** Logic thuần của màn hình job định kỳ (không phụ thuộc Angular): nhãn, trạng thái, đường dẫn, lịch và bộ lọc. */

export type JobRunStatus = 'RUNNING' | 'SUCCESS' | 'FAILED' | 'SKIPPED';
export type JobTrigger = 'SCHEDULED' | 'MANUAL';
export type StatusTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

/** Một lần chạy trong lịch sử (JobRunView của xnk-common). */
export interface JobRun {
  id: string;
  jobName: string;
  trigger: JobTrigger;
  status: JobRunStatus;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  processed: number | null;
  failed: number | null;
  errorMessage: string | null;
  triggeredBy: string | null;
}

/** Một job trong danh sách và tóm tắt (JobSummary của xnk-common). */
export interface JobSummary {
  name: string;
  displayName: string;
  service: string;
  cron: string;
  timeZone: string;
  enabled: boolean;
  defaultCron: string;
  manualRunnable: boolean;
  running: boolean;
  lastRun: JobRun | null;
  consecutiveFailures: number;
  failureAlert: boolean;
  nextRunAt: string | null;
}

/** Lịch hiện hành của job (JobScheduleView). */
export interface JobSchedule {
  name: string;
  cron: string;
  timeZone: string;
  enabled: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
  defaultCron: string;
  defaultTimeZone: string;
  nextRunAt: string | null;
}

/** Nội dung PUT .../jobs/{name}/schedule. */
export interface JobScheduleUpdate {
  cron: string;
  timeZone: string;
  enabled: boolean;
  reason: string | null;
}

/** Một lần đổi lịch (JobScheduleChange). */
export interface JobScheduleChange {
  id: string;
  jobName: string;
  oldCron: string | null;
  newCron: string;
  oldTimeZone: string | null;
  newTimeZone: string;
  oldEnabled: boolean | null;
  newEnabled: boolean;
  changedBy: string | null;
  changedAt: string;
  reason: string | null;
}

/** Kết quả gộp danh sách; unavailableServices là các service không trả lời được. */
export interface JobListResult {
  jobs: JobSummary[];
  unavailableServices: string[];
}

export interface JobRunPage {
  items: JobRun[];
  page: number;
  size: number;
  totalItems: number;
}

export interface JobScheduleChangePage {
  items: JobScheduleChange[];
  page: number;
  size: number;
  totalItems: number;
}

/** Bộ lọc lịch sử chạy. Ngày theo yyyy-mm-dd (giờ địa phương); null nghĩa là không lọc. */
export interface RunFilter {
  status: JobRunStatus | null;
  fromDate: string | null;
  toDate: string | null;
}

export const JOB_HISTORY_PAGE_SIZE = 10;
export const EMPTY_RUN_FILTER: RunFilter = { status: null, fromDate: null, toDate: null };
export const RUN_STATUSES: readonly JobRunStatus[] = ['SUCCESS', 'FAILED', 'SKIPPED', 'RUNNING'];

/** Mẫu cron hay dùng. Cron có 6 trường: giây phút giờ ngày tháng thứ. */
export const CRON_EXAMPLES: readonly { expression: string; label: string }[] = [
  { expression: '0 0 9 * * *', label: 'Hằng ngày lúc 09:00' },
  { expression: '0 30 2 * * *', label: 'Hằng ngày lúc 02:30' },
  { expression: '0 0 */2 * * *', label: 'Mỗi 2 giờ (đúng giờ)' },
  { expression: '0 0 8 * * MON-FRI', label: 'Thứ 2 đến thứ 6 lúc 08:00' },
  { expression: '0 0 1 1 * *', label: 'Ngày 1 hằng tháng lúc 01:00' },
  { expression: '*/5 * * * * *', label: 'Mỗi 5 giây (chu kỳ tối thiểu)' },
];

/** Múi giờ thường dùng; múi giờ hiện hành của job luôn được thêm vào danh sách nếu thiếu. */
export const TIME_ZONE_OPTIONS: readonly string[] = [
  'Asia/Ho_Chi_Minh',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'UTC',
];

/** Đường dẫn API của từng service sở hữu job. Thêm service mới thì thêm vào đây. */
const SERVICE_JOBS_PATH: Readonly<Record<string, string>> = {
  'finance-service': '/api/finance/v1/jobs',
  'logistics-service': '/api/logistics/v1/jobs',
  'trade-service': '/api/trade/v1/jobs',
};

/** Các service có job, theo thứ tự hiển thị. */
export const JOB_SERVICES: readonly string[] = Object.keys(SERVICE_JOBS_PATH);

export function jobsBasePath(service: string): string | null {
  return SERVICE_JOBS_PATH[service] ?? null;
}

export function serviceLabel(service: string): string {
  switch (service) {
    case 'finance-service':
      return 'Tài chính';
    case 'logistics-service':
      return 'Logistics';
    case 'trade-service':
      return 'Hợp đồng và đơn hàng';
    default:
      return service;
  }
}

export function runStatusLabel(status: JobRunStatus | null): string {
  switch (status) {
    case 'RUNNING':
      return 'Đang chạy';
    case 'SUCCESS':
      return 'Thành công';
    case 'FAILED':
      return 'Có lỗi';
    case 'SKIPPED':
      return 'Bỏ qua';
    default:
      return 'Chưa chạy';
  }
}

export function runStatusTone(status: JobRunStatus | null): StatusTone {
  switch (status) {
    case 'RUNNING':
      return 'pending';
    case 'SUCCESS':
      return 'approved';
    case 'FAILED':
      return 'rejected';
    default:
      return 'cancelled';
  }
}

export function triggerLabel(trigger: JobTrigger): string {
  return trigger === 'MANUAL' ? 'Thủ công' : 'Theo lịch';
}

/** Số bản ghi: null nghĩa là job không báo số liệu, hiển thị "—". */
export function formatCount(value: number | null): string {
  return value === null || value === undefined ? '—' : String(value);
}

/** Nút "Chạy ngay" chỉ bật khi job cho phép, không đang chạy, và người dùng có user:manage. */
export function canRunNow(job: JobSummary, canManage: boolean): boolean {
  return canManage && job.manualRunnable && !job.running;
}

export function pageCount(totalItems: number, size: number): number {
  return Math.max(1, Math.ceil(totalItems / Math.max(1, size)));
}

export function hasPrevious(page: number): boolean {
  return page > 0;
}

export function hasNext(page: number, totalItems: number, size: number): boolean {
  return page + 1 < pageCount(totalItems, size);
}

/** Gộp danh sách từ nhiều service, sắp theo service rồi theo tên để thứ tự hiển thị ổn định. */
export function mergeJobLists(lists: readonly JobSummary[][]): JobSummary[] {
  return lists
    .flat()
    .slice()
    .sort((a, b) => a.service.localeCompare(b.service) || a.name.localeCompare(b.name));
}

/** Cắt thông báo lỗi dài để hiển thị trong ô bảng; đầy đủ nội dung nằm trong thuộc tính title. */
export function shortError(message: string | null, max = 80): string {
  if (!message) {
    return '—';
  }
  return message.length > max ? `${message.slice(0, max - 1)}…` : message;
}

/**
 * Kiểm tra nhanh biểu thức cron trên giao diện: đúng 6 trường, không rỗng. Máy chủ mới là nơi kiểm tra đầy đủ
 * (cú pháp, múi giờ, chu kỳ tối thiểu). Trả về thông báo tiếng Việt, hoặc null nếu đúng hình thức.
 */
export function cronDraftError(cron: string): string | null {
  const trimmed = cron.trim();
  if (!trimmed) {
    return 'Nhập biểu thức cron.';
  }
  const fieldCount = trimmed.split(/\s+/).length;
  if (fieldCount !== 6) {
    return `Cần đúng 6 trường (giây phút giờ ngày tháng thứ), hiện có ${fieldCount}.`;
  }
  return null;
}

/** Múi giờ để chọn: danh sách thường dùng, cộng múi giờ hiện hành của job nếu chưa có. */
export function timeZoneChoices(current: string | null): string[] {
  const list = [...TIME_ZONE_OPTIONS];
  if (current && !list.includes(current)) {
    list.unshift(current);
  }
  return list;
}

/** Đầu ngày địa phương (bao gồm) của một ngày yyyy-mm-dd, dạng ISO-8601 UTC. */
export function startOfDayIso(date: string | null): string | undefined {
  if (!date) {
    return undefined;
  }
  return new Date(`${date}T00:00:00`).toISOString();
}

/** Đầu ngày kế tiếp (loại trừ) của một ngày yyyy-mm-dd, để ngày "đến" được bao gồm trọn vẹn. */
export function endExclusiveIso(date: string | null): string | undefined {
  if (!date) {
    return undefined;
  }
  const next = new Date(`${date}T00:00:00`);
  next.setDate(next.getDate() + 1);
  return next.toISOString();
}

/** Tham số truy vấn cho GET .../runs. Bỏ qua bộ lọc rỗng. */
export function runQueryParams(filter: RunFilter): Record<string, string> {
  const params: Record<string, string> = {};
  if (filter.status) {
    params['status'] = filter.status;
  }
  const from = startOfDayIso(filter.fromDate);
  if (from) {
    params['from'] = from;
  }
  const to = endExclusiveIso(filter.toDate);
  if (to) {
    params['to'] = to;
  }
  return params;
}

/** Từ ngày lớn hơn đến ngày: trả về thông báo lỗi, không thì null. */
export function runFilterError(filter: RunFilter): string | null {
  if (filter.fromDate && filter.toDate && filter.fromDate > filter.toDate) {
    return 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.';
  }
  return null;
}

/** Thời lượng: "—" khi chưa có, dưới 1 giây hiện mili-giây, còn lại hiện giây. */
export function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined) {
    return '—';
  }
  if (ms < 1000) {
    return `${ms} ms`;
  }
  return `${(ms / 1000).toFixed(1)} s`;
}

/** Nhãn bật/tắt lịch. */
export function enabledLabel(enabled: boolean): string {
  return enabled ? 'Bật' : 'Tắt';
}

/** Nhãn lịch: cron kèm múi giờ, ví dụ "0 0 9 * * * (Asia/Ho_Chi_Minh)". */
export function scheduleText(cron: string, timeZone: string): string {
  return `${cron} (${timeZone})`;
}
