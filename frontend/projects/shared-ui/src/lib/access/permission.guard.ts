import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, UrlTree } from '@angular/router';
import { AccessContextStore } from './access-context.store';

export const FORBIDDEN_PATH = '/forbidden';

export interface PermissionRouteData {
  /** Danh sách permission, ví dụ ['order:read']. */
  permissions: string[];
  /** 'all' (mặc định): cần đủ mọi quyền; 'any': chỉ cần một quyền. */
  match?: 'all' | 'any';
}

/**
 * Chặn route theo permission khai báo trong route.data. Thiếu quyền thì chuyển tới FORBIDDEN_PATH.
 * Chỉ là lớp trải nghiệm; backend trả 403 khi gọi API không đủ quyền.
 */
export const permissionGuard: CanActivateFn = async (route: ActivatedRouteSnapshot): Promise<boolean | UrlTree> => {
  const store = inject(AccessContextStore);
  const router = inject(Router);
  const data = route.data as Partial<PermissionRouteData>;
  const required = data.permissions ?? [];

  if (store.status() !== 'ready') {
    await store.load();
  }
  const allowed = data.match === 'any' ? store.hasAnyPermission(required) : store.hasAllPermissions(required);
  return allowed ? true : router.createUrlTree([FORBIDDEN_PATH]);
};
