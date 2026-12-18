import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { AccessContextStore, AuthService } from 'shared-ui';
import { isPartnerUser } from '../access/partner-access';

export const PARTNER_FORBIDDEN_PATH = '/forbidden';

/**
 * Cổng đối tác: chưa đăng nhập thì chuyển sang Keycloak (realm xnk-partner) và quay lại đúng đường dẫn.
 * Đã đăng nhập nhưng tài khoản không phải đối tác (realm INTERNAL, hoặc thiếu partnerId) thì chuyển tới /forbidden.
 * Chỉ là lớp trải nghiệm; backend vẫn kiểm tra realm, quyền và phạm vi ở mọi API.
 */
export const partnerAuthGuard: CanActivateFn = async (_route, state): Promise<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const access = inject(AccessContextStore);
  const router = inject(Router);

  if (!auth.isAuthenticated()) {
    await auth.login(state.url);
    return false;
  }
  if (access.status() !== 'ready') {
    await access.load();
  }
  return isPartnerUser(access.user()) ? true : router.createUrlTree([PARTNER_FORBIDDEN_PATH]);
};
