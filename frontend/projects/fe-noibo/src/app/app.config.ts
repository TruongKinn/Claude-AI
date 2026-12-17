import { ApplicationConfig, LOCALE_ID, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { en_US, provideNzI18n, vi_VN } from 'ng-zorro-antd/i18n';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideNzI18n(() => (inject(LOCALE_ID).startsWith('vi') ? vi_VN : en_US)),
  ],
};
