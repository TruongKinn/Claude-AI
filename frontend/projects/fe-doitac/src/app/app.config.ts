import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { NgbTooltipConfig } from '@ng-bootstrap/ng-bootstrap';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideNzNativeDateAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n, vi_VN } from 'ng-zorro-antd/i18n';
import {
  AUTH_CONFIG,
  authInterceptor,
  idempotencyKeyInterceptor,
  problemDetailsInterceptor,
  rateLimitRetryInterceptor,
} from 'shared-ui';
import { buildPartnerAuthConfig } from './auth/partner-auth.config';
import { providePartnerApi, resolvePartnerDataSource } from './partner-api/provide-partner-api';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Tooltip gắn vào <body> để không bị cắt bởi vùng overflow.
    provideAppInitializer(() => {
      inject(NgbTooltipConfig).container = 'body';
    }),
    provideNzNativeDateAdapter(),
    provideNzI18n(() => (inject(LOCALE_ID).startsWith('vi') ? vi_VN : en_US)),
    provideRouter(routes),
    // Cùng thứ tự với fe-noibo: retry thấy lỗi 429 gốc, khóa idempotency giữ nguyên khi thử lại.
    provideHttpClient(
      withInterceptors([
        problemDetailsInterceptor,
        idempotencyKeyInterceptor,
        rateLimitRetryInterceptor,
        authInterceptor,
      ]),
    ),
    // OIDC Authorization Code + PKCE, realm xnk-partner, client fe-doitac.
    {
      provide: AUTH_CONFIG,
      useFactory: () => buildPartnerAuthConfig(document, window.location.origin),
    },
    providePartnerApi(resolvePartnerDataSource(document)),
  ],
};
