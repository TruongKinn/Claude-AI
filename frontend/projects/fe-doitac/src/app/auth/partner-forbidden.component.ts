import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { XnkI18n } from 'shared-ui';
/** Đích của cổng đối tác khi tài khoản không phải đối tác hoặc không đủ quyền cho màn hình. */
@Component({
  selector: 'xnk-partner-forbidden',
  imports: [RouterLink],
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
  `,
  template: `
    <section class="box">
      <h1>{{ i18n.t('Bạn không có quyền truy cập') }}</h1>
      <p>{{ i18n.t('Trang này không dành cho tài khoản của bạn. Nếu cho rằng đây là nhầm lẫn, hãy liên hệ đầu mối tại Việt Nam.') }}</p>
      <a routerLink="/">{{ i18n.t('Về trang tổng quan') }}</a>
    </section>
  `,
})
export class PartnerForbiddenComponent {
  protected readonly i18n = inject(XnkI18n);}
