import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { InjectionToken, inject } from '@angular/core';
import { throwError, timer } from 'rxjs';
import { retry } from 'rxjs/operators';

export interface RateLimitRetryOptions {
  /** Số lần thử lại tối đa sau 429. */
  maxRetries: number;
  /** Không chờ quá khoảng này; vượt thì trả lỗi 429 ngay. */
  maxDelayMs: number;
}

export const RATE_LIMIT_RETRY = new InjectionToken<RateLimitRetryOptions>('RATE_LIMIT_RETRY', {
  factory: () => ({ maxRetries: 3, maxDelayMs: 10_000 }),
});

const DEFAULT_DELAY_MS = 1000;

/**
 * Đổi Retry-After (giây) sang mili-giây. Trả null nếu vượt trần hoặc không hợp lệ.
 * Thiếu header thì dùng 1 giây.
 */
export function retryAfterDelayMs(value: string | null, maxDelayMs: number): number | null {
  if (value === null) {
    return DEFAULT_DELAY_MS;
  }
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0) {
    return null;
  }
  const ms = seconds * 1000;
  return ms > maxDelayMs ? null : ms;
}

/**
 * Thử lại khi API trả 429, chờ theo Retry-After. Lỗi khác 429 không thử lại.
 * Lỗi 429 không làm thay đổi trạng thái phía server nên thử lại POST là an toàn.
 */
export const rateLimitRetryInterceptor: HttpInterceptorFn = (req, next) => {
  const options = inject(RATE_LIMIT_RETRY);
  return next(req).pipe(
    retry({
      count: options.maxRetries,
      delay: (err: unknown) => {
        if (!(err instanceof HttpErrorResponse) || err.status !== 429) {
          return throwError(() => err);
        }
        const delay = retryAfterDelayMs(err.headers.get('Retry-After'), options.maxDelayMs);
        if (delay === null) {
          return throwError(() => err);
        }
        return timer(delay);
      },
    }),
  );
};
