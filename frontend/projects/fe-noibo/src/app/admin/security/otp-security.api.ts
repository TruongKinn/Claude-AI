import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import type { OtpSecurityStatus } from './otp-security.logic';

/** Cổng dữ liệu của công tắc OTP. Chỉ quản trị viên (user:manage) gọi được; backend trả 403 cho người khác. */
export interface OtpSecurityApi {
  get(): Observable<OtpSecurityStatus>;
  set(enabled: boolean): Observable<OtpSecurityStatus>;
}

export const OTP_SECURITY_API = new InjectionToken<OtpSecurityApi>('OTP_SECURITY_API');

const OTP_PATH = '/api/master/v1/security/otp';

/** Gọi master-service qua gateway. Hợp đồng nằm trong master-service.yaml (tag security). */
@Injectable()
export class HttpOtpSecurityApi implements OtpSecurityApi {
  private readonly http = inject(HttpClient);

  get(): Observable<OtpSecurityStatus> {
    return this.http.get<OtpSecurityStatus>(OTP_PATH);
  }

  set(enabled: boolean): Observable<OtpSecurityStatus> {
    return this.http.put<OtpSecurityStatus>(OTP_PATH, { enabled });
  }
}

/** Lấy thông điệp lỗi từ RFC 9457 (detail) nếu có, không thì dùng thông điệp chung. */
export function otpErrorDetail(err: unknown): string | null {
  const e = err as { error?: { detail?: unknown }; detail?: unknown } | null;
  const detail = e?.error?.detail ?? e?.detail;
  return typeof detail === 'string' && detail.trim() !== '' ? detail.trim() : null;
}
