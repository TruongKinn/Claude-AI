import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TradeService } from 'api-client';
import { AccessContextStore, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent, XnkI18n } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { PARTNER_PERMISSIONS, isOwnedByPartner } from '../access/partner-access';
import { PARTNER_LIST_STYLES } from '../layout/list-styles';
import { CursorStack } from '../partner-api/cursor-stack';
import { directionLabel, formatDate, formatMoney, orderStatusLabel, orderStatusTone } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerOrder } from '../partner-api/partner.api';
import { confirmationLabel, confirmationToShow, confirmationTone } from './order-confirmation.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { FormsModule } from '@angular/forms';

const ORDER_STATUSES: readonly TradeService.OrderStatus[] = [
  TradeService.OrderStatus.Submitted,
  TradeService.OrderStatus.Approved,
  TradeService.OrderStatus.Rejected,
  TradeService.OrderStatus.InFulfillment,
  TradeService.OrderStatus.Completed,
  TradeService.OrderStatus.Cancelled,
];

/** Đơn hàng của đối tác, kèm trạng thái xác nhận. Xác nhận hoặc yêu cầu sửa ở màn hình chi tiết. Backend chỉ trả đơn thuộc đối tác đang đăng nhập; giao diện lọc lại để chắc chắn. */
@Component({
  selector: 'xnk-partner-order-list',
  imports: [FormsModule, NzSelectModule, NzButtonModule, NgClass, RouterLink, NzTableModule, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent],
  styles: [PARTNER_LIST_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Tài khoản của tôi'), i18n.t('Đơn hàng')]" />

    <h1 class="page-title">{{ i18n.t('Đơn hàng') }}</h1>
    <p class="sub">{{ canConfirm()
      ? i18n.t('Các đơn hàng của công ty bạn với chúng tôi. Mở một đơn để xem chi tiết, xác nhận hoặc yêu cầu sửa.')
      : i18n.t('Các đơn hàng của công ty bạn với chúng tôi. Mở một đơn để xem chi tiết.') }}</p>

    <div class="toolbar">
      <label for="order-status">{{ i18n.t('Trạng thái') }}</label>
      <nz-select
        id="order-status"
        [ngModel]="status()"
        (ngModelChange)="onStatus($event)"
        [nzOptions]="statusOptions()"
      />
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ i18n.t('Không tải được danh sách đơn hàng. Vui lòng thử lại.') }}</p>
    }

    <div class="table-wrap">
      <nz-table #t [nzData]="rows()" [nzFrontPagination]="false" [nzShowPagination]="false" [nzLoading]="loading()" nzSize="middle" [nzNoResult]="noResult">
        <thead>
          <tr>
            <th>{{ i18n.t('Số đơn') }}</th>
            <th>{{ i18n.t('Hướng') }}</th>
            <th>{{ i18n.t('Ngày đặt') }}</th>
            <th class="num">{{ i18n.t('Tổng tiền') }}</th>
            <th>{{ i18n.t('Trạng thái') }}</th>
            <th>{{ i18n.t('Xác nhận của bạn') }}</th>
            <th>{{ i18n.t('Thao tác') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (o of t.data; track o.id) {
            <tr>
              <td>{{ o.no }}</td>
              <td>{{ direction(o.direction) }}</td>
              <td>{{ date(o.orderDate) }}</td>
              <td class="num">{{ o.currency }} {{ money(o.totalAmount) }}</td>
              <td><span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(o.status)">{{ statusLabel(o.status) }}</span></td>
              <td>
                @if (confirmation(o); as c) {
                  <span class="xnk-status" [ngClass]="'xnk-status--' + confirmTone(c)">{{ i18n.t(confirmLabel(c)) }}</span>
                } @else {
                  <span class="muted">—</span>
                }
              </td>
              <td class="actions"><a xnkIconBtn="eye" [label]="i18n.t('Xem chi tiết đơn hàng')" [routerLink]="['/orders', o.id]"></a></td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noResult>
        <div class="empty">
          @if (status()) {
            <strong>{{ i18n.t('Không có đơn hàng nào ở trạng thái này') }}</strong>
            {{ i18n.t('Hãy chọn "Tất cả trạng thái" để xem lại toàn bộ đơn.') }}
  } @else {
            <strong>{{ i18n.t('Chưa có đơn hàng nào') }}</strong>
            {{ i18n.t('Khi chúng tôi tạo đơn hàng cho công ty bạn, đơn sẽ xuất hiện ở đây. Cần hỗ trợ, hãy liên hệ đầu mối tại Việt Nam.') }}
  }
        </div>
      </ng-template>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button nz-button nzType="default" type="button" [disabled]="!canGoBack() || loading()" (click)="back()">{{ i18n.t('Trước') }}</button>
      <button nz-button nzType="default" type="button" [disabled]="!nextCursor() || loading()" (click)="next()">{{ i18n.t('Sau') }}</button>
    </div>
  `,
})
export class PartnerOrderListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PARTNER_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cursors = new CursorStack();

  readonly statuses = ORDER_STATUSES;
  readonly statusOptions = computed(() => [
    { label: this.i18n.t('Tất cả trạng thái'), value: '' },
    ...ORDER_STATUSES.map((s) => ({ label: this.statusLabel(s), value: s })),
  ]);
  readonly status = signal<string>('');
  readonly pageSize = signal(20);
  readonly rows = signal<PartnerOrder[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canGoBack = signal(false);

  private readonly partnerId = computed(() => this.access.user()?.partnerId ?? null);

  readonly canConfirm = computed(() => this.access.hasPermission(PARTNER_PERMISSIONS.orderConfirm));
  readonly confirmation = confirmationToShow;
  readonly confirmLabel = confirmationLabel;
  readonly confirmTone = confirmationTone;

  readonly statusLabel = orderStatusLabel;
  readonly statusTone = (s: TradeService.OrderStatus): StatusTone => orderStatusTone(s);
  readonly direction = directionLabel;
  readonly date = formatDate;
  readonly money = (v: string | undefined) => formatMoney(v);

  ngOnInit(): void {
    this.load();
  }

  onStatus(value: string): void {
    this.status.set(value);
    this.cursors.reset();
    this.load();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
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

  private load(): void {
    const value = this.status();
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listOrders({
        cursor: this.cursors.cursor,
        limit: this.pageSize(),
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
