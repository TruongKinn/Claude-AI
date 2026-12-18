import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from 'shared-ui';

/**
 * Nhận callback OIDC của realm xnk-partner: đổi code lấy token rồi quay lại đường dẫn đã lưu.
 * Lỗi state không khớp hoặc đổi mã thất bại thì hiện thông báo và nút đăng nhập lại.
 */
@Component({
  selector: 'xnk-partner-login-callback',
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
        <h1 i18n>Sign-in failed</h1>
        <p i18n>Your sign-in session is invalid or has expired. Please sign in again.</p>
        <button type="button" (click)="retry()" i18n>Sign in again</button>
      } @else {
        <h1 i18n>Completing sign-in</h1>
        <p i18n>Please wait a moment.</p>
      }
    </section>
  `,
})
export class PartnerLoginCallbackComponent implements OnInit {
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
