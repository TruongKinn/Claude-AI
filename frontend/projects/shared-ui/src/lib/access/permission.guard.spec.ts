import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AccessContextStore, CURRENT_USER_URL } from './access-context.store';
import { FORBIDDEN_PATH, permissionGuard } from './permission.guard';

const user = {
  id: '7f2c0c1e-1111-4a2b-9c3d-000000000001',
  realm: 'INTERNAL',
  roles: [],
  permissions: ['order:read'],
  scopes: { branchIds: [], partnerIds: [], currencies: [] },
};

function run(permissions: string[], match?: 'all' | 'any') {
  const route = { data: { permissions, match } } as unknown as ActivatedRouteSnapshot;
  const state = { url: '/x' } as RouterStateSnapshot;
  return TestBed.runInInjectionContext(() => permissionGuard(route, state));
}

describe('permissionGuard', () => {
  let mock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    mock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => mock.verify());

  it('cho qua khi có đủ quyền (nạp /me trước)', async () => {
    const p = run(['order:read']);
    mock.expectOne(CURRENT_USER_URL).flush(user);
    expect(await p).toBe(true);
  });

  it('chuyển đến trang không đủ quyền khi thiếu permission', async () => {
    const p = run(['order:approve']);
    mock.expectOne(CURRENT_USER_URL).flush(user);
    const result = await p;
    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe(FORBIDDEN_PATH);
  });

  it('match any: chỉ cần một quyền trong danh sách', async () => {
    const p = run(['order:approve', 'order:read'], 'any');
    mock.expectOne(CURRENT_USER_URL).flush(user);
    expect(await p).toBe(true);
  });

  it('không gọi /me lại khi đã nạp xong', async () => {
    const store = TestBed.inject(AccessContextStore);
    const load = store.load();
    mock.expectOne(CURRENT_USER_URL).flush(user);
    await load;
    expect(await run(['order:read'])).toBe(true);
    mock.expectNone(CURRENT_USER_URL);
  });
});
