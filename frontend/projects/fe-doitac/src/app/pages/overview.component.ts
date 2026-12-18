import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccessContextStore, TopbarComponent } from 'shared-ui';
import { PARTNER_PERMISSIONS } from '../access/partner-access';

/** Tổng quan cổng đối tác: lời chào và lối vào các mục được phép. Không có số liệu nội bộ. */
@Component({
  selector: 'xnk-partner-overview',
  imports: [RouterLink, TopbarComponent],
  styles: `
    :host {
      display: block;
    }
    .title {
      margin: 0;
      font-size: var(--xnk-text-lg);
      font-weight: 600;
    }
    .sub {
      margin: var(--xnk-space-1) 0 var(--xnk-space-4);
      color: var(--xnk-text-muted);
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: var(--xnk-space-4);
    }
    .card {
      display: block;
      padding: var(--xnk-space-5);
      background: #ffffff;
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      color: var(--xnk-text);
      text-decoration: none;
    }
    .card:hover {
      background: var(--xnk-hover);
    }
    .card__title {
      font-weight: 600;
      margin-bottom: var(--xnk-space-1);
    }
    .card__text {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="['Overview']" />

    <h1 class="title" i18n>Hello{{ greetingName() }}</h1>
    <p class="sub" i18n>Review your orders and download approved documents.</p>

    <div class="cards">
      @if (canReadOrders()) {
        <a class="card" routerLink="/orders">
          <div class="card__title" i18n>Orders</div>
          <div class="card__text" i18n>See the status of orders placed for your company.</div>
        </a>
      }
      @if (canReadDocuments()) {
        <a class="card" routerLink="/documents">
          <div class="card__title" i18n>Documents</div>
          <div class="card__text" i18n>View documents and download files that have been checked.</div>
        </a>
      }
    </div>
  `,
})
export class OverviewComponent {
  private readonly store = inject(AccessContextStore);

  readonly greetingName = computed(() => {
    const name = this.store.user()?.fullName;
    return name ? `, ${name}` : '';
  });
  readonly canReadOrders = computed(() => this.store.hasPermission(PARTNER_PERMISSIONS.orderRead));
  readonly canReadDocuments = computed(() => this.store.hasPermission(PARTNER_PERMISSIONS.documentRead));
}
