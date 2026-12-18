import { DecimalPipe, NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TradeService } from 'api-client';
import { AccessContextStore, TopbarComponent } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { CursorStack } from '../partner-api/cursor-stack';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerOrder } from '../partner-api/partner.api';
import { PARTNER_LIST_STYLES } from '../layout/list-styles';
import { orderStatusLabel, orderStatusTone } from '../partner-api/labels';

const ORDER_STATUSES: readonly TradeService.OrderStatus[] = [
  TradeService.OrderStatus.Submitted,
  TradeService.OrderStatus.Approved,
  TradeService.OrderStatus.Rejected,
  TradeService.OrderStatus.InFulfillment,
  TradeService.OrderStatus.Completed,
  TradeService.OrderStatus.Cancelled,
];

/** Đơn hàng của đối tác (chỉ đọc). Backend chỉ trả đơn thuộc đối tác đang đăng nhập; giao diện lọc lại để chắc chắn. */
@Component({
  selector: 'xnk-partner-order-list',
  imports: [DecimalPipe, NgClass, RouterLink, TopbarComponent],
  styles: [PARTNER_LIST_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="['Orders']" />

    <h1 class="page-title" i18n>Orders</h1>
    <p class="sub" i18n>Orders for your company. This list is read-only.</p>

    <div class="toolbar">
      <label class="muted" for="order-status" i18n>Status</label>
      <select id="order-status" [value]="status()" (change)="onStatus($any($event.target).value)">
        <option value="" i18n>All statuses</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ statusLabel(s) }}</option>
        }
      </select>
    </div>

    @if (error()) {
      <p class="error" role="alert" i18n>Orders could not be loaded. Please try again.</p>
    }

    <div class="table-wrap">
      <table>
        <caption class="visually-hidden" i18n>Orders</caption>
        <thead>
          <tr>
            <th scope="col" i18n>Order no.</th>
            <th scope="col" i18n>Direction</th>
            <th scope="col" i18n>Order date</th>
            <th scope="col" class="num" i18n>Total</th>
            <th scope="col" i18n>Status</th>
            <th scope="col"><span class="visually-hidden" i18n>Open</span></th>
          </tr>
        </thead>
        <tbody>
          @for (o of rows(); track o.id) {
            <tr>
              <td>{{ o.no }}</td>
              <td>{{ o.direction === directionImportValue ? directionImport : directionExport }}</td>
              <td>{{ o.orderDate }}</td>
              <td class="num">{{ o.currency }} {{ o.totalAmount | number: '1.2-2' }}</td>
              <td>
                <span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(o.status)">{{ statusLabel(o.status) }}</span>
              </td>
              <td><a class="link" [routerLink]="['/orders', o.id]" i18n>Open</a></td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr><td colspan="6" class="state" i18n>No orders match this filter.</td></tr>
            }
          }
        </tbody>
      </table>
    </div>

    <div class="pager">
      <button type="button" [disabled]="!canGoBack() || loading()" (click)="back()" i18n>Previous</button>
      <button type="button" [disabled]="!nextCursor() || loading()" (click)="next()" i18n>Next</button>
    </div>
  `,
})
export class PartnerOrderListComponent implements OnInit {
  private readonly api = inject(PARTNER_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cursors = new CursorStack();

  readonly statuses = ORDER_STATUSES;
  readonly directionImport = $localize`Import`;
  readonly directionExport = $localize`Export`;
  readonly directionImportValue = TradeService.Direction.Import;

  readonly status = signal<string>('');
  readonly rows = signal<PartnerOrder[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canGoBack = signal(false);

  private readonly partnerId = computed(() => this.access.user()?.partnerId ?? null);

  ngOnInit(): void {
    this.load();
  }

  onStatus(value: string): void {
    this.status.set(value);
    this.cursors.reset();
    this.load();
  }

  next(): void {
    const cursor = this.nextCursor();
    if (cursor) {
      this.cursors.next(cursor);
      this.load();
    }
  }

  back(): void {
    this.cursors.back();
    this.load();
  }

  statusLabel(s: TradeService.OrderStatus): string {
    return orderStatusLabel(s);
  }

  statusTone(s: TradeService.OrderStatus): StatusTone {
    return orderStatusTone(s);
  }

  private load(): void {
    const value = this.status();
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listOrders({
        cursor: this.cursors.cursor,
        status: value ? (value as TradeService.OrderStatus) : undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const pid = this.partnerId();
          this.rows.set(page.items.filter((o) => isOwnedByPartner(o.partnerId, pid)));
          this.nextCursor.set(page.nextCursor);
          this.canGoBack.set(this.cursors.canGoBack);
          this.loading.set(false);
        },
        error: () => {
          this.rows.set([]);
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
