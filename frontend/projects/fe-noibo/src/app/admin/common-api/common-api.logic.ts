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
  /** Đã có khóa mã hóa để xem hay chưa (client cũ chưa có thì xoay khóa để tạo). */
  readonly hasKey: boolean;
}

/** Client là khóa mã hóa phản hồi (base64, 32 byte). */
export interface CreatedCommonApiClient {
  readonly client: CommonApiClient;
  readonly key: string;
}

export interface CommonApiEndpoint {
  /** UUID của cấu hình: khóa để gọi API động (POST /api/common/v1/{id}). */
  readonly id: string;
  readonly code: string;
  /** Cột kết quả được giải mã (enc:v1:...) trước khi trả JSON. */
  readonly decryptColumns: readonly string[];
  /** API đã được cấp khóa truy cập riêng chưa (xem khóa bằng màn quản trị). */
  readonly hasAccessKey: boolean;
  /** Client (khóa mã hóa) dùng để mã hóa phản hồi; null nếu trả bản rõ. */
  readonly encryptionClientId: string | null;
  readonly encryptionClientCode: string | null;
  readonly method: string;
  readonly path: string;
  readonly description: string | null;
  readonly enabled: boolean;
  readonly rateLimitPerMinute: number;
  readonly updatedAt: string;
  /** API động: có câu SQL do quản trị cấu hình. */
  readonly custom: boolean;
  readonly sqlData: string | null;
  readonly sqlCount: string | null;
  /** Tên tham số truy vấn người gọi phải truyền (các :ten trong SQL). */
  readonly params: readonly string[];
}

export interface CommonApiColumn {
  readonly name: string;
  readonly type: string;
}

export interface CommonApiTable {
  readonly schema: string;
  readonly table: string;
  readonly columns: readonly CommonApiColumn[];
}

/** Câu SELECT mẫu cho một bảng: liệt kê cột, có sẵn ORDER BY cột đầu tiên. */
export function selectTemplate(t: CommonApiTable): string {
  const cols = t.columns.map((c) => c.name).join(', ');
  return `SELECT ${cols} FROM ${t.schema}.${t.table}`;
}

export interface CommonApiEndpointDef {
  readonly code: string;
  readonly description: string;
  readonly sqlData: string;
  readonly sqlCount: string;
  readonly rateLimitPerMinute: number;
  readonly decryptColumns: readonly string[];
  readonly encryptionClientId: string | null;
}

export interface CommonApiTestResult {
  readonly data: ReadonlyArray<Record<string, unknown>>;
  readonly page: number;
  readonly size: number;
  readonly total: number;
  /** Cột còn giá trị mã hóa vì chưa cấu hình giải mã. */
  readonly stillEncrypted?: readonly string[];
}

const SQL_PARAM = /(?<!:):([a-zA-Z_][a-zA-Z0-9_]*)/g;
const RESERVED_PARAMS = new Set(['page', 'size', 'limit', 'offset']);

/** Tên tham số trong SQL (:ten), không tính page/size do hệ thống cấp. */
export function sqlParamNames(...sqls: ReadonlyArray<string | null | undefined>): string[] {
  const names = new Set<string>();
  for (const sql of sqls) {
    for (const m of (sql ?? '').matchAll(SQL_PARAM)) {
      if (!RESERVED_PARAMS.has(m[1])) names.add(m[1]);
    }
  }
  return [...names];
}

export const API_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{2,63}$/;

export function isValidApiCode(code: string): boolean {
  return API_CODE_PATTERN.test(code.trim());
}

export function isSelectSql(sql: string): boolean {
  const body = sql.trim().replace(/;+\s*$/, '');
  return /^(select|with)\b/i.test(body) && !body.includes(';');
}

export interface PostmanGuide {
  readonly url: string;
  /** Body JSON của yêu cầu: phân trang và điều kiện tìm kiếm. */
  readonly body: string;
  readonly curl: string;
  readonly sampleBody: string;
  /** Mẫu giải mã phản hồi (chỉ khi API bật mã hóa). */
  readonly decryptNode: string | null;
  readonly decryptPython: string | null;
}

const DECRYPT_NODE = `const crypto = require('crypto');
function decrypt(payloadB64, keyB64) {
  const buf = Buffer.from(payloadB64, 'base64');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(buf.length - 16);
  const data = buf.subarray(12, buf.length - 16);
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(keyB64, 'base64'), iv);
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString('utf8'));
}`;

const DECRYPT_PYTHON = `import base64, json
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

def decrypt(payload_b64, key_b64):
    raw = base64.b64decode(payload_b64)
    plain = AESGCM(base64.b64decode(key_b64)).decrypt(raw[:12], raw[12:], None)
    return json.loads(plain)`;

/**
 * Hướng dẫn gọi API từ Postman: API động chỉ có một kiểu gọi, POST với body JSON, khóa là UUID cấu hình.
 * `accessKey` là khóa truy cập riêng của API (nếu đã xem); `encrypted` bật mẫu giải mã phản hồi.
 */
export function postmanGuide(
  origin: string,
  id: string,
  params: readonly string[],
  sample: Record<string, string>,
  accessKey: string | null = null,
  encrypted = false,
): PostmanGuide {
  const url = `${origin}/api/common/v1/${id}`;
  const body = JSON.stringify({ page: 0, size: 50, params: Object.fromEntries(params.map((p) => [p, sample[p] ?? ''])) }, null, 2);
  const key = accessKey ?? '<KHÓA_API>';
  const curl = `curl -X POST "${url}" -H "x-api-key: ${key}" -H "Content-Type: application/json" -d '${body.replace(/\s*\n\s*/g, ' ')}'`;
  const sampleBody = encrypted
    ? JSON.stringify({ encrypted: true, algorithm: 'AES-256-GCM', keyCode: '<mã client>', payload: '<base64 iv|ciphertext|tag>' }, null, 2)
    : JSON.stringify({ data: [{ '...': '...' }], page: 0, size: 50, total: 0 }, null, 2);
  return { url, body, curl, sampleBody, decryptNode: encrypted ? DECRYPT_NODE : null, decryptPython: encrypted ? DECRYPT_PYTHON : null };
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
    title: `Xoay khóa mã hóa của "${clientCode}"?`,
    content: 'Khóa cũ không còn giải mã được phản hồi mới. Đối tác phải dùng khóa mới để giải mã.',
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
