/** Lỗi theo RFC 9457 của API (xem contracts/api-conventions.md, mục 3). */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  traceId?: string;
  errors?: FieldError[];
}

export interface FieldError {
  field: string;
  message: string;
  code?: string;
}

/** Lỗi nghiệp vụ hoặc kỹ thuật đã chuẩn hóa; giao diện đọc `code` để hiển thị. */
export class ApiProblemError extends Error {
  readonly httpStatus: number;
  readonly code: string;
  readonly traceId?: string;
  readonly fieldErrors: FieldError[];

  constructor(readonly problem: ProblemDetails & { code: string }, httpStatus: number) {
    super(problem.detail ?? problem.title ?? problem.code);
    this.name = 'ApiProblemError';
    this.httpStatus = httpStatus;
    this.code = problem.code;
    this.traceId = problem.traceId;
    this.fieldErrors = problem.errors ?? [];
  }
}

/**
 * Lý do cụ thể do server trả về cho lỗi dữ liệu (422), ví dụ "Mã HS không tồn tại".
 * Đọc được cả ApiProblemError lẫn HttpErrorResponse; trả về null nếu server không nêu lý do.
 */
export function serverValidationDetail(err: unknown): string | null {
  const e = err as {
    fieldErrors?: FieldError[];
    problem?: ProblemDetails;
    error?: ProblemDetails;
  } | null;
  const errors = e?.fieldErrors?.length ? e.fieldErrors : (e?.problem?.errors ?? e?.error?.errors ?? []);
  const message = errors.find((x) => typeof x?.message === 'string' && x.message.trim() !== '')?.message;
  return message ? message.trim() : null;
}
