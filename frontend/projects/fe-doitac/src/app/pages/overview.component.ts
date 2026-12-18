import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TradeService } from 'api-client';
import { AccessContextStore, TopbarComponent, XnkIconButtonComponent } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { PARTNER_PERMISSIONS, isOwnedByPartner } from '../access/partner-access';
import {
  directionLabel,
  documentStatusLabel,
  documentStatusTone,
  documentTypeLabel,
  formatDate,
  formatMoney,
  orderStatusLabel,
  orderStatusTone,
} from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerDocument, PartnerOrder } from '../partner-api/partner.api';

const SAMPLE = 100;
const RECENT = 5;

/** Tổng quan cổng đối tác: số liệu của chính đối tác (đơn, chứng từ), mục gần đây và lối vào nhanh. */
@Component({
  selector: 'xnk-partner-overview',
  imports: [NgClass, RouterLink, NzTableModule, TopbarComponent, XnkIconButtonComponent],
  styles: `
    :host { display: block; }
    .title { margin: 0 0 var(--xnk-space-1); font-size: var(--xnk-text-xl); font-weight: 600; }
    .sub { margin: 0 0 var(--xnk-space-6); color: var(--xnk-text-muted); }
    .stats { padding-top: 4px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--xnk-space-4); margin-bottom: var(--xnk-space-6); }
    .stat { display: block; padding: 16px 20px; background: var(--xnk-paper); border: 1px solid var(--xnk-rule); border-radius: 8px; color: var(--xnk-text); text-decoration: none; }
    a.stat:hover { background: var(--xnk-hover); }
    .stat__label { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    .stat__value { margin-top: 6px; font-size: 28px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .stat__value--money { font-size: 20px; line-height: 40px; }
    .stat__hint { margin-top: 2px; color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    .panels { margin-top: 8px; display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: var(--xnk-space-4); }
    .panel { background: var(--xnk-paper); border: 1px solid var(--xnk-rule); border-radius: 8px; overflow: hidden; }
    .panel__head { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--xnk-rule); }
    .panel__head h2 { margin: 0; font-size: var(--xnk-text-base); font-weight: 600; }
    .panel__head a { color: var(--xnk-harbor); font-size: var(--xnk-text-sm); text-decoration: none; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: var(--xnk-text-sm); }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .empty { padding: 28px 16px; text-align: center; color: var(--xnk-text-muted); }
    .empty strong { display: block; margin-bottom: 4px; color: var(--xnk-text); font-weight: 600; }
    .error { color: var(--xnk-status-rejected-fg, #b42318); }
  `,
  template: `
    <xnk-topbar [breadcrumb]="['Tổng quan']" />

    <h1 class="title">Xin chào{{ greetingName() }}</h1>
    <p class="sub">Theo dõi đơn hàng của công ty bạn và tải các chứng từ đã được duyệt.</p>

    @if (error()) {
      <p class="error" role="alert">Không tải được một phần số liệu. Vui lòng tải lại trang.</p>
    }

    <div class="stats">
      @if (canReadOrders()) {
        <a class="stat" routerLink="/orders">
          <div class="stat__label">Tổng số đơn hàng</div>
          <div class="stat__value">{{ orders().length }}</div>
          <div class="stat__hint">{{ completedCount() }} đơn đã hoàn tất</div>
        </a>
        <a class="stat" routerLink="/orders">
          <div class="stat__label">Đơn đang xử lý</div>
          <div class="stat__value">{{ activeCount() }}</div>
          <div class="stat__hint">Chờ duyệt, đã duyệt hoặc đang thực hiện</div>
        </a>
        <div class="stat">
          <div class="stat__label">Tổng giá trị đơn</div>
          <div class="stat__value stat__value--money">{{ totalValue() }}</div>
          <div class="stat__hint">Không tính đơn đã hủy hoặc bị từ chối</div>
        </div>
      }
      @if (canReadDocuments()) {
        <a class="stat" routerLink="/documents">
          <div class="stat__label">Chứng từ</div>
          <div class="stat__value">{{ documents().length }}</div>
          <div class="stat__hint">{{ readyFiles() }} tệp sẵn sàng tải xuống</div>
        </a>
      }
    </div>

    <div class="panels">
      @if (canReadOrders()) {
        <section class="panel" aria-label="Đơn hàng gần đây">
          <div class="panel__head"><h2>Đơn hàng gần đây</h2><a routerLink="/orders">Xem tất cả</a></div>
          <nz-table #ot [nzData]="recentOrders()" [nzFrontPagination]="false" [nzShowPagination]="false" [nzLoading]="loading()" nzSize="small" [nzNoResult]="noOrders">
            <thead><tr><th>Số đơn</th><th>Hướng</th><th class="num">Tổng tiền</th><th>Trạng thái</th><th></th></tr></thead>
            <tbody>
              @for (o of ot.data; track o.id) {
                <tr>
                  <td class="mono">{{ o.no }}</td>
                  <td>{{ direction(o.direction) }}</td>
                  <td class="num">{{ o.currency }} {{ money(o.totalAmount) }}</td>
                  <td><span class="xnk-status" [ngClass]="'xnk-status--' + orderTone(o.status)">{{ orderLabel(o.status) }}</span></td>
                  <td><a xnkIconBtn="eye" label="Xem chi tiết đơn hàng" [routerLink]="['/orders', o.id]"></a></td>
                </tr>
              }
            </tbody>
          </nz-table>
          <ng-template #noOrders>
            <div class="empty"><strong>Chưa có đơn hàng</strong>Đơn hàng chúng tôi tạo cho công ty bạn sẽ hiện ở đây.</div>
          </ng-template>
        </section>
      }
      @if (canReadDocuments()) {
        <section class="panel" aria-label="Chứng từ gần đây">
          <div class="panel__head"><h2>Chứng từ gần đây</h2><a routerLink="/documents">Xem tất cả</a></div>
          <nz-table #dt [nzData]="recentDocuments()" [nzFrontPagination]="false" [nzShowPagination]="false" [nzLoading]="loading()" nzSize="small" [nzNoResult]="noDocs">
            <thead><tr><th>Số chứng từ</th><th>Loại</th><th>Trạng thái</th><th></th></tr></thead>
            <tbody>
              @for (d of dt.data; track d.id) {
                <tr>
                  <td class="mono">{{ d.no }}</td>
                  <td>{{ docType(d.type) }}</td>
                  <td><span class="xnk-status" [ngClass]="'xnk-status--' + docTone(d.status)">{{ docLabel(d.status) }}</span></td>
                  <td><a xnkIconBtn="download" label="Mở danh sách chứng từ để tải tệp" routerLink="/documents"></a></td>
                </tr>
              }
            </tbody>
          </nz-table>
          <ng-template #noDocs>
            <div class="empty"><strong>Chưa có chứng từ</strong>Hóa đơn, phiếu đóng gói, vận đơn... sẽ hiện ở đây sau khi được lập và duyệt.</div>
          </ng-template>
        </section>
      }
    </div>
  `,
})
export class OverviewComponent implements OnInit {
  private readonly store = inject(AccessContextStore);
  private readonly api = inject(PARTNER_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly orders = signal<PartnerOrder[]>([]);
  readonly documents = signal<PartnerDocument[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);

  readonly greetingName = computed(() => {
    const name = this.store.user()?.fullName;
    return name ? `, ${name}` : '';
  });
  readonly canReadOrders = computed(() => this.store.hasPermission(PARTNER_PERMISSIONS.orderRead));
  readonly canReadDocuments = computed(() => this.store.hasPermission(PARTNER_PERMISSIONS.documentRead));

  readonly recentOrders = computed(() => [...this.orders()].sort((a, b) => (b.orderDate ?? '').localeCompare(a.orderDate ?? '')).slice(0, RECENT));
  readonly recentDocuments = computed(() => this.documents().slice(0, RECENT));
  readonly completedCount = computed(() => this.orders().filter((o) => o.status === TradeService.OrderStatus.Completed).length);
  readonly activeCount = computed(
    () =>
      this.orders().filter((o) =>
        [TradeService.OrderStatus.Submitted, TradeService.OrderStatus.Approved, TradeService.OrderStatus.InFulfillment].includes(o.status),
      ).length,
  );
  readonly readyFiles = computed(() => this.documents().reduce((n, d) => n + (d.files ?? []).filter((f) => f.scanStatus === 'CLEAN').length, 0));
  /** Tổng theo từng đồng tiền, ví dụ "USD 140.400,00". */
  readonly totalValue = computed(() => {
    const byCurrency = new Map<string, number>();
    for (const o of this.orders()) {
      if (o.status === TradeService.OrderStatus.Cancelled || o.status === TradeService.OrderStatus.Rejected) {
        continue;
      }
      byCurrency.set(o.currency, (byCurrency.get(o.currency) ?? 0) + Number(o.totalAmount ?? 0));
    }
    const parts = [...byCurrency].map(([c, v]) => `${c} ${formatMoney(v)}`);
    return parts.length ? parts.join(' · ') : '—';
  });

  readonly direction = directionLabel;
  readonly money = (v: string | undefined) => formatMoney(v);
  readonly orderLabel = orderStatusLabel;
  readonly orderTone = (s: TradeService.OrderStatus): StatusTone => orderStatusTone(s);
  readonly docLabel = documentStatusLabel;
  readonly docTone = documentStatusTone;
  readonly docType = documentTypeLabel;
  readonly date = formatDate;

  ngOnInit(): void {
    const pid = this.store.user()?.partnerId ?? null;
    let pending = 0;
    const done = () => {
      if (--pending === 0) {
        this.loading.set(false);
      }
    };
    if (this.canReadOrders()) {
      pending++;
      this.api
        .listOrders({ limit: SAMPLE })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (p) => { this.orders.set(p.items.filter((o) => isOwnedByPartner(o.partnerId, pid))); done(); },
          error: () => { this.error.set(true); done(); },
        });
    }
    if (this.canReadDocuments()) {
      pending++;
      this.api
        .listDocuments({ limit: SAMPLE })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (p) => { this.documents.set(p.items.filter((d) => isOwnedByPartner(d.partnerId, pid))); done(); },
          error: () => { this.error.set(true); done(); },
        });
    }
    if (pending === 0) {
      this.loading.set(false);
    }
  }
}
