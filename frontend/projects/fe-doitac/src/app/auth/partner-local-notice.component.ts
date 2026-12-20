import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthService, XnkI18n } from 'shared-ui';
import { NzButtonModule } from 'ng-zorro-antd/button';

/**
 * Nhắc khi mở cổng đối tác bằng localhost: Keycloak (realm xnk-partner) chỉ cho chuyển hướng về doitac.localhost.
 * Người dùng vẫn có thể bấm thử đăng nhập tại đây, đề phòng môi trường đã được cấu hình khác.
 */
@Component({
  selector: 'xnk-partner-local-notice',
  styles: `
    :host {
      display: grid;
      place-items: center;
      min-height: 60vh;
    }
    .box {
      max-width: 480px;
      padding: var(--xnk-space-4);
      border: 1px solid var(--xnk-border);
      border-radius: var(--xnk-radius);
      background: var(--xnk-surface);
    }
    h1 {
      margin: 0 0 var(--xnk-space-2);
      font-size: var(--xnk-text-lg);
      font-weight: 600;
    }
    p {
      margin: 0 0 var(--xnk-space-3);
      color: var(--xnk-text-muted);
    }
    code {
      font-family: var(--xnk-font-mono, monospace);
    }
    .actions {
      display: flex;
      gap: var(--xnk-space-2);
      flex-wrap: wrap;
    }
  `,
  template: `
    <section class="box">
      <h1>{{ i18n.t('Đăng nhập cổng đối tác chỉ hoạt động qua doitac.localhost') }}</h1>
      <p>
        {{
          i18n.t('Bạn đang mở ứng dụng ở localhost. Realm xnk-partner chỉ cho phép chuyển hướng về')
        }}
        <code>https://doitac.localhost/*</code>.
        {{
          i18n.t(
            'Để đăng nhập thật cần Nginx có TLS, tệp hosts trỏ doitac.localhost về 127.0.0.1, rồi mở https://doitac.localhost. Xem README, mục Khởi động nhanh.'
          )
        }}
      </p>
      <div class="actions">
        <a href="https://doitac.localhost">{{ i18n.t('Mở https://doitac.localhost') }}</a>
        <button nz-button nzType="default" type="button" (click)="tryLogin()">
          {{ i18n.t('Vẫn thử đăng nhập tại đây') }}
        </button>
      </div>
    </section>
  `,
})
export class PartnerLocalNoticeComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  tryLogin(): void {
    const raw = this.route.snapshot.queryParamMap.get('returnTo') ?? '/';
    // Chỉ chấp nhận đường dẫn nội bộ, không chuyển hướng ra ngoài.
    const returnTo = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
    void this.auth.login(returnTo);
  }
}
