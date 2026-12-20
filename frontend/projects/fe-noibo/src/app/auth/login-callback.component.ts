import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, XnkI18n } from 'shared-ui';
import { NzButtonModule } from 'ng-zorro-antd/button';

/**
 * Nhận callback OIDC (/callback): đổi code lấy token rồi quay lại đường dẫn đã lưu trước khi đăng nhập.
 * Lỗi state không khớp hoặc đổi mã thất bại thì hiện thông báo và nút thử lại.
 */
@Component({
  selector: 'xnk-login-callback',
  styles: `
    :host {
      display: grid;
      place-items: center;
      min-height: 60vh;
    }
    .box {
      max-width: 420px;
      text-align: center;
    }
    h1 {
      margin: 0 0 var(--xnk-space-2);
      font-size: var(--xnk-text-lg);
      font-weight: 600;
    }
    p {
      margin: 0 0 var(--xnk-space-4);
      color: var(--xnk-text-muted);
    }
    button {
      padding: 8px 16px;
      border: 0;
      border-radius: var(--xnk-radius-sm);
      background: var(--xnk-ink);
      color: #ffffff;
      font: inherit;
      cursor: pointer;
    }
  `,
  template: `
    <section class="box" aria-live="polite">
      @if (failed()) {
        <h1 i18n>{{ i18n.t('Không đăng nhập được') }}</h1>
        <p i18n>{{ i18n.t('Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Hãy thử đăng nhập lại.') }}</p>
        <button nz-button nzType="default" type="button" (click)="retry()" i18n>{{ i18n.t('Đăng nhập lại') }}</button>
      } @else {
        <h1 i18n>{{ i18n.t('Đang hoàn tất đăng nhập') }}</h1>
        <p i18n>{{ i18n.t('Vui lòng đợi trong giây lát.') }}</p>
      }
    </section>
  `,
})
export class LoginCallbackComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly failed = signal(false);

  async ngOnInit(): Promise<void> {
    try {
      const returnUrl = await this.auth.completeLogin();
      await this.router.navigateByUrl(returnUrl ?? '/');
    } catch {
      this.failed.set(true);
    }
  }

  retry(): void {
    void this.auth.login('/');
  }
}
