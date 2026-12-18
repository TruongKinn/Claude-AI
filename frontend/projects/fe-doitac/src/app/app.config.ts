import { ApplicationConfig, LOCALE_ID, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n, vi_VN } from 'ng-zorro-antd/i18n';
import { authInterceptor, idempotencyKeyInterceptor, problemDetailsInterceptor, rateLimitRetryInterceptor } from 'shared-ui';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideNzI18n(() => (inject(LOCALE_ID).startsWith('vi') ? vi_VN : en_US)),
    provideRouter(routes),
    // Same order as fe-noibo: retry sees the original 429, and the idempotency key stays the same across retries.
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
