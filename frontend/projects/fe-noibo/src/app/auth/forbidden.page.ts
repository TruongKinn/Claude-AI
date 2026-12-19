import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopbarComponent, XnkI18n } from 'shared-ui';

/** Đích của permissionGuard (FORBIDDEN_PATH trong shared-ui) khi người dùng không đủ quyền cho màn hình. */
@Component({
  selector: 'xnk-forbidden-page',
  imports: [RouterLink, TopbarComponent],
  styles: `
    :host {
      display: block;
    }
    .empty {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: 56px var(--xnk-space-6);
      text-align: center;
    }
    h1 {
      margin: 0 0 var(--xnk-space-2);
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    p {
      margin: 0 0 var(--xnk-space-4);
      color: var(--xnk-text-muted);
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Không có quyền')]" />

    <section class="empty">
      <h1 i18n>{{ i18n.t('Bạn không có quyền xem màn hình này') }}</h1>
      <p i18n>{{ i18n.t('Nếu cần truy cập, hãy liên hệ quản trị viên để được cấp quyền.') }}</p>
      <a routerLink="/" i18n>{{ i18n.t('Về trang tổng quan') }}</a>
    </section>
  `,
})
export class ForbiddenPageComponent {
  protected readonly i18n = inject(XnkI18n);}
