import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  CryptoFieldStatus,
  CryptoKeyMeta,
  DecryptResponse,
  EncryptResponse,
  RotateResponse,
} from './crypto.logic';

/** Cổng dữ liệu của màn hình mã hóa. Mỗi lời gọi nhận gốc đường dẫn của một service. */
export interface CryptoAdminApi {
  keys(base: string): Observable<CryptoKeyMeta[]>;
  fields(base: string): Observable<CryptoFieldStatus[]>;
  rotate(base: string): Observable<RotateResponse>;
  encrypt(base: string, plain: string): Observable<EncryptResponse>;
  decrypt(base: string, cipher: string): Observable<DecryptResponse>;
}

export const CRYPTO_ADMIN_API = new InjectionToken<CryptoAdminApi>('CRYPTO_ADMIN_API');

/** Gọi các service qua gateway. Chỉ quản trị viên (user:manage) gọi được; backend trả 403 cho người khác. */
@Injectable()
export class HttpCryptoAdminApi implements CryptoAdminApi {
  private readonly http = inject(HttpClient);

  keys(base: string): Observable<CryptoKeyMeta[]> {
    return this.http.get<CryptoKeyMeta[]>(`${base}/keys`);
  }

  fields(base: string): Observable<CryptoFieldStatus[]> {
    return this.http.get<CryptoFieldStatus[]>(`${base}/fields`);
  }

  rotate(base: string): Observable<RotateResponse> {
    return this.http.post<RotateResponse>(`${base}/keys/rotate`, null);
  }

  encrypt(base: string, plain: string): Observable<EncryptResponse> {
    return this.http.post<EncryptResponse>(`${base}/test/encrypt`, { plain });
  }

  decrypt(base: string, cipher: string): Observable<DecryptResponse> {
    return this.http.post<DecryptResponse>(`${base}/test/decrypt`, { cipher });
  }
}
