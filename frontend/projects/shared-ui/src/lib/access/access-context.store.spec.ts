import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AccessContextStore, CURRENT_USER_URL } from './access-context.store';

const user = {
  id: '7f2c0c1e-1111-4a2b-9c3d-000000000001',
  realm: 'INTERNAL',
  roles: ['SALES'],
  permissions: ['order:read', 'order:create'],
  scopes: { branchIds: [], partnerIds: [], currencies: [] },
};

describe('AccessContextStore', () => {
  let store: AccessContextStore;
  let mock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(AccessContextStore);
    mock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => mock.verify());

  it('chưa tải thì không có quyền nào', () => {
    expect(store.status()).toBe('idle');
    expect(store.hasPermission('order:read')).toBe(false);
  });

  it('gọi GET /me và nạp quyền', async () => {
    const p = store.load();
    const req = mock.expectOne(CURRENT_USER_URL);
    expect(req.request.method).toBe('GET');
    req.flush(user);
    await p;
    expect(store.status()).toBe('ready');
    expect(store.hasPermission('order:read')).toBe(true);
    expect(store.hasPermission('order:approve')).toBe(false);
    expect(store.hasAllPermissions(['order:read', 'order:create'])).toBe(true);
    expect(store.hasAllPermissions(['order:read', 'order:approve'])).toBe(false);
    expect(store.hasAnyPermission(['order:approve', 'order:create'])).toBe(true);
  });

  it('gộp các lần gọi load đồng thời thành một request', async () => {
    const a = store.load();
    const b = store.load();
    mock.expectOne(CURRENT_USER_URL).flush(user);
    await Promise.all([a, b]);
  });

  it('lỗi tải đưa trạng thái về error và không cấp quyền', async () => {
    const p = store.load();
    mock.expectOne(CURRENT_USER_URL).flush(null, { status: 401, statusText: 'Unauthorized' });
    await p;
    expect(store.status()).toBe('error');
    expect(store.hasPermission('order:read')).toBe(false);
  });

  it('clear xóa quyền đã nạp', async () => {
    const p = store.load();
    mock.expectOne(CURRENT_USER_URL).flush(user);
    await p;
    store.clear();
    expect(store.status()).toBe('idle');
    expect(store.hasPermission('order:read')).toBe(false);
  });
});
