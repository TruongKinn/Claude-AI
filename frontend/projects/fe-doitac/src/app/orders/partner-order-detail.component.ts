import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TradeService } from 'api-client';
import { AccessContextStore, TopbarComponent } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { PARTNER_LIST_STYLES } from '../layout/list-styles';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerOrder } from '../partner-api/partner.api';
import { orderStatusLabel, orderStatusTone } from '../partner-api/labels';

/**
 * Chi tiết một đơn hàng của đối tác (chỉ đọc). Đơn không thuộc đối tác này hoặc không tồn tại
 * đều hiện cùng một thông báo "không tìm thấy", để không lộ sự tồn tại của đơn khác (FR-025).
 */
@Component({
  selector: 'xnk-partner-order-detail',
  imports: [DecimalPipe, RouterLink, TopbarComponent],
  styles: [
    PARTNER_LIST_STYLES,
    `
    .facts {
      display: grid;
      grid-template-columns: 180px minmax(0, 1fr);
      gap: var(--xnk-space-3) var(--xnk-space-4);
      margin: 0;
      padding: var(--xnk-space-5);
      background: #ffffff;
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
    }
    .facts dt {
      color: var(--xnk-text-muted);
    }
    .facts dd {
      margin: 0;
    }
    .section {
      margin-top: var(--xnk-space-5);
    }
    .section h2 {
      margin: 0 0 var(--xnk-space-3);
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    `,
  ],
  template: `
    @if (order(); as o) {
      <xnk-topbar [breadcrumb]="['Orders', o.no]" [status]="{ label: statusLabel(o.status), tone: tone(o.status) }" />

      <h1 class="page-title">{{ o.no }}</h1>
      <p class="sub" i18n>Read-only view. Contact your Vietnam office to change an order.</p>

      <dl class="facts">
        <dt i18n>Order no.</dt>
        <dd>{{ o.no }}</dd>
        <dt i18n>Order date</dt>
        <dd>{{ o.orderDate }}</dd>
        <dt i18n>Currency</dt>
        <dd>{{ o.currency }}</dd>
        <dt i18n>Total</dt>
        <dd>{{ o.currency }} {{ o.totalAmount | number: '1.2-2' }}</dd>
        <dt i18n>Status</dt>
        <dd>{{ statusLabel(o.status) }}</dd>
      </dl>

      <section class="section" aria-labelledby="lines-title">
        <h2 id="lines-title" i18n>Lines</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" i18n>No.</th>
                <th scope="col" i18n>Product code</th>
                <th scope="col" i18n>HS code</th>
                <th scope="col" class="num" i18n>Quantity</th>
                <th scope="col" class="num" i18n>Unit price</th>
                <th scope="col" class="num" i18n>Line total</th>
              </tr>
            </thead>
            <tbody>
              @for (line of o.lines ?? []; track line.productId) {
                <tr>
                  <td>{{ line.lineNo }}</td>
                  <td>{{ line.productSku }}</td>
                  <td>{{ line.hsCode }}</td>
                  <td class="num">{{ line.quantity }} {{ line.unit }}</td>
                  <td class="num">{{ line.unitPrice | number: '1.2-4' }}</td>
                  <td class="num">{{ line.lineTotal | number: '1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <p class="sub" style="margin-top: var(--xnk-space-4)"><a routerLink="/orders" i18n>Back to orders</a></p>
    } @else if (loading()) {
      <p class="state" i18n>Loading order…</p>
    } @else {
      <xnk-topbar [breadcrumb]="['Orders']" />
      <section class="section">
        <h2 i18n>Order not found</h2>
        <p class="muted" i18n>This order is not in your list.</p>
        <a routerLink="/orders" i18n>Back to orders</a>
      </section>
    }
  `,
})
export class PartnerOrderDetailComponent implements OnInit {
  private readonly api = inject(PARTNER_API);
  private readonly access = inject(AccessContextStore);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly order = signal<PartnerOrder | null>(null);
  readonly loading = signal(true);

  private readonly partnerId = computed(() => this.access.user()?.partnerId ?? null);

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.loadOrder(params.get('id') ?? '');
    });
  }

  statusLabel(s: TradeService.OrderStatus): string {
    return orderStatusLabel(s);
  }

  tone(s: TradeService.OrderStatus): StatusTone {
    return orderStatusTone(s);
  }

  private loadOrder(id: string): void {
    this.loading.set(true);
    this.order.set(null);
    this.api
      .getOrder(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (o) => {
          this.order.set(isOwnedByPartner(o.partnerId, this.partnerId()) ? o : null);
          this.loading.set(false);
        },
        error: () => {
          this.order.set(null);
          this.loading.set(false);
        },
      });
  }
}
