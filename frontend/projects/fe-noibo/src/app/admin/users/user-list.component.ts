import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FilterBarComponent, FilterDef, FilterValues, HasPermissionDirective, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent, xnkT, XnkI18n } from 'shared-ui';
import { MASTER_DATA_API, UserQuery } from '../../master-data/master-data.api';
import { CursorPager } from '../../shared/cursor-pager';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { UserItem } from '../../master-data/models';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;

/** Đổi bộ lọc dạng chuỗi của thanh lọc sang tham số đúng kiểu của API. */
export function toUserQuery(values: FilterValues): UserQuery {
  const realm = values['realm'] === 'PARTNER' ? 'PARTNER' : values['realm'] === 'INTERNAL' ? 'INTERNAL' : undefined;
  const status = values['status'] === 'ACTIVE' ? 'ACTIVE' : values['status'] === 'DISABLED' ? 'DISABLED' : undefined;
  const q = values['q']?.trim() || undefined;
  return { realm, status, q };
}

/** Danh sách người dùng (user:read). Nút thêm chỉ hiện khi có user:manage. */
@Component({
  selector: 'xnk-user-list-page',
  imports: [NzTableModule, NzButtonModule, XnkIconButtonComponent, XnkPageSizeComponent, RouterLink, TopbarComponent, FilterBarComponent, HasPermissionDirective],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Quản trị'), i18n.t('Người dùng')]">
      <div xnkActions>
        <a nz-button nzType="primary" *xnkHasPermission="'user:manage'" routerLink="/users/new" i18n>{{ i18n.t('Thêm người dùng') }}</a>
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Người dùng') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Tài khoản nội bộ và đối tác, vai trò và phạm vi truy cập.') }}</p>

    <div class="toolbar">
      <xnk-filter-bar [filters]="filters" [applyLabel]="applyLabel" [resetLabel]="resetLabel" (filtersChange)="onFilters($event)" />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được danh sách người dùng. Thử lại sau.') }}</p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Họ tên') }}</th>
            <th scope="col" i18n>Email</th>
            <th scope="col" i18n>{{ i18n.t('Khu vực') }}</th>
            <th scope="col" i18n>{{ i18n.t('Vai trò') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col"><span class="muted" i18n>{{ i18n.t('Thao tác') }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (u of rows(); track u.id) {
            <tr>
              <td>{{ u.fullName || '—' }}</td>
              <td>{{ u.email }}</td>
              <td>{{ realmLabel(u.realm) }}</td>
              <td>{{ (u.roles ?? []).join(', ') || '—' }}</td>
              <td>
                <span class="xnk-status" [class]="'xnk-status xnk-status--' + statusTone(u.status)">{{ statusLabel(u.status) }}</span>
              </td>
              <td class="actions"><a xnkIconBtn="edit" [label]="i18n.t('Sửa người dùng')" [routerLink]="['/users', u.id]"></a></td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr><td colspan="6" class="state" i18n>{{ i18n.t('Không có người dùng phù hợp.') }}</td></tr>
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
export class UserListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(MASTER_DATA_API);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pager = new CursorPager();
  readonly pageSize = signal(PAGE_SIZE);

  readonly applyLabel = xnkT('Lọc');
  readonly resetLabel = xnkT('Xóa lọc');
  readonly filters: FilterDef[] = [
    { key: 'q', label: xnkT('Tìm theo tên hoặc email'), type: 'text' },
    {
      key: 'realm',
      label: xnkT('Khu vực'),
      type: 'select',
      options: [
        { label: xnkT('Nội bộ'), value: 'INTERNAL' },
        { label: xnkT('Đối tác'), value: 'PARTNER' },
      ],
    },
    {
      key: 'status',
      label: xnkT('Trạng thái'),
      type: 'select',
      options: [
        { label: xnkT('Đang hoạt động'), value: 'ACTIVE' },
        { label: xnkT('Đã khóa'), value: 'DISABLED' },
      ],
    },
  ];

  readonly rows = signal<UserItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canPrevious = signal(false);

  private query: UserQuery = {};

  ngOnInit(): void {
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.query = toUserQuery(values);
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

  realmLabel(realm: string): string {
    return realm === 'PARTNER' ? xnkT('Đối tác') : xnkT('Nội bộ');
  }

  statusLabel(status: string): string {
    return status === 'DISABLED' ? xnkT('Đã khóa') : xnkT('Đang hoạt động');
  }

  statusTone(status: string): 'approved' | 'cancelled' {
    return status === 'DISABLED' ? 'cancelled' : 'approved';
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listUsers({ ...this.query, cursor: this.pager.cursor ?? undefined, limit: this.pageSize() })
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
