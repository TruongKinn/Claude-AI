import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { AuthService } from './auth.service';

/** Chỉ gắn token cho lời gọi tới API nội bộ (/api/<service>/v1/...). */
export const API_PATH_PREFIX = '/api/';

/**
 * Gắn Authorization: Bearer cho lời gọi API. Nhận 401 thì xóa phiên cục bộ.
 * Backend vẫn kiểm tra token và quyền ở mọi endpoint.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_PATH_PREFIX) && !req.url.includes(API_PATH_PREFIX)) {
    return next(req);
  }
  const auth = inject(AuthService);
  return from(auth.getAccessToken()).pipe(
    switchMap((token) =>
      next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req),
    ),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        auth.expireSession();
      }
      return throwError(() => err);
    }),
  );
};
