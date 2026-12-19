import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { AuthService } from 'shared-ui';

/**
 * Cần có access token còn hiệu lực (làm mới bằng refresh token nếu sắp hết hạn). Phiên khôi phục sau F5 mà token
 * đã hết hạn và không làm mới được thì chuyển sang Keycloak và quay lại đúng đường dẫn sau callback.
 * Đây chỉ là lớp trải nghiệm; backend vẫn kiểm tra token ở mọi API.
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated() && (await auth.getAccessToken()) !== null) {
    return true;
  }
  await auth.login(state.url);
  return false;
};
