import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FilterBarComponent,
  FilterDef,
  FilterValues,
  HasPermissionDirective,
  TopbarComponent,
  XnkIconButtonComponent,
  XnkPageSizeComponent,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { MASTER_DATA_API, PartnerQuery } from '../../master-data/master-data.api';
import { CursorPager } from '../../shared/cursor-pager';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { PartnerItem } from '../../master-data/models';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { PartnerFormComponent, type PartnerFormModalData } from './partner-form.component';

const PAGE_SIZE = 20;

/** Đổi bộ lọc chuỗi sang tham số của API. Quốc gia là mã ISO 3166-1 alpha-2, viết hoa. */
export function toPartnerQuery(values: FilterValues): PartnerQuery {
  const rawType = values['type'];
  const type =
    rawType === 'SUPPLIER' || rawType === 'CUSTOMER' || rawType === 'BOTH' ? rawType : undefined;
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
  imports: [
    NzTableModule,
    NzButtonModule,
    XnkIconButtonComponent,
    XnkPageSizeComponent,
    TopbarComponent,
    FilterBarComponent,
    HasPermissionDirective,
  ],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Danh mục'), i18n.t('Đối tác')]">
      <div xnkActions>
        <button
          nz-button
          nzType="primary"
          type="button"
          *xnkHasPermission="'partner:manage'"
          (click)="openForm()"
          i18n
        >
          {{ i18n.t('Thêm đối tác') }}
        </button>
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Đối tác') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t('Nhà cung cấp và khách hàng. Số thuế và tài khoản ngân hàng được che theo quyền.')
      }}
    </p>

    <div class="toolbar">
      <xnk-filter-bar [filters]="filters" (filtersChange)="onFilters($event)" />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được danh sách đối tác. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table
        nzSize="small"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
        [nzTemplateMode]="true"
      >
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Mã') }}</th>
            <th scope="col" i18n>{{ i18n.t('Tên') }}</th>
            <th scope="col" i18n>{{ i18n.t('Quốc gia') }}</th>
            <th scope="col" i18n>{{ i18n.t('Loại') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col" i18n>{{ i18n.t('Mã số thuế') }}</th>
            <th scope="col" i18n>{{ i18n.t('Tài khoản ngân hàng') }}</th>
            <th scope="col">
              <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (p of rows(); track p.id) {
            <tr>
              <td>{{ p.code }}</td>
              <td>{{ p.name }}</td>
              <td>{{ p.country }}</td>
              <td>{{ typeLabel(p.type) }}</td>
              <td>
                <span
                  class="xnk-status"
                  [class]="'xnk-status xnk-status--' + statusTone(p.status)"
                  >{{ statusLabel(p.status) }}</span
                >
              </td>
              <td>{{ p.taxNo || '—' }}</td>
              <td>{{ p.bankAccount || '—' }}</td>
              <td class="actions">
                <a xnkIconBtn="edit" [label]="i18n.t('Sửa đối tác')" (click)="openForm(p.id)"></a>
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="8" class="state" i18n>{{ i18n.t('Không có đối tác phù hợp.') }}</td>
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
        [disabled]="!canPrevious() || loading()"
        (click)="previous()"
        i18n
      >
        {{ i18n.t('Trước') }}
      </button>
      <button
        nz-button
        nzType="default"
        type="button"
        [disabled]="!nextCursor() || loading()"
        (click)="next()"
        i18n
      >
        Sau
      </button>
    </div>
  `,
})
export class PartnerListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(MASTER_DATA_API);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pager = new CursorPager();
  readonly pageSize = signal(PAGE_SIZE);
  private readonly modal = inject(NzModalService);

  /** Mở form tạo mới (không có id) hoặc sửa trong popup, tải lại danh sách khi lưu xong. */
  openForm(id?: string): void {
    const data: PartnerFormModalData = id ? { id } : {};
    this.modal
      .create({
        nzContent: PartnerFormComponent,
        nzData: data,
        nzFooter: null,
        nzWidth: 760,
        nzMaskClosable: false,
        nzClosable: true,
      })
      .afterClose.subscribe((saved?: boolean) => {
        if (saved) {
          this.pager.reset();
          this.load();
        }
      });
  }

  readonly filters: FilterDef[] = [
    { key: 'q', label: xnkT('Tìm theo mã hoặc tên'), type: 'text' },
    {
      key: 'type',
      label: xnkT('Loại'),
      type: 'select',
      options: [
        { label: xnkT('Nhà cung cấp'), value: 'SUPPLIER' },
        { label: xnkT('Khách hàng'), value: 'CUSTOMER' },
        { label: xnkT('Cả hai'), value: 'BOTH' },
      ],
    },
    { key: 'country', label: xnkT('Quốc gia (ISO)'), type: 'text' },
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
        return xnkT('Nhà cung cấp');
      case 'CUSTOMER':
        return xnkT('Khách hàng');
      default:
        return xnkT('Cả hai');
    }
  }

  statusLabel(status: string): string {
    switch (status) {
      case 'INACTIVE':
        return xnkT('Ngừng hoạt động');
      case 'ANONYMIZED':
        return xnkT('Đã ẩn dữ liệu');
      default:
        return xnkT('Đang hoạt động');
    }
  }

  statusTone(status: string): 'approved' | 'cancelled' {
    return status === 'ACTIVE' ? 'approved' : 'cancelled';
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listPartners({
        ...this.query,
        cursor: this.pager.cursor ?? undefined,
        limit: this.pageSize(),
      })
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
