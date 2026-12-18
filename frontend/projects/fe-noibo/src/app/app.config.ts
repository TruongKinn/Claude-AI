import { ApplicationConfig, LOCALE_ID, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { en_US, provideNzI18n, vi_VN } from 'ng-zorro-antd/i18n';
import { authInterceptor, idempotencyKeyInterceptor, problemDetailsInterceptor, rateLimitRetryInterceptor } from 'shared-ui';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideNzI18n(() => (inject(LOCALE_ID).startsWith('vi') ? vi_VN : en_US)),
    provideRouter(routes, withComponentInputBinding()),
    // Thứ tự theo tài liệu shared-ui: lỗi gốc đến retry, khóa idempotency giữ nguyên khi thử lại.
    provideHttpClient(
      withInterceptors([
        problemDetailsInterceptor,
        idempotencyKeyInterceptor,
        rateLimitRetryInterceptor,
        authInterceptor,
      ]),
    ),
  ],
};
