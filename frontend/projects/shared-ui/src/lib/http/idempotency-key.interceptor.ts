import { HttpInterceptorFn } from '@angular/common/http';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

/**
 * Gắn Idempotency-Key (UUID) cho mọi POST gửi tới API nếu bên gọi chưa truyền khóa.
 * Đặt trước lớp thử lại để các lần thử lại dùng cùng khóa (contracts/api-conventions.md, mục 5).
 * Muốn giữ khóa qua nhiều lần người dùng bấm lại, bên gọi tự truyền header.
 */
export const idempotencyKeyInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'POST' || req.headers.has(IDEMPOTENCY_KEY_HEADER) || !req.url.includes('/api/')) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { [IDEMPOTENCY_KEY_HEADER]: crypto.randomUUID() } }));
};
