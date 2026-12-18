import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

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
      <h1 i18n>You do not have access</h1>
      <p i18n>This page is not available for your account. Contact your Vietnam office if you think this is a mistake.</p>
      <a routerLink="/" i18n>Back to overview</a>
    </section>
  `,
})
export class PartnerForbiddenComponent {}
