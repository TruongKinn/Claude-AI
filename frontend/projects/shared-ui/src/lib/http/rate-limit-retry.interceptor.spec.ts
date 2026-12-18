import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RATE_LIMIT_RETRY, rateLimitRetryInterceptor, retryAfterDelayMs } from './rate-limit-retry.interceptor';

describe('rateLimitRetryInterceptor', () => {
  let http: HttpClient;
  let mock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([rateLimitRetryInterceptor])),
        provideHttpClientTesting(),
        { provide: RATE_LIMIT_RETRY, useValue: { maxRetries: 2, maxDelayMs: 10_000 } },
      ],
    });
    http = TestBed.inject(HttpClient);
    mock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => mock.verify());

  it('thử lại sau 429 và trả về thành công', async () => {
    const p = new Promise((resolve, reject) =>
      http.get<{ ok: boolean }>('/api/trade/v1/orders').subscribe({ next: resolve, error: reject }),
    );
    mock
      .expectOne('/api/trade/v1/orders')
      .flush(null, { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '0' } });
    await new Promise((r) => setTimeout(r, 20));
    mock.expectOne('/api/trade/v1/orders').flush({ ok: true });
    await expect(p).resolves.toEqual({ ok: true });
  });

  it('không thử lại khi Retry-After vượt maxDelayMs', async () => {
    const p = new Promise((resolve) =>
      http.get('/api/trade/v1/orders').subscribe({ error: (e) => resolve(e.status) }),
    );
    mock
      .expectOne('/api/trade/v1/orders')
      .flush(null, { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '3600' } });
    await expect(p).resolves.toBe(429);
    mock.expectNone('/api/trade/v1/orders');
  });

  it('không thử lại lỗi khác 429', async () => {
    const p = new Promise((resolve) =>
      http.get('/api/trade/v1/orders').subscribe({ error: (e) => resolve(e.status) }),
    );
    mock.expectOne('/api/trade/v1/orders').flush(null, { status: 500, statusText: 'Server Error' });
    await expect(p).resolves.toBe(500);
  });
});

describe('retryAfterDelayMs', () => {
  it('đổi giây sang mili-giây', () => {
    expect(retryAfterDelayMs('2', 10_000)).toBe(2000);
  });
  it('trả null khi vượt trần hoặc không hợp lệ', () => {
    expect(retryAfterDelayMs('3600', 10_000)).toBeNull();
    expect(retryAfterDelayMs('abc', 10_000)).toBeNull();
  });
  it('mặc định 1 giây khi thiếu header', () => {
    expect(retryAfterDelayMs(null, 10_000)).toBe(1000);
  });
});
