import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { AuthService } from 'shared-ui';

/**
 * Chưa đăng nhập thì chuyển sang Keycloak và quay lại đúng đường dẫn sau callback.
 * Đây chỉ là lớp trải nghiệm; backend vẫn kiểm tra token ở mọi API.
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) {
    return true;
  }
  await auth.login(state.url);
  return false;
};
