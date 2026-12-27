import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  FilterBarComponent,
  FilterDef,
  FilterValues,
  HasPermissionDirective,
  TopbarComponent,
  XnkPageSizeComponent,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { todayInVietnam } from '../../trade/trade.logic';
import { FINANCE_API } from '../finance.api';
import type { ExchangeRateItem } from '../finance.models';
import { isCarryOverRate, isRateStale } from './rate.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

/** Đổi bộ lọc chuỗi sang tham số phân trang theo số trang của API (rateDateFrom và rateDateTo). */
export function toRateFilters(values: FilterValues): {
  currency?: string;
  rateDateFrom?: string;
  rateDateTo?: string;
} {
  const currency = CURRENCY_PATTERN.test(values['currency'] ?? '') ? values['currency'] : undefined;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(values['rateDateFrom'] ?? '')
    ? values['rateDateFrom']
    : undefined;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(values['rateDateTo'] ?? '')
    ? values['rateDateTo']
    : undefined;
  return { currency, rateDateFrom: from, rateDateTo: to };
}

/**
 * Tỷ giá theo ngày (finance:view). Tỷ giá mang sang được đánh dấu; tỷ giá mới nhất quá hạn được cảnh báo.
 * Nhập tay và nhập CSV cần rate:manage.
 */
@Component({
  selector: 'xnk-rate-list-page',
  imports: [
    NzTableModule,
    NzButtonModule,
    XnkPageSizeComponent,
    RouterLink,
    FilterBarComponent,
    HasPermissionDirective,
    TopbarComponent,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      .carry {
        color: var(--xnk-status-pending-fg);
        font-weight: 500;
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Danh mục'), i18n.t('Tỷ giá')]">
      <div xnkActions class="bar" style="display: flex; gap: 8px">
        <a
          nz-button
          nzType="default"
          *xnkHasPermission="'rate:manage'"
          routerLink="/exchange-rates/import-csv"
          i18n
          >{{ i18n.t('Nhập CSV') }}</a
        >
        <a
          nz-button
          nzType="primary"
          *xnkHasPermission="'rate:manage'"
          routerLink="/exchange-rates/new"
          i18n
          >{{ i18n.t('Nhập tỷ giá') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Tỷ giá') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t(
          'Tỷ giá quy về VND theo ngày. Giao dịch quy đổi theo tỷ giá đúng ngày của giao dịch.'
        )
      }}
    </p>

    <div class="toolbar">
      <xnk-filter-bar [filters]="filters" (filtersChange)="onFilters($event)" />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được tỷ giá. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Ngày') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đồng tiền') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Tỷ giá quy về VND') }}</th>
            <th scope="col" i18n>{{ i18n.t('Nguồn') }}</th>
            <th scope="col" i18n>{{ i18n.t('Nhập tay') }}</th>
            <th scope="col" i18n>{{ i18n.t('Ghi chú') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.id) {
            <tr>
              <td class="xnk-num">{{ dateText(r.rateDate) }}</td>
              <td>{{ r.currency }}</td>
              <td class="num xnk-num">{{ money(r.rateToBase) }}</td>
              <td>{{ r.source }}</td>
              <td>{{ r.isManual ? yes : no }}</td>
              <td>
                @if (carry(r)) {
                  <span class="carry" i18n>{{
                    i18n.t('Mang sang từ ngày trước vì nguồn lỗi')
                  }}</span>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="6" class="state" i18n>
                  {{ i18n.t('Chưa có tỷ giá trong khoảng lọc.') }}
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button
        nz-button
        nzType="default"
        type="button"
        [disabled]="page() === 0 || loading()"
        (click)="go(page() - 1)"
        i18n
      >
        {{ i18n.t('Trước') }}
      </button>
      <span class="muted xnk-num" style="align-self: center"
        >{{ page() + 1 }} / {{ pageCount() }}</span
      >
      <button
        nz-button
        nzType="default"
        type="button"
        [disabled]="page() + 1 >= pageCount() || loading()"
        (click)="go(page() + 1)"
        i18n
      >
        Sau
      </button>
    </div>
  `,
})
export class RateListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);
  private readonly notification = inject(NzNotificationService);
  /** Ngày tỷ giá đã báo quá hạn, để không báo lặp khi tải lại cùng dữ liệu. */
  private announcedStaleDate: string | null = null;

  readonly rows = signal<ExchangeRateItem[]>([]);
  readonly page = signal(0);
  readonly pageSize = signal(PAGE_SIZE);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly error = signal(false);
  private filterValues: { currency?: string; rateDateFrom?: string; rateDateTo?: string } = {};

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  readonly yes = xnkT('Có');
  readonly no = xnkT('Không');
  readonly stale = computed(() => this.isStale());

  readonly filters: FilterDef[] = [
    { key: 'currency', label: xnkT('Đồng tiền (ví dụ USD)'), type: 'text' },
    { key: 'rateDateFrom', label: xnkT('Từ ngày (YYYY-MM-DD)'), type: 'text' },
    { key: 'rateDateTo', label: xnkT('Đến ngày (YYYY-MM-DD)'), type: 'text' },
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

  /** Cảnh báo tỷ giá quá hạn bằng thông báo góc màn hình; chỉ báo lại khi ngày tỷ giá mới nhất đổi. */
  private announceStale(): void {
    if (!this.stale()) {
      this.announcedStaleDate = null;
      return;
    }
    const date = this.rows()[0]?.rateDate ?? '';
    if (date === this.announcedStaleDate) {
      return;
    }
    this.announcedStaleDate = date;
    this.notification.create(
      'warning',
      xnkT('Tỷ giá'),
      xnkT(
        'Tỷ giá mới nhất đã quá hạn cập nhật. Nhập tỷ giá của hôm nay trước khi ghi nhận giao dịch.',
      ),
      { nzDuration: 0 },
    );
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listExchangeRates({ ...this.filterValues, page: this.page(), size: this.pageSize() })
      .subscribe({
        next: (res) => {
          this.rows.set(res.items);
          this.total.set(res.totalItems);
          this.loading.set(false);
          this.announceStale();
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
