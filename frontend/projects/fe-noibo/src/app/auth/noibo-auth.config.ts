import { createRealmAuthConfig } from 'shared-ui';
import type { AuthConfig } from 'shared-ui';

/** Địa chỉ Keycloak khi index.html không có <meta name="xnk-auth-base">. Đây là máy phát triển cục bộ. */
export const DEFAULT_AUTH_BASE_URL = 'https://auth.localhost';

/**
 * Đường dẫn callback theo base href của ứng dụng (build theo ngôn ngữ thì base là /vi/ hoặc /en/).
 * Phải khớp redirect URI đã đăng ký cho client fe-noibo trong realm xnk-internal.
 */
export function callbackPath(baseUri: string): string {
  return new URL('callback', baseUri).pathname;
}

/** Cấu hình OIDC cho realm nội bộ (client fe-noibo, Authorization Code + PKCE S256). */
export function buildNoiboAuthConfig(doc: Document, appOrigin: string): AuthConfig {
  const authBase = doc.querySelector('meta[name="xnk-auth-base"]')?.getAttribute('content') || DEFAULT_AUTH_BASE_URL;
  return createRealmAuthConfig({
    realm: 'xnk-internal',
    authBaseUrl: authBase,
    appOrigin,
    redirectPath: callbackPath(doc.baseURI),
    uiLocales: 'vi',
  });
}
