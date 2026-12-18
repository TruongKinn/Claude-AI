import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiProblemError } from './problem-details';
import { problemDetailsInterceptor } from './problem-details.interceptor';

describe('problemDetailsInterceptor', () => {
  let http: HttpClient;
  let mock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([problemDetailsInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    mock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => mock.verify());

  it('đổi application/problem+json thành ApiProblemError giữ nguyên code và errors', async () => {
    const problem = {
      type: 'https://xnk.example/problems/validation-error',
      title: 'Dữ liệu không hợp lệ',
      status: 422,
      detail: 'Đồng tiền JPY không nằm trong phạm vi',
      code: 'SCOPE_CURRENCY_DENIED',
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      errors: [{ field: 'currency', message: 'Không được phép', code: 'SCOPE_CURRENCY_DENIED' }],
    };
    const p = new Promise((resolve) => http.post('/api/trade/v1/orders', {}).subscribe({ error: resolve }));
    mock.expectOne('/api/trade/v1/orders').flush(problem, {
      status: 422,
      statusText: 'Unprocessable Content',
      headers: { 'Content-Type': 'application/problem+json' },
    });
    const err = (await p) as ApiProblemError;
    expect(err).toBeInstanceOf(ApiProblemError);
    expect(err.httpStatus).toBe(422);
    expect(err.code).toBe('SCOPE_CURRENCY_DENIED');
    expect(err.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
    expect(err.fieldErrors).toEqual([{ field: 'currency', message: 'Không được phép', code: 'SCOPE_CURRENCY_DENIED' }]);
  });

  it('lỗi mạng (status 0) thành mã NETWORK_ERROR', async () => {
    const p = new Promise((resolve) => http.get('/api/trade/v1/orders').subscribe({ error: resolve }));
    mock.expectOne('/api/trade/v1/orders').error(new ProgressEvent('error'), { status: 0, statusText: '' });
    const err = (await p) as ApiProblemError;
    expect(err.code).toBe('NETWORK_ERROR');
    expect(err.httpStatus).toBe(0);
  });

  it('lỗi không phải problem thì giữ nguyên HttpErrorResponse', async () => {
    const p = new Promise((resolve) => http.get('/api/trade/v1/orders').subscribe({ error: resolve }));
    mock.expectOne('/api/trade/v1/orders').flush('<html>502</html>', { status: 502, statusText: 'Bad Gateway' });
    const err = (await p) as { status: number; name: string };
    expect(err.name).toBe('HttpErrorResponse');
    expect(err.status).toBe(502);
  });
});
