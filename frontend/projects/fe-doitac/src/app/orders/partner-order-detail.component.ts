import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TradeService } from 'api-client';
import { AccessContextStore } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { directionLabel, formatDate, formatMoney, orderStatusLabel, orderStatusTone } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerOrder } from '../partner-api/partner.api';

/**
 * Chi tiết một đơn hàng (chỉ đọc), mở trong modal đè lên danh sách (route /orders/:id qua modalRoute).
 * Đơn không thuộc đối tác này hoặc không tồn tại đều hiện cùng một thông báo, để không lộ sự tồn tại của đơn khác (FR-025).
 */
@Component({
  selector: 'xnk-partner-order-detail',
  imports: [NgClass, NzTableModule],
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
    .reason { margin: 0 0 16px; padding: 10px 12px; border-radius: 6px; background: #fdeceb; color: #b42318; }
    .state { padding: 24px; text-align: center; color: var(--xnk-text-muted); }
  `,
  template: `
    @if (order(); as o) {
      <div class="head">
        <span class="no">{{ o.no }}</span>
        <span class="xnk-status" [ngClass]="'xnk-status--' + tone(o.status)">{{ statusLabel(o.status) }}</span>
      </div>
      @if (o.rejectReason) {
        <p class="reason">Lý do từ chối: {{ o.rejectReason }}</p>
      }
      <dl class="facts">
        <div><dt>Hướng</dt><dd>{{ direction(o.direction) }}</dd></div>
        <div><dt>Ngày đặt</dt><dd>{{ date(o.orderDate) }}</dd></div>
        <div><dt>Đồng tiền</dt><dd>{{ o.currency }}</dd></div>
        <div><dt>Tổng tiền</dt><dd>{{ o.currency }} {{ money(o.totalAmount) }}</dd></div>
      </dl>

      <h3>Các dòng hàng</h3>
      <nz-table #t [nzData]="o.lines ?? []" [nzFrontPagination]="false" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>STT</th><th>Mã hàng</th><th>Mã HS</th><th class="num">Số lượng</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th>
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
      <p class="state">Đang tải đơn hàng…</p>
    } @else {
      <p class="state"><strong>Không tìm thấy đơn hàng</strong><br />Đơn này không nằm trong danh sách của công ty bạn.</p>
    }
  `,
})
export class PartnerOrderDetailComponent implements OnInit {
  private readonly api = inject(PARTNER_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);

  /** Nhận từ tham số :id của route modal. */
  readonly id = input.required<string>();

  readonly order = signal<PartnerOrder | null>(null);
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
