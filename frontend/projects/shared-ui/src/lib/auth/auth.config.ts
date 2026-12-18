import { InjectionToken } from '@angular/core';

export type RealmName = 'xnk-internal' | 'xnk-partner';

/** Cấu hình OIDC cho một ứng dụng/realm. */
export interface AuthConfig {
  realm: RealmName;
  /** client id trong realm (deploy/keycloak): fe-noibo hoặc fe-doitac. */
  clientId: string;
  /** Issuer đầy đủ, ví dụ https://auth.example/realms/xnk-internal. */
  issuer: string;
  /** URL tuyệt đối nhận callback, ví dụ https://noibo.example/callback. */
  redirectUri: string;
  postLogoutRedirectUri: string;
  scope: string;
  /** Gợi ý ngôn ngữ cho trang đăng nhập Keycloak (cổng đối tác dùng 'en'). */
  uiLocales?: string;
}

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');

export const REALM_CLIENT_IDS: Readonly<Record<RealmName, string>> = {
  'xnk-internal': 'fe-noibo',
  'xnk-partner': 'fe-doitac',
};

export function createRealmAuthConfig(options: {
  realm: RealmName;
  /** Gốc Keycloak, ví dụ https://auth.example (không có /realms). */
  authBaseUrl: string;
  /** Gốc ứng dụng, ví dụ https://noibo.example. */
  appOrigin: string;
  redirectPath?: string;
  uiLocales?: string;
}): AuthConfig {
  const base = options.authBaseUrl.replace(/\/+$/, '');
  const origin = options.appOrigin.replace(/\/+$/, '');
  return {
    realm: options.realm,
    clientId: REALM_CLIENT_IDS[options.realm],
    issuer: `${base}/realms/${options.realm}`,
    redirectUri: `${origin}${options.redirectPath ?? '/callback'}`,
    postLogoutRedirectUri: `${origin}/`,
    scope: 'openid profile email',
    uiLocales: options.uiLocales,
  };
}
