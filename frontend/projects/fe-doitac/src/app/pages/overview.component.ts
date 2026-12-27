import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TradeService } from 'api-client';
import { AccessContextStore, TopbarComponent, XnkIconButtonComponent, XnkI18n } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { PARTNER_PERMISSIONS, isOwnedByPartner } from '../access/partner-access';
import { canContinueDocument, isReturnedToPartner } from '../documents/partner-document.logic';
import { isAwaitingConfirmation } from '../orders/order-confirmation.logic';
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
    .title { margin: 20px 0 var(--xnk-space-1); font-size: var(--xnk-text-xl); font-weight: 600; }
    .sub { margin: 0 0 var(--xnk-space-6); color: var(--xnk-text-muted); }
    .stats { padding-top: 4px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--xnk-space-4); margin-bottom: var(--xnk-space-6); }
    .stat { display: block; padding: 16px 20px; background: var(--xnk-paper); border: 1px solid var(--xnk-rule); border-radius: 8px; color: var(--xnk-text); text-decoration: none; }
    a.stat:hover { background: var(--xnk-hover); }
    .stat__label { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    .stat__value { margin-top: 6px; font-size: 28px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .stat__value--money { font-size: 20px; line-height: 40px; }
    .stat__hint { margin-top: 2px; color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    .attention { margin-bottom: var(--xnk-space-6); padding: 14px 16px; border: 1px solid var(--xnk-status-pending-fg); border-radius: 8px; background: var(--xnk-paper); }
    .attention h2 { margin: 0 0 6px; font-size: var(--xnk-text-base); font-weight: 600; }
    .attention ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
    .attention li { display: flex; flex-wrap: wrap; gap: 4px 12px; }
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
    <xnk-topbar [breadcrumb]="[i18n.t('Tài khoản của tôi'), i18n.t('Tổng quan')]" />

    <h1 class="title">{{ i18n.t('Xin chào') }}{{ greetingName() }}</h1>
    <p class="sub">{{ i18n.t('Theo dõi đơn hàng của công ty bạn và tải các chứng từ đã được duyệt.') }}</p>

    @if (error()) {
      <p class="error" role="alert">{{ i18n.t('Không tải được một phần số liệu. Vui lòng tải lại trang.') }}</p>
    }

    @if (ordersToConfirm().length > 0 || documentsToFix().length > 0) {
      <section class="attention" aria-labelledby="attention-title">
        <h2 id="attention-title">{{ i18n.t('Cần bạn xử lý') }}</h2>
        <ul>
          @if (ordersToConfirm().length > 0) {
            <li>
              <span>{{ i18n.t('Đơn hàng chờ bạn xác nhận: {count}', { count: ordersToConfirm().length }) }}</span>
              @for (o of ordersToConfirm().slice(0, recent); track o.id) {
                <a [routerLink]="['/orders', o.id]">{{ o.no }}</a>
              }
            </li>
          }
          @if (documentsToFix().length > 0) {
            <li>
              <span>{{ i18n.t('Chứng từ bị từ chối cần nộp lại: {count}', { count: documentsToFix().length }) }}</span>
              @for (d of documentsToFix().slice(0, recent); track d.id) {
                <a [routerLink]="['/documents', d.id, 'upload']">{{ d.no }}</a>
              }
            </li>
          }
        </ul>
      </section>
    }

    <div class="stats">
      @if (canReadOrders()) {
        <a class="stat" routerLink="/orders">
          <div class="stat__label">{{ i18n.t('Tổng số đơn hàng') }}</div>
          <div class="stat__value">{{ orders().length }}</div>
          <div class="stat__hint">{{ completedCount() }} {{ i18n.t('đơn đã hoàn tất') }}</div>
        </a>
        <a class="stat" routerLink="/orders">
          <div class="stat__label">{{ i18n.t('Đơn đang xử lý') }}</div>
          <div class="stat__value">{{ activeCount() }}</div>
          <div class="stat__hint">{{ i18n.t('Chờ duyệt, đã duyệt hoặc đang thực hiện') }}</div>
        </a>
        <div class="stat">
          <div class="stat__label">{{ i18n.t('Tổng giá trị đơn') }}</div>
          <div class="stat__value stat__value--money">{{ totalValue() }}</div>
          <div class="stat__hint">{{ i18n.t('Không tính đơn đã hủy hoặc bị từ chối') }}</div>
        </div>
      }
      @if (canReadDocuments()) {
        <a class="stat" routerLink="/documents">
          <div class="stat__label">{{ i18n.t('Chứng từ') }}</div>
          <div class="stat__value">{{ documents().length }}</div>
          <div class="stat__hint">{{ readyFiles() }} {{ i18n.t('tệp sẵn sàng tải xuống') }}</div>
        </a>
      }
    </div>

    <div class="panels">
      @if (canReadOrders()) {
        <section class="panel" [attr.aria-label]="i18n.t('Đơn hàng gần đây')">
          <div class="panel__head"><h2>{{ i18n.t('Đơn hàng gần đây') }}</h2><a routerLink="/orders">{{ i18n.t('Xem tất cả') }}</a></div>
          <nz-table #ot [nzData]="recentOrders()" [nzFrontPagination]="false" [nzShowPagination]="false" [nzLoading]="loading()" nzSize="small" [nzNoResult]="noOrders">
            <thead><tr><th>{{ i18n.t('Số đơn') }}</th><th>{{ i18n.t('Hướng') }}</th><th class="num">{{ i18n.t('Tổng tiền') }}</th><th>{{ i18n.t('Trạng thái') }}</th><th></th></tr></thead>
            <tbody>
              @for (o of ot.data; track o.id) {
                <tr>
                  <td>{{ o.no }}</td>
                  <td>{{ direction(o.direction) }}</td>
                  <td class="num">{{ o.currency }} {{ money(o.totalAmount) }}</td>
                  <td><span class="xnk-status" [ngClass]="'xnk-status--' + orderTone(o.status)">{{ orderLabel(o.status) }}</span></td>
                  <td><a xnkIconBtn="eye" [label]="i18n.t('Xem chi tiết đơn hàng')" [routerLink]="['/orders', o.id]"></a></td>
                </tr>
              }
            </tbody>
          </nz-table>
          <ng-template #noOrders>
            <div class="empty"><strong>{{ i18n.t('Chưa có đơn hàng') }}</strong>{{ i18n.t('Đơn hàng chúng tôi tạo cho công ty bạn sẽ hiện ở đây.') }}</div>
          </ng-template>
        </section>
      }
      @if (canReadDocuments()) {
        <section class="panel" [attr.aria-label]="i18n.t('Chứng từ gần đây')">
          <div class="panel__head"><h2>{{ i18n.t('Chứng từ gần đây') }}</h2><a routerLink="/documents">{{ i18n.t('Xem tất cả') }}</a></div>
          <nz-table #dt [nzData]="recentDocuments()" [nzFrontPagination]="false" [nzShowPagination]="false" [nzLoading]="loading()" nzSize="small" [nzNoResult]="noDocs">
            <thead><tr><th>{{ i18n.t('Số chứng từ') }}</th><th>{{ i18n.t('Loại') }}</th><th>{{ i18n.t('Trạng thái') }}</th><th></th></tr></thead>
            <tbody>
              @for (d of dt.data; track d.id) {
                <tr>
                  <td>{{ d.no }}</td>
                  <td>{{ docType(d.type) }}</td>
                  <td><span class="xnk-status" [ngClass]="'xnk-status--' + docTone(d.status)">{{ docLabel(d.status) }}</span></td>
                  <td><a xnkIconBtn="download" [label]="i18n.t('Mở danh sách chứng từ để tải tệp')" routerLink="/documents"></a></td>
                </tr>
              }
            </tbody>
          </nz-table>
          <ng-template #noDocs>
            <div class="empty"><strong>{{ i18n.t('Chưa có chứng từ') }}</strong>{{ i18n.t('Hóa đơn, phiếu đóng gói, vận đơn... sẽ hiện ở đây sau khi được lập và duyệt.') }}</div>
          </ng-template>
        </section>
      }
    </div>
  `,
})
export class OverviewComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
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

  readonly recent = RECENT;
  /** Việc cần đối tác làm, tính từ dữ liệu đã tải và chỉ khi có quyền làm. */
  readonly ordersToConfirm = computed(() =>
    this.store.hasPermission(PARTNER_PERMISSIONS.orderConfirm) ? this.orders().filter(isAwaitingConfirmation) : [],
  );
  readonly documentsToFix = computed(() => {
    const permissions = this.store.user()?.permissions ?? [];
    return this.documents().filter((d) => isReturnedToPartner(d) && canContinueDocument(d, permissions));
  });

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
