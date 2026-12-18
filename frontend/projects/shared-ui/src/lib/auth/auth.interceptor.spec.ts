import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let mock: HttpTestingController;
  let auth: { getAccessToken: ReturnType<typeof vi.fn>; expireSession: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    auth = { getAccessToken: vi.fn().mockResolvedValue('token-123'), expireSession: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    mock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => mock.verify());

  it('gắn Bearer cho lời gọi API', async () => {
    const p = new Promise((resolve) => http.get('/api/master/v1/me').subscribe(resolve));
    const req = await waitFor(() => mock.match('/api/master/v1/me')[0]);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-123');
    req.flush({});
    await p;
  });

  it('không gắn token cho URL ngoài /api/ (ví dụ Keycloak)', async () => {
    const p = new Promise((resolve) => http.get('https://auth.localhost/realms/xnk-internal/x').subscribe(resolve));
    const req = await waitFor(() => mock.match('https://auth.localhost/realms/xnk-internal/x')[0]);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
    await p;
  });

  it('gọi expireSession khi API trả 401', async () => {
    const p = new Promise((resolve) => http.get('/api/master/v1/me').subscribe({ error: resolve }));
    const req = await waitFor(() => mock.match('/api/master/v1/me')[0]);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await p;
    expect(auth.expireSession).toHaveBeenCalledOnce();
  });
});

async function waitFor<T>(fn: () => T | undefined, tries = 50): Promise<T> {
  for (let i = 0; i < tries; i++) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 0));
  }
  throw new Error('không thấy request');
}
