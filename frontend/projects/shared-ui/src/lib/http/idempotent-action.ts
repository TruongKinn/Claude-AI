/**
 * Chưa có câu trả lời dứt khoát: server có thể đã, hoặc sẽ, xử lý yêu cầu (mất mạng, 408, 429, 5xx, đang xử lý).
 * Lần thử lại phải dùng cùng Idempotency-Key. Ngược lại, lỗi 4xx đã được backend lưu theo khóa và sẽ phát lại
 * nguyên lỗi đó, nên lần thử sau cần khóa mới. Đọc được cả ApiProblemError lẫn HttpErrorResponse.
 */
export function isUncertain(err: unknown): boolean {
  const e = (typeof err === 'object' && err !== null ? err : {}) as {
    httpStatus?: number;
    status?: number;
    code?: string;
  };
  const status = e.httpStatus ?? e.status;
  return (
    status === undefined ||
    status === 0 ||
    status === 408 ||
    status === 429 ||
    status >= 500 ||
    e.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS'
  );
}

/**
 * Giữ Idempotency-Key cho một thao tác ghi (contracts/api-conventions.md, mục 5).
 * - Cùng nội dung, chưa rõ kết quả: trả lại cùng khóa, nên bấm lại không tạo bản ghi thứ hai.
 * - Nội dung khác, hoặc lần trước đã có kết quả dứt khoát: khóa mới.
 */
export class IdempotentAction {
  private current: { content: string; key: string } | null = null;

  constructor(private readonly newKey: () => string = () => crypto.randomUUID()) {}

  keyFor(content: string): string {
    if (this.current?.content !== content) {
      this.current = { content, key: this.newKey() };
    }
    return this.current.key;
  }

  /** Gọi khi thao tác thành công. */
  succeeded(): void {
    this.current = null;
  }

  /** Gọi khi thao tác lỗi: chỉ giữ khóa nếu chưa rõ server đã xử lý hay chưa. */
  failed(err: unknown): void {
    if (!isUncertain(err)) {
      this.current = null;
    }
  }
}
