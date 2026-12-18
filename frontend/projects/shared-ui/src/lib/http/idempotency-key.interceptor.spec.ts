import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { idempotencyKeyInterceptor } from './idempotency-key.interceptor';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('idempotencyKeyInterceptor', () => {
  let http: HttpClient;
  let mock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([idempotencyKeyInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    mock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => mock.verify());

  it('gắn Idempotency-Key UUID cho POST đến API', () => {
    http.post('/api/trade/v1/orders', {}).subscribe();
    const req = mock.expectOne('/api/trade/v1/orders');
    expect(req.request.headers.get('Idempotency-Key')).toMatch(UUID);
    req.flush({});
  });

  it('giữ nguyên khóa do bên gọi truyền vào', () => {
    http.post('/api/trade/v1/orders', {}, { headers: { 'Idempotency-Key': 'khoa-co-dinh' } }).subscribe();
    const req = mock.expectOne('/api/trade/v1/orders');
    expect(req.request.headers.get('Idempotency-Key')).toBe('khoa-co-dinh');
    req.flush({});
  });

  it('không gắn khóa cho GET', () => {
    http.get('/api/trade/v1/orders').subscribe();
    const req = mock.expectOne('/api/trade/v1/orders');
    expect(req.request.headers.has('Idempotency-Key')).toBe(false);
    req.flush([]);
  });
});
