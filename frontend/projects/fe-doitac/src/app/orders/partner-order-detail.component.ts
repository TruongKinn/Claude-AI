import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TradeService } from 'api-client';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { directionLabel, formatDate, formatMoney, orderStatusLabel, orderStatusTone } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import { OrderResponder } from './order-confirmation.logic';
import { PartnerOrderConfirmationComponent } from './partner-order-confirmation.component';

/**
 * Chi tiết một đơn hàng, kèm phần xác nhận hoặc yêu cầu sửa của đối tác. Mở trong modal đè lên danh sách (route /orders/:id qua modalRoute).
 * Đơn không thuộc đối tác này hoặc không tồn tại đều hiện cùng một thông báo, để không lộ sự tồn tại của đơn khác (FR-025).
 */
@Component({
  selector: 'xnk-partner-order-detail',
  imports: [NgClass, NzTableModule, PartnerOrderConfirmationComponent],
  styles: `
    :host { display: block; }
    .head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .head .no { font-size: var(--xnk-text-lg); font-weight: 600; font-family: ui-monospace, Consolas, monospace; }
    .facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 24px; margin: 0 0 20px; }
    .facts div { display: flex; flex-direction: column; gap: 2px; }
    .facts dt { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    .facts dd { margin: 0; font-weight: 500; }
    h3 { margin: 0 0 8px; font-size: var(--xnk-text-base); font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .reason { margin: 0 0 16px; padding: 10px 12px; border-radius: 6px; background: var(--xnk-status-rejected-bg); color: #b42318; }
    .state { padding: 24px; text-align: center; color: var(--xnk-text-muted); }
  `,
  template: `
    @if (order(); as o) {
      <div class="head">
        <span class="no">{{ o.no }}</span>
        <span class="xnk-status" [ngClass]="'xnk-status--' + tone(o.status)">{{ statusLabel(o.status) }}</span>
      </div>
      @if (o.rejectReason) {
        <p class="reason">{{ i18n.t('Lý do từ chối:') }} {{ o.rejectReason }}</p>
      }
      <xnk-partner-order-confirmation [responder]="responder" />
      <dl class="facts">
        <div><dt>{{ i18n.t('Hướng') }}</dt><dd>{{ direction(o.direction) }}</dd></div>
        <div><dt>{{ i18n.t('Ngày đặt') }}</dt><dd>{{ date(o.orderDate) }}</dd></div>
        <div><dt>{{ i18n.t('Đồng tiền') }}</dt><dd>{{ o.currency }}</dd></div>
        <div><dt>{{ i18n.t('Tổng tiền') }}</dt><dd>{{ o.currency }} {{ money(o.totalAmount) }}</dd></div>
      </dl>

      <h3>{{ i18n.t('Các dòng hàng') }}</h3>
      <nz-table #t [nzData]="o.lines ?? []" [nzFrontPagination]="false" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>STT</th><th>{{ i18n.t('Mã hàng') }}</th><th>{{ i18n.t('Mã HS') }}</th><th class="num">{{ i18n.t('Số lượng') }}</th><th class="num">{{ i18n.t('Đơn giá') }}</th><th class="num">{{ i18n.t('Thành tiền') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of t.data; track line.productId) {
            <tr>
              <td>{{ line.lineNo }}</td>
              <td>{{ line.productSku }}</td>
              <td>{{ line.hsCode }}</td>
              <td class="num">{{ money(line.quantity, 0) }} {{ line.unit }}</td>
              <td class="num">{{ money(line.unitPrice, 2) }}</td>
              <td class="num">{{ money(line.lineTotal, 2) }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    } @else if (loading()) {
      <p class="state">{{ i18n.t('Đang tải đơn hàng…') }}</p>
    } @else {
      <p class="state"><strong>{{ i18n.t('Không tìm thấy đơn hàng') }}</strong><br />{{ i18n.t('Đơn này không nằm trong danh sách của công ty bạn.') }}</p>
    }
  `,
})
export class PartnerOrderDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PARTNER_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);

  /** Nhận từ tham số :id của route modal. */
  readonly id = input.required<string>();

  readonly responder = new OrderResponder(this.api);
  readonly order = this.responder.order;
  readonly loading = signal(true);

  private readonly partnerId = computed(() => this.access.user()?.partnerId ?? null);

  readonly statusLabel = orderStatusLabel;
  readonly tone = (s: TradeService.OrderStatus): StatusTone => orderStatusTone(s);
  readonly direction = directionLabel;
  readonly date = formatDate;
  readonly money = (v: string | undefined, digits = 2) => formatMoney(v, digits);

  ngOnInit(): void {
    this.api
      .getOrder(this.id())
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
