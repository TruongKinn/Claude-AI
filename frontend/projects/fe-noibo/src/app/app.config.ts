import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { NgbTooltipConfig } from '@ng-bootstrap/ng-bootstrap';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideNzNativeDateAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n, vi_VN } from 'ng-zorro-antd/i18n';
import { NzModalService } from 'ng-zorro-antd/modal';
import {
  AUTH_CONFIG,
  authInterceptor,
  idempotencyKeyInterceptor,
  problemDetailsInterceptor,
  rateLimitRetryInterceptor,
} from 'shared-ui';
import { buildNoiboAuthConfig } from './auth/noibo-auth.config';
import { provideMasterData, resolveMasterDataSource } from './master-data/provide-master-data';
import { provideTrade } from './trade/provide-trade';
import { providePlatform } from './platform/provide-platform';
import { provideWorkflow } from './workflow/provide-workflow';
import { provideJobs } from './admin/jobs/provide-jobs';
import { provideAiApproval } from './admin/ai-approval/provide-ai-approval';
import { provideDashboardData } from './dashboard/provide-dashboard-data';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Tooltip gắn vào <body> để không bị cắt bởi vùng overflow (thanh bên, bảng).
    provideAppInitializer(() => {
      inject(NgbTooltipConfig).container = 'body';
    }),
    provideNzNativeDateAdapter(),
    // NzModalService không providedIn root; các trang chi tiết (hợp đồng, đơn hàng, lô hàng, chứng từ) inject trực tiếp.
    NzModalService,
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
    // OIDC Authorization Code + PKCE, realm xnk-internal, client fe-noibo.
    {
      provide: AUTH_CONFIG,
      useFactory: () => buildNoiboAuthConfig(document, window.location.origin),
    },
    provideMasterData(resolveMasterDataSource(document)),
    provideTrade(resolveMasterDataSource(document)),
    providePlatform(resolveMasterDataSource(document)),
    provideWorkflow(resolveMasterDataSource(document)),
    provideJobs(resolveMasterDataSource(document)),
    provideAiApproval(resolveMasterDataSource(document)),
    provideDashboardData(resolveMasterDataSource(document)),
  ],
};
