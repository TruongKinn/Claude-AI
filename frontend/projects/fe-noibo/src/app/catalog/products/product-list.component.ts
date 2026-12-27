import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FilterBarComponent, FilterDef, FilterValues, HasPermissionDirective, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent, xnkT, XnkI18n } from 'shared-ui';
import { MASTER_DATA_API, ProductQuery } from '../../master-data/master-data.api';
import { CursorPager } from '../../shared/cursor-pager';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { ProductItem } from '../../master-data/models';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;

/** Đổi bộ lọc chuỗi sang tham số của API. */
export function toProductQuery(values: FilterValues): ProductQuery {
  return {
    q: values['q']?.trim() || undefined,
    hsCode: values['hsCode']?.trim() || undefined,
  };
}

/** Danh sách sản phẩm (product:read). Nút thêm chỉ hiện khi có product:manage. */
@Component({
  selector: 'xnk-product-list-page',
  imports: [NzTableModule, NzButtonModule, XnkIconButtonComponent, XnkPageSizeComponent, RouterLink, TopbarComponent, FilterBarComponent, HasPermissionDirective],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Danh mục'), i18n.t('Sản phẩm')]">
      <div xnkActions>
        <a nz-button nzType="primary" *xnkHasPermission="'product:manage'" routerLink="/products/new" i18n>{{ i18n.t('Thêm sản phẩm') }}</a>
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Sản phẩm') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Danh mục hàng hóa dùng cho hợp đồng và đơn hàng, gắn với mã HS.') }}</p>

    <div class="toolbar">
      <xnk-filter-bar [filters]="filters" (filtersChange)="onFilters($event)" />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được danh sách sản phẩm. Thử lại sau.') }}</p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Mã SKU') }}</th>
            <th scope="col" i18n>{{ i18n.t('Tên sản phẩm') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đơn vị') }}</th>
            <th scope="col" i18n>{{ i18n.t('Mã HS') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col"><span class="muted" i18n>{{ i18n.t('Thao tác') }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (p of rows(); track p.id) {
            <tr>
              <td>{{ p.sku }}</td>
              <td>{{ p.name }}</td>
              <td>{{ p.unit }}</td>
              <td>{{ p.hsCode }}</td>
              <td>
                <span class="xnk-status" [class]="'xnk-status xnk-status--' + (p.status === 'INACTIVE' ? 'cancelled' : 'approved')">{{ p.status === 'INACTIVE' ? inactiveLabel : activeLabel }}</span>
              </td>
              <td class="actions"><a xnkIconBtn="edit" [label]="i18n.t('Sửa sản phẩm')" [routerLink]="['/products', p.id]" [state]="{ product: p }"></a></td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr><td colspan="6" class="state" i18n>{{ i18n.t('Không có sản phẩm phù hợp.') }}</td></tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button nz-button nzType="default" type="button" [disabled]="!canPrevious() || loading()" (click)="previous()" i18n>{{ i18n.t('Trước') }}</button>
      <button nz-button nzType="default" type="button" [disabled]="!nextCursor() || loading()" (click)="next()" i18n>Sau</button>
    </div>
  `,
})
export class ProductListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(MASTER_DATA_API);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pager = new CursorPager();
  readonly pageSize = signal(PAGE_SIZE);

  readonly activeLabel = xnkT('Đang dùng');
  readonly inactiveLabel = xnkT('Ngừng dùng');
  readonly filters: FilterDef[] = [
    { key: 'q', label: xnkT('Tìm theo SKU hoặc tên'), type: 'text' },
    { key: 'hsCode', label: xnkT('Mã HS'), type: 'text' },
  ];

  readonly rows = signal<ProductItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canPrevious = signal(false);

  private query: ProductQuery = {};

  ngOnInit(): void {
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.query = toProductQuery(values);
    this.pager.reset();
    this.load();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.pager.reset();
    this.load();
  }

  next(): void {
    const cursor = this.nextCursor();
    if (cursor) {
      this.pager.next(cursor);
      this.load();
    }
  }

  previous(): void {
    this.pager.previous();
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listProducts({ ...this.query, cursor: this.pager.cursor ?? undefined, limit: this.pageSize() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.rows.set(page.items);
          this.nextCursor.set(page.nextCursor);
          this.canPrevious.set(this.pager.hasPrevious);
          this.loading.set(false);
        },
        error: () => {
          this.rows.set([]);
          this.nextCursor.set(null);
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
