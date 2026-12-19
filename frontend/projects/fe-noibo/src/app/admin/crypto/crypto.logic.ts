/** Hợp đồng màn hình mã hóa dữ liệu tiền. Khớp CryptoAdminController ở xnk-common (đường dẫn theo từng service). */

export interface CryptoService {
  readonly code: 'finance' | 'trade' | 'master';
  readonly label: string;
  readonly base: string;
}

/** Ba service có cột tiền được mã hóa. Logistics và platform không có cột tiền sau thay đổi này. */
export const CRYPTO_SERVICES: readonly CryptoService[] = [
  { code: 'finance', label: 'Tài chính', base: '/api/finance/v1/admin/crypto' },
  { code: 'trade', label: 'Hợp đồng và đơn hàng', base: '/api/trade/v1/admin/crypto' },
  { code: 'master', label: 'Danh mục và phân quyền', base: '/api/master/v1/admin/crypto' },
];

export interface CryptoKeyMeta {
  readonly version: number;
  readonly status: 'ACTIVE' | 'RETIRED';
  readonly algorithm: string;
  readonly storage: 'kek' | 'raw';
  readonly createdAt: string;
  readonly retiredAt: string | null;
}

export interface CryptoFieldStatus {
  readonly entity: string;
  readonly table: string;
  readonly column: string;
  readonly rows: number;
  readonly withValue: number;
  readonly encrypted: number;
  readonly plaintext: number;
}

export interface ReencryptResult {
  readonly table: string;
  readonly column: string;
  readonly converted: number;
}

export interface RotateResponse {
  readonly activeVersion: number;
  readonly reencrypted: readonly ReencryptResult[];
}

export interface EncryptResponse {
  readonly keyVersion: number;
  readonly cipher: string;
}

export interface DecryptResponse {
  readonly plain: string;
}

/** Tỷ lệ đã mã hóa của một cột (0..100). Cột chưa có giá trị nào coi là đã đủ. */
export function encryptedPercent(field: CryptoFieldStatus): number {
  if (field.withValue === 0) {
    return 100;
  }
  return Math.floor((field.encrypted * 100) / field.withValue);
}

/** Cột còn bản rõ cũ: cần backfill (tự chạy khi khởi động hoặc khi xoay khóa). */
export function hasPlaintext(field: CryptoFieldStatus): boolean {
  return field.plaintext > 0;
}

export function totalPlaintext(fields: readonly CryptoFieldStatus[]): number {
  return fields.reduce((sum, f) => sum + f.plaintext, 0);
}

/** Tổng số giá trị đã mã hóa / tổng số giá trị có dữ liệu của một service (cột không có dữ liệu không tính). */
export function fieldTotals(fields: readonly CryptoFieldStatus[]): { encrypted: number; withValue: number } {
  return fields.reduce(
    (sum, f) => ({ encrypted: sum.encrypted + f.encrypted, withValue: sum.withValue + f.withValue }),
    { encrypted: 0, withValue: 0 },
  );
}

export function keyStorageLabel(storage: CryptoKeyMeta['storage']): string {
  return storage === 'kek' ? 'Bọc bằng KEK (XNK_CRYPTO_KEK)' : 'Lưu thô trong DB (chưa có KEK)';
}

export function keyStatusLabel(status: CryptoKeyMeta['status']): string {
  return status === 'ACTIVE' ? 'Đang dùng' : 'Đã xoay vòng';
}

export function serviceLabelOf(code: string): string {
  return CRYPTO_SERVICES.find((s) => s.code === code)?.label ?? code;
}

export function rotateConfirmText(): { title: string; content: string } {
  return {
    title: 'Xoay khóa mã hóa?',
    content:
      'Hệ thống tạo khóa mới cho service này và mã hóa lại toàn bộ số tiền còn dùng khóa cũ. Khóa cũ vẫn được giữ để giải mã dữ liệu trước đó. Thao tác có thể mất vài phút với dữ liệu lớn.',
  };
}

/** Lấy thông điệp lỗi RFC 9457 (detail) nếu có, không thì dùng thông điệp chung. */
export function cryptoErrorDetail(err: unknown): string | null {
  const e = err as { error?: { detail?: unknown }; detail?: unknown } | null;
  const detail = e?.error?.detail ?? e?.detail;
  return typeof detail === 'string' && detail.trim() !== '' ? detail.trim() : null;
}
