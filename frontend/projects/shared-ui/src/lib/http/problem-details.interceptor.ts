import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiProblemError, ProblemDetails } from './problem-details';

import { xnkT } from '../i18n/xnk-i18n';
function isProblemBody(body: unknown): body is ProblemDetails {
  return typeof body === 'object' && body !== null && ('code' in body || 'status' in body || 'title' in body);
}

/**
 * Đổi lỗi HTTP có thân problem+json thành ApiProblemError. Lỗi mạng thành NETWORK_ERROR.
 * Đặt ngoài cùng chuỗi interceptor để lớp thử lại vẫn thấy HttpErrorResponse gốc (429).
 */
export const problemDetailsInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse)) {
        return throwError(() => err);
      }
      if (err.status === 0) {
        return throwError(
          () => new ApiProblemError({ code: 'NETWORK_ERROR', title: xnkT('Không kết nối được máy chủ') }, 0),
        );
      }
      if (isProblemBody(err.error)) {
        const problem = { ...err.error, code: err.error.code ?? `HTTP_${err.status}` };
        return throwError(() => new ApiProblemError(problem, err.status));
      }
      return throwError(() => err);
    }),
  );
