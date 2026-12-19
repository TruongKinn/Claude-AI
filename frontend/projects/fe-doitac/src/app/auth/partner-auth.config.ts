import { createRealmAuthConfig } from 'shared-ui';
import type { AuthConfig } from 'shared-ui';

/** Địa chỉ Keycloak khi index.html không có <meta name="xnk-auth-base">. Đây là máy phát triển cục bộ. */
export const DEFAULT_PARTNER_AUTH_BASE_URL = 'https://auth.localhost';

/** Máy phát triển cục bộ: không đăng nhập được qua realm xnk-partner (chỉ cho doitac.localhost). */
export function isLocalDevHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/**
 * Đường dẫn callback theo base href của ứng dụng (build theo ngôn ngữ thì base là /vi/ hoặc /en/).
 * Phải nằm trong redirect URI đã đăng ký cho client fe-doitac của realm xnk-partner (https://doitac.localhost/*).
 */
export function partnerCallbackPath(baseUri: string): string {
  return new URL('callback', baseUri).pathname;
}

/**
 * Cấu hình OIDC cho cổng đối tác: realm xnk-partner, client fe-doitac, Authorization Code + PKCE (S256).
 * Giao diện mặc định tiếng Anh (FR-024), nên gửi ui_locales=en tới trang đăng nhập Keycloak.
 */
export function buildPartnerAuthConfig(doc: Document, appOrigin: string): AuthConfig {
  const authBase =
    doc.querySelector('meta[name="xnk-auth-base"]')?.getAttribute('content') ||
    DEFAULT_PARTNER_AUTH_BASE_URL;
  return createRealmAuthConfig({
    realm: 'xnk-partner',
    authBaseUrl: authBase,
    appOrigin,
    redirectPath: partnerCallbackPath(doc.baseURI),
    uiLocales: 'en',
  });
}
