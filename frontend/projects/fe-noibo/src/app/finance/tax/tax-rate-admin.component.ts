import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccessContextStore, FilterBarComponent, FilterDef, FilterValues, TopbarComponent, xnkT, XnkI18n } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { formatDate } from '../../trade/trade-labels';
import { FINANCE_API } from '../finance.api';
import type { TaxRateItem, TaxType } from '../finance.models';
import { taxTypeLabel } from '../finance-labels';
import { formatRatePercent } from './tax.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;
const TAX_TYPES: readonly TaxType[] = ['IMPORT_DUTY', 'VAT'];

/** Đổi bộ lọc chuỗi sang tham số của master-service. */
export function toTaxRateFilters(values: FilterValues): { hsCode?: string; taxType?: TaxType } {
  return {
    hsCode: values['hsCode']?.trim() || undefined,
    taxType: TAX_TYPES.find((t) => t === values['taxType']),
  };
}

/**
 * Biểu thuế theo mã HS và ngày hiệu lực (tax:read; thêm biểu cần tax:manage).
 * Khoảng ngày của cùng mã HS và loại thuế không được chồng lấn; màn hình kiểm trước, backend chặn lại (TAX_RATE_OVERLAP).
 */
@Component({
  selector: 'xnk-tax-rate-admin-page',
  imports: [NzTableModule, NzButtonModule, RouterLink, FilterBarComponent, TopbarComponent],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Danh mục'), i18n.t('Mã HS và biểu thuế')]">
      <div xnkActions>
        @if (canManage()) {
          <a nz-button nzType="primary" routerLink="/hs-codes/new" i18n>{{ i18n.t('Thêm biểu thuế') }}</a>
        }
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Mã HS và biểu thuế') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Thuế suất có ngày hiệu lực. Đơn được tính theo biểu có hiệu lực vào ngày tính thuế.') }}</p>

    <div class="toolbar">
      <xnk-filter-bar [filters]="filters" (filtersChange)="onFilters($event)" />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được biểu thuế. Thử lại sau.') }}</p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Mã HS') }}</th>
            <th scope="col" i18n>{{ i18n.t('Loại thuế') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Thuế suất') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hiệu lực từ') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hiệu lực đến') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.id ?? r.hsCode + r.taxType + r.effectiveFrom) {
            <tr>
              <td>{{ r.hsCode }}</td>
              <td>{{ taxText(r.taxType) }}</td>
              <td class="num xnk-num">{{ percent(r.rate) }}</td>
              <td class="xnk-num">{{ dateText(r.effectiveFrom) }}</td>
              <td class="xnk-num">{{ r.effectiveTo ? dateText(r.effectiveTo) : i18n.t('Không thời hạn') }}</td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr><td colspan="5" class="state" i18n>{{ i18n.t('Chưa có biểu thuế phù hợp.') }}</td></tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <div class="pager">
      <button nz-button nzType="default" type="button" [disabled]="page() === 0 || loading()" (click)="go(page() - 1)" i18n>{{ i18n.t('Trước') }}</button>
      <button nz-button nzType="default" type="button" [disabled]="(page() + 1) * PAGE >= total() || loading()"  (click)="go(page() + 1)" i18n>Sau</button>
    </div>
  `,
})
export class TaxRateAdminComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);
  private readonly access = inject(AccessContextStore);

  readonly PAGE = PAGE_SIZE;
  readonly taxTypes = TAX_TYPES;
  readonly rows = signal<TaxRateItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(0);
  readonly loading = signal(false);
  readonly error = signal(false);
  private filterValues: { hsCode?: string; taxType?: TaxType } = {};

  readonly canManage = () => this.access.user()?.permissions.includes('tax:manage') ?? false;

  readonly filters: FilterDef[] = [
    { key: 'hsCode', label: xnkT('Mã HS (tiền tố)'), type: 'text' },
    {
      key: 'taxType',
      label: xnkT('Loại thuế'),
      type: 'select',
      options: TAX_TYPES.map((t) => ({ label: taxTypeLabel(t), value: t })),
    },
  ];

  ngOnInit(): void {
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.filterValues = toTaxRateFilters(values);
    this.page.set(0);
    this.load();
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  taxText(type: TaxType): string {
    return taxTypeLabel(type);
  }

  percent(rate: string): string {
    return formatRatePercent(rate);
  }

  dateText(value: string): string {
    return formatDate(value);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api.listTaxRates({ ...this.filterValues, page: this.page(), size: PAGE_SIZE }).subscribe({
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
