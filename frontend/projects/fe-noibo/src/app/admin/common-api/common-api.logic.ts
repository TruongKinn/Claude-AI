/** Logic thuần của màn hình API common (không phụ thuộc Angular). */

export const COMMON_API_BASE = '/api/platform/v1/admin/common-api';

const CLIENT_CODE_PATTERN = /^[a-z0-9][a-z0-9-]{2,63}$/;

export interface CommonApiClient {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly createdAt: string;
  readonly rotatedAt: string;
}

export interface CreatedCommonApiClient {
  readonly client: CommonApiClient;
  /** Khóa đầy đủ, chỉ có trong phản hồi tạo hoặc xoay khóa. */
  readonly apiKey: string;
}

export interface CommonApiEndpoint {
  readonly code: string;
  readonly method: string;
  readonly path: string;
  readonly description: string | null;
  readonly enabled: boolean;
  readonly rateLimitPerMinute: number;
  readonly updatedAt: string;
}

export interface CommonApiLog {
  readonly id: number;
  readonly occurredAt: string;
  readonly apiCode: string | null;
  readonly clientCode: string | null;
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly outcome: string;
  readonly durationMs: number;
  readonly remoteIp: string | null;
}

export interface CommonApiSummary {
  readonly apiCode: string;
  readonly total: number;
  readonly failed: number;
  readonly lastCalledAt: string | null;
}

export interface CommonApiLogFilter {
  readonly apiCode?: string;
  readonly clientCode?: string;
  readonly outcome?: string;
  readonly limit?: number;
}

export const OUTCOME_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: 'Tất cả kết quả' },
  { value: 'OK', label: 'Thành công' },
  { value: 'ERROR', label: 'Lỗi xử lý' },
  { value: 'AUTH_FAILED', label: 'Sai hoặc thiếu khóa' },
  { value: 'CLIENT_DISABLED', label: 'Client đã tắt' },
  { value: 'API_DISABLED', label: 'API đã tắt' },
  { value: 'RATE_LIMITED', label: 'Vượt giới hạn' },
  { value: 'NOT_FOUND', label: 'Không tồn tại' },
];

export function isValidClientCode(code: string): boolean {
  return CLIENT_CODE_PATTERN.test(code.trim());
}

export function isValidRateLimit(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 10000;
}

export function outcomeLabel(outcome: string): string {
  return OUTCOME_OPTIONS.find((o) => o.value === outcome)?.label ?? outcome;
}

/** Màu trạng thái: xanh khi thành công, vàng khi bị giới hạn, đỏ khi bị từ chối hoặc lỗi. */
export function outcomeTone(outcome: string): 'ok' | 'warn' | 'error' {
  if (outcome === 'OK') return 'ok';
  if (outcome === 'RATE_LIMITED') return 'warn';
  return 'error';
}

/** Nội dung xác nhận xóa nhật ký: luôn xóa theo đúng một API. */
export function purgeConfirmText(apiCode: string): { title: string; content: string } {
  return {
    title: `Xóa nhật ký của API "${apiCode}"?`,
    content: 'Chỉ xóa nhật ký của API này. Thao tác không hoàn tác được. Nhật ký của các API khác không bị ảnh hưởng.',
  };
}

export function rotateConfirmText(clientCode: string): { title: string; content: string } {
  return {
    title: `Xoay khóa của "${clientCode}"?`,
    content: 'Khóa cũ sẽ không còn dùng được ngay. Đối tác phải cập nhật khóa mới trước khi gọi tiếp.',
  };
}

/** Lấy chi tiết lỗi từ phản hồi problem+json; trả về null nếu không có. */
export function commonApiErrorDetail(err: unknown): string | null {
  const e = err as { error?: { detail?: unknown }; detail?: unknown } | null;
  const detail = e?.error?.detail ?? e?.detail;
  return typeof detail === 'string' && detail.trim() !== '' ? detail.trim() : null;
}

/** Chuỗi hiển thị cho một lần gọi: "GET /api/common/v1/ping". */
export function callLabel(log: Pick<CommonApiLog, 'method' | 'path'>): string {
  return `${log.method} ${log.path}`;
}
