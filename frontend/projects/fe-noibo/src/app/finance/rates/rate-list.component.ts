import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FilterBarComponent, FilterDef, FilterValues, HasPermissionDirective, TopbarComponent, XnkPageSizeComponent } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { todayInVietnam } from '../../trade/trade.logic';
import { FINANCE_API } from '../finance.api';
import type { ExchangeRateItem } from '../finance.models';
import { isCarryOverRate, isRateStale } from './rate.logic';

const PAGE_SIZE = 20;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

/** Đổi bộ lọc chuỗi sang tham số phân trang theo số trang của API (rateDateFrom và rateDateTo). */
export function toRateFilters(values: FilterValues): { currency?: string; rateDateFrom?: string; rateDateTo?: string } {
  const currency = CURRENCY_PATTERN.test(values['currency'] ?? '') ? values['currency'] : undefined;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(values['rateDateFrom'] ?? '') ? values['rateDateFrom'] : undefined;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(values['rateDateTo'] ?? '') ? values['rateDateTo'] : undefined;
  return { currency, rateDateFrom: from, rateDateTo: to };
}

/**
 * Tỷ giá theo ngày (finance:view). Tỷ giá mang sang được đánh dấu; tỷ giá mới nhất quá hạn được cảnh báo.
 * Nhập tay và nhập CSV cần rate:manage.
 */
@Component({
  selector: 'xnk-rate-list-page',
  imports: [XnkPageSizeComponent, RouterLink, FilterBarComponent, HasPermissionDirective, TopbarComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
      .notice {
        border: 1px solid var(--xnk-status-pending-fg);
        background: var(--xnk-status-pending-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .carry {
        color: var(--xnk-status-pending-fg);
        font-weight: 500;
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="['Danh mục', 'Tỷ giá']">
      <div xnkActions class="bar" style="display: flex; gap: 8px">
        <a *xnkHasPermission="'rate:manage'" class="ghost-btn" routerLink="/ty-gia/nhap-csv" i18n>Nhập CSV</a>
        <a *xnkHasPermission="'rate:manage'" class="primary-btn" routerLink="/ty-gia/moi" i18n>Nhập tỷ giá</a>
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>Tỷ giá</h1>
    <p class="sub" i18n>Tỷ giá quy về VND theo ngày. Giao dịch quy đổi theo tỷ giá đúng ngày của giao dịch.</p>

    @if (stale()) {
      <div class="notice" role="status" i18n>Tỷ giá mới nhất đã quá hạn cập nhật. Nhập tỷ giá của hôm nay trước khi ghi nhận giao dịch.</div>
    }

    <div class="toolbar">
      <xnk-filter-bar [filters]="filters" (filtersChange)="onFilters($event)" />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>Không tải được tỷ giá. Thử lại sau.</p>
    }

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col" i18n>Ngày</th>
            <th scope="col" i18n>Đồng tiền</th>
            <th scope="col" class="num" i18n>Tỷ giá quy về VND</th>
            <th scope="col" i18n>Nguồn</th>
            <th scope="col" i18n>Nhập tay</th>
            <th scope="col" i18n>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.id) {
            <tr>
              <td class="xnk-num">{{ dateText(r.rateDate) }}</td>
              <td class="mono">{{ r.currency }}</td>
              <td class="num xnk-num">{{ money(r.rateToBase) }}</td>
              <td>{{ r.source }}</td>
              <td>{{ r.isManual ? yes : no }}</td>
              <td>
                @if (carry(r)) {
                  <span class="carry" i18n>Mang sang từ ngày trước vì nguồn lỗi</span>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr><td colspan="6" class="state" i18n>Chưa có tỷ giá trong khoảng lọc.</td></tr>
            }
          }
        </tbody>
      </table>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button type="button" [disabled]="page() === 0 || loading()" (click)="go(page() - 1)" i18n>Trước</button>
      <span class="muted xnk-num" style="align-self: center">{{ page() + 1 }} / {{ pageCount() }}</span>
      <button type="button" [disabled]="page() + 1 >= pageCount() || loading()" (click)="go(page() + 1)" i18n>Sau</button>
    </div>
  `,
})
export class RateListComponent implements OnInit {
  private readonly api = inject(FINANCE_API);

  readonly rows = signal<ExchangeRateItem[]>([]);
  readonly page = signal(0);
  readonly pageSize = signal(PAGE_SIZE);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal(false);
  private filterValues: { currency?: string; rateDateFrom?: string; rateDateTo?: string } = {};

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  readonly yes = $localize`Có`;
  readonly no = $localize`Không`;
  readonly stale = computed(() => this.isStale());

  readonly filters: FilterDef[] = [
    { key: 'currency', label: $localize`Đồng tiền (ví dụ USD)`, type: 'text' },
    { key: 'rateDateFrom', label: $localize`Từ ngày (YYYY-MM-DD)`, type: 'text' },
    { key: 'rateDateTo', label: $localize`Đến ngày (YYYY-MM-DD)`, type: 'text' },
  ];

  ngOnInit(): void {
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.filterValues = toRateFilters(values);
    this.page.set(0);
    this.load();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.go(0);
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  dateText(value: string): string {
    return formatDate(value);
  }

  money(value: string): string {
    return formatMoney(value);
  }

  carry(rate: ExchangeRateItem): boolean {
    return isCarryOverRate(rate);
  }

  /** Tỷ giá mới nhất của trang đầu (sắp giảm dần theo ngày) đã quá hạn so với hôm nay. */
  private isStale(): boolean {
    const first = this.rows()[0];
    if (this.page() !== 0 || first === undefined) {
      return false;
    }
    return isRateStale(first.rateDate, todayInVietnam());
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api.listExchangeRates({ ...this.filterValues, page: this.page(), size: this.pageSize() }).subscribe({
      next: (res) => {
        this.rows.set(res.items);
        this.total.set(res.totalItems);
        this.loading.set(false);
      },
      error: () => {
        this.rows.set([]);
        this.total.set(0);
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
