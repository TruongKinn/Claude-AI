import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  CommonApiClient,
  CommonApiEndpoint,
  CommonApiTable,
  CommonApiEndpointDef,
  CommonApiTestResult,
  CommonApiLog,
  CommonApiLogFilter,
  CommonApiSummary,
  CreatedCommonApiClient,
} from './common-api.logic';
import { COMMON_API_BASE } from './common-api.logic';

/** Cổng dữ liệu của màn hình API common. */
export interface CommonApiAdminApi {
  clients(): Observable<CommonApiClient[]>;
  createClient(code: string, name: string): Observable<CreatedCommonApiClient>;
  rotateKey(clientId: string): Observable<CreatedCommonApiClient>;
  setClientEnabled(clientId: string, enabled: boolean): Observable<CommonApiClient>;
  clientKey(clientId: string): Observable<{ key: string | null }>;
  endpointAccessKey(code: string): Observable<{ accessKey: string | null }>;
  rotateAccessKey(code: string): Observable<{ accessKey: string }>;
  endpoints(): Observable<CommonApiEndpoint[]>;
  updateEndpoint(code: string, patch: { enabled?: boolean; rateLimitPerMinute?: number }): Observable<CommonApiEndpoint>;
  schema(): Observable<CommonApiTable[]>;
  createEndpoint(def: CommonApiEndpointDef): Observable<CommonApiEndpoint>;
  saveEndpoint(def: CommonApiEndpointDef): Observable<CommonApiEndpoint>;
  deleteEndpoint(code: string): Observable<{ deleted: number }>;
  testEndpoint(req: {
    sqlData: string;
    sqlCount: string;
    params: Record<string, string>;
    decryptColumns: readonly string[];
  }): Observable<CommonApiTestResult>;
  logs(filter: CommonApiLogFilter): Observable<CommonApiLog[]>;
  summary(): Observable<CommonApiSummary[]>;
  purgeLogs(apiCode: string): Observable<{ deleted: number }>;
}

export const COMMON_API_ADMIN_API = new InjectionToken<CommonApiAdminApi>('COMMON_API_ADMIN_API');

/** Gọi qua gateway tới platform-service. Mọi endpoint yêu cầu user:manage. */
@Injectable()
export class HttpCommonApiAdminApi implements CommonApiAdminApi {
  private readonly http = inject(HttpClient);

  clients(): Observable<CommonApiClient[]> {
    return this.http.get<CommonApiClient[]>(`${COMMON_API_BASE}/clients`);
  }

  createClient(code: string, name: string): Observable<CreatedCommonApiClient> {
    return this.http.post<CreatedCommonApiClient>(`${COMMON_API_BASE}/clients`, { code, name });
  }

  rotateKey(clientId: string): Observable<CreatedCommonApiClient> {
    return this.http.post<CreatedCommonApiClient>(`${COMMON_API_BASE}/clients/${clientId}/rotate-key`, null);
  }

  setClientEnabled(clientId: string, enabled: boolean): Observable<CommonApiClient> {
    return this.http.patch<CommonApiClient>(`${COMMON_API_BASE}/clients/${clientId}`, { enabled });
  }

  clientKey(clientId: string): Observable<{ key: string | null }> {
    return this.http.get<{ key: string | null }>(`${COMMON_API_BASE}/clients/${clientId}/key`);
  }

  endpointAccessKey(code: string): Observable<{ accessKey: string | null }> {
    return this.http.get<{ accessKey: string | null }>(`${COMMON_API_BASE}/endpoints/${code}/access-key`);
  }

  rotateAccessKey(code: string): Observable<{ accessKey: string }> {
    return this.http.post<{ accessKey: string }>(`${COMMON_API_BASE}/endpoints/${code}/access-key`, null);
  }

  endpoints(): Observable<CommonApiEndpoint[]> {
    return this.http.get<CommonApiEndpoint[]>(`${COMMON_API_BASE}/endpoints`);
  }

  updateEndpoint(
    code: string,
    patch: { enabled?: boolean; rateLimitPerMinute?: number },
  ): Observable<CommonApiEndpoint> {
    return this.http.patch<CommonApiEndpoint>(`${COMMON_API_BASE}/endpoints/${code}`, patch);
  }

  schema(): Observable<CommonApiTable[]> {
    return this.http.get<CommonApiTable[]>(`${COMMON_API_BASE}/schema`);
  }

  createEndpoint(def: CommonApiEndpointDef): Observable<CommonApiEndpoint> {
    return this.http.post<CommonApiEndpoint>(`${COMMON_API_BASE}/endpoints`, def);
  }

  saveEndpoint(def: CommonApiEndpointDef): Observable<CommonApiEndpoint> {
    return this.http.put<CommonApiEndpoint>(`${COMMON_API_BASE}/endpoints/${def.code}`, def);
  }

  deleteEndpoint(code: string): Observable<{ deleted: number }> {
    return this.http.delete<{ deleted: number }>(`${COMMON_API_BASE}/endpoints/${code}`);
  }

  testEndpoint(req: {
    sqlData: string;
    sqlCount: string;
    params: Record<string, string>;
    decryptColumns: readonly string[];
  }): Observable<CommonApiTestResult> {
    return this.http.post<CommonApiTestResult>(`${COMMON_API_BASE}/endpoints/test`, { ...req, page: 0, size: 10 });
  }

  logs(filter: CommonApiLogFilter): Observable<CommonApiLog[]> {
    let params = new HttpParams();
    if (filter.apiCode) params = params.set('apiCode', filter.apiCode);
    if (filter.clientCode) params = params.set('clientCode', filter.clientCode);
    if (filter.outcome) params = params.set('outcome', filter.outcome);
    if (filter.limit) params = params.set('limit', String(filter.limit));
    return this.http.get<CommonApiLog[]>(`${COMMON_API_BASE}/logs`, { params });
  }

  summary(): Observable<CommonApiSummary[]> {
    return this.http.get<CommonApiSummary[]>(`${COMMON_API_BASE}/logs/summary`);
  }

  purgeLogs(apiCode: string): Observable<{ deleted: number }> {
    return this.http.delete<{ deleted: number }>(`${COMMON_API_BASE}/logs`, {
      params: new HttpParams().set('apiCode', apiCode),
    });
  }
}
