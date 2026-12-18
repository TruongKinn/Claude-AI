import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FilterBarComponent, FilterDef, FilterValues, HasPermissionDirective, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent } from 'shared-ui';
import { MASTER_DATA_API, PartnerQuery } from '../../master-data/master-data.api';
import { CursorPager } from '../../shared/cursor-pager';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { PartnerItem } from '../../master-data/models';

const PAGE_SIZE = 20;

/** Đổi bộ lọc chuỗi sang tham số của API. Quốc gia là mã ISO 3166-1 alpha-2, viết hoa. */
export function toPartnerQuery(values: FilterValues): PartnerQuery {
  const rawType = values['type'];
  const type = rawType === 'SUPPLIER' || rawType === 'CUSTOMER' || rawType === 'BOTH' ? rawType : undefined;
  const country = values['country']?.trim().toUpperCase() || undefined;
  const q = values['q']?.trim() || undefined;
  return { type, country, q };
}

/**
 * Danh sách đối tác (partner:read). taxNo và bankAccount hiển thị đúng giá trị API trả về (đã che với người không có partner:manage).
 * Không bao giờ cố tái tạo giá trị gốc ở phía giao diện.
 */
@Component({
  selector: 'xnk-partner-list-page',
  imports: [XnkIconButtonComponent, XnkPageSizeComponent, RouterLink, TopbarComponent, FilterBarComponent, HasPermissionDirective],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="['Danh mục', 'Đối tác']">
      <div xnkActions>
        <a *xnkHasPermission="'partner:manage'" class="primary-btn" routerLink="/doi-tac/moi" i18n>Thêm đối tác</a>
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>Đối tác</h1>
    <p class="sub" i18n>Nhà cung cấp và khách hàng. Số thuế và tài khoản ngân hàng được che theo quyền.</p>

    <div class="toolbar">
      <xnk-filter-bar [filters]="filters" (filtersChange)="onFilters($event)" />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>Không tải được danh sách đối tác. Thử lại sau.</p>
    }

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col" i18n>Mã</th>
            <th scope="col" i18n>Tên</th>
            <th scope="col" i18n>Quốc gia</th>
            <th scope="col" i18n>Loại</th>
            <th scope="col" i18n>Trạng thái</th>
            <th scope="col" i18n>Mã số thuế</th>
            <th scope="col" i18n>Tài khoản ngân hàng</th>
            <th scope="col"><span class="muted" i18n>Thao tác</span></th>
          </tr>
        </thead>
        <tbody>
          @for (p of rows(); track p.id) {
            <tr>
              <td class="mono">{{ p.code }}</td>
              <td>{{ p.name }}</td>
              <td>{{ p.country }}</td>
              <td>{{ typeLabel(p.type) }}</td>
              <td>
                <span class="xnk-status" [class]="'xnk-status xnk-status--' + statusTone(p.status)">{{ statusLabel(p.status) }}</span>
              </td>
              <td class="mono">{{ p.taxNo || '—' }}</td>
              <td class="mono">{{ p.bankAccount || '—' }}</td>
              <td class="actions"><a xnkIconBtn="edit" label="Sửa đối tác" [routerLink]="['/doi-tac', p.id]"></a></td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr><td colspan="8" class="state" i18n>Không có đối tác phù hợp.</td></tr>
            }
          }
        </tbody>
      </table>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button type="button" [disabled]="!canPrevious() || loading()" (click)="previous()" i18n>Trước</button>
      <button type="button" [disabled]="!nextCursor() || loading()" (click)="next()" i18n>Sau</button>
    </div>
  `,
})
export class PartnerListComponent implements OnInit {
  private readonly api = inject(MASTER_DATA_API);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pager = new CursorPager();
  readonly pageSize = signal(PAGE_SIZE);

  readonly filters: FilterDef[] = [
    { key: 'q', label: $localize`Tìm theo mã hoặc tên`, type: 'text' },
    {
      key: 'type',
      label: $localize`Loại`,
      type: 'select',
      options: [
        { label: $localize`Nhà cung cấp`, value: 'SUPPLIER' },
        { label: $localize`Khách hàng`, value: 'CUSTOMER' },
        { label: $localize`Cả hai`, value: 'BOTH' },
      ],
    },
    { key: 'country', label: $localize`Quốc gia (ISO)`, type: 'text' },
  ];

  readonly rows = signal<PartnerItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canPrevious = signal(false);

  private query: PartnerQuery = {};

  ngOnInit(): void {
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.query = toPartnerQuery(values);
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

  typeLabel(type: string): string {
    switch (type) {
      case 'SUPPLIER':
        return $localize`Nhà cung cấp`;
      case 'CUSTOMER':
        return $localize`Khách hàng`;
      default:
        return $localize`Cả hai`;
    }
  }

  statusLabel(status: string): string {
    switch (status) {
      case 'INACTIVE':
        return $localize`Ngừng hoạt động`;
      case 'ANONYMIZED':
        return $localize`Đã ẩn dữ liệu`;
      default:
        return $localize`Đang hoạt động`;
    }
  }

  statusTone(status: string): 'approved' | 'cancelled' {
    return status === 'ACTIVE' ? 'approved' : 'cancelled';
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listPartners({ ...this.query, cursor: this.pager.cursor ?? undefined, limit: this.pageSize() })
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
