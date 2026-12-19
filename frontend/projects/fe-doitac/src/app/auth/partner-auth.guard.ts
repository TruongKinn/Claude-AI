import { DOCUMENT, inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { AccessContextStore, AuthService } from 'shared-ui';
import { isPartnerUser } from '../access/partner-access';
import { isLocalDevHost } from './partner-auth.config';

export const PARTNER_FORBIDDEN_PATH = '/forbidden';
export const PARTNER_LOCAL_NOTICE_PATH = '/local-notice';

/**
 * Cổng đối tác: chưa đăng nhập thì chuyển sang Keycloak (realm xnk-partner) và quay lại đúng đường dẫn.
 * Đã đăng nhập nhưng tài khoản không phải đối tác (realm INTERNAL, hoặc thiếu partnerId) thì chuyển tới /forbidden.
 * Chỉ là lớp trải nghiệm; backend vẫn kiểm tra realm, quyền và phạm vi ở mọi API.
 */
export const partnerAuthGuard: CanActivateFn = async (
  _route,
  state,
): Promise<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const access = inject(AccessContextStore);
  const router = inject(Router);
  const doc = inject(DOCUMENT);

  if (!auth.isAuthenticated()) {
    if (isLocalDevHost(doc.location.hostname)) {
      // Trên localhost, Keycloak chỉ chấp nhận doitac.localhost: hiện nhắc thay vì chuyển hướng ngay.
      return router.createUrlTree([PARTNER_LOCAL_NOTICE_PATH], {
        queryParams: { returnTo: state.url },
      });
    }
    await auth.login(state.url);
    return false;
  }
  if (access.status() !== 'ready') {
    await access.load();
  }
  return isPartnerUser(access.user()) ? true : router.createUrlTree([PARTNER_FORBIDDEN_PATH]);
};
