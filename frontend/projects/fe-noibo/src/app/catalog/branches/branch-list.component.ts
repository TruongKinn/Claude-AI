import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  HasPermissionDirective,
  TopbarComponent,
  XnkIconButtonComponent,
  XnkPageSizeComponent,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { BranchItem } from '../../master-data/models';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;

/** Đường dẫn sửa chi nhánh. Không có id thì trả về đường dẫn gốc để không bao giờ gửi id rỗng. */
export function toBranchRoute(id: string | undefined): string[] {
  return id ? ['/branches', id] : ['/branches'];
}

/**
 * Danh sách chi nhánh (GET /branches, phân trang theo số trang, bắt đầu từ 0), cần partner:read.
 * Nút thêm và sửa chỉ hiện khi có branch:manage (theo permissions.md hiện chỉ QUAN_TRI). Backend vẫn thực thi quyền.
 */
@Component({
  selector: 'xnk-branch-list-page',
  imports: [NzTableModule, NzButtonModule, 
    XnkPageSizeComponent,
    TopbarComponent,
    RouterLink,
    HasPermissionDirective,
    XnkIconButtonComponent,
  ],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Danh mục'), i18n.t('Chi nhánh')]">
      <div xnkActions>
        <a nz-button nzType="primary"
          *xnkHasPermission="'branch:manage'"
         
          routerLink="/branches/new"
          i18n
          >{{ i18n.t('Thêm chi nhánh') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Chi nhánh') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t(
          'Chi nhánh bạn được phép làm việc. Bộ lọc chi nhánh trên thanh bên chỉ thu hẹp thêm.'
        )
      }}
    </p>

    @if (error()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được danh sách chi nhánh. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Mã') }}</th>
            <th scope="col" i18n>{{ i18n.t('Tên chi nhánh') }}</th>
            <th scope="col" i18n>{{ i18n.t('Múi giờ') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col">
              <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (b of rows(); track b.id ?? b.code) {
            <tr>
              <td>{{ b.code }}</td>
              <td>{{ b.name }}</td>
              <td>{{ b.timezone }}</td>
              <td>
                <span
                  class="xnk-status"
                  [class]="
                    'xnk-status xnk-status--' + (b.status === 'INACTIVE' ? 'cancelled' : 'approved')
                  "
                  >{{ b.status === 'INACTIVE' ? inactiveLabel : activeLabel }}</span
                >
              </td>
              <td class="actions">
                @if (b.id) {
                  <a
                    *xnkHasPermission="'branch:manage'"
                    xnkIconBtn="edit"
                    [label]="i18n.t('Sửa chi nhánh')"
                    [routerLink]="toBranchRoute(b.id)"
                    [state]="{ branch: b }"
                  ></a>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="5" class="state" i18n>
                  {{ i18n.t('Không có chi nhánh nào trong phạm vi của bạn.') }}
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <span class="muted">{{ pageLabel() }}</span>
      <button nz-button nzType="default" type="button" [disabled]="page() === 0 || loading()" (click)="go(page() - 1)" i18n>
        {{ i18n.t('Trước') }}
      </button>
      <button nz-button nzType="default" type="button" [disabled]="!hasNext() || loading()" (click)="go(page() + 1)" i18n>
        Sau
      </button>
    </div>
  `,
})
export class BranchListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(MASTER_DATA_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeLabel = xnkT('Đang hoạt động');
  readonly inactiveLabel = xnkT('Ngừng hoạt động');

  readonly rows = signal<BranchItem[]>([]);
  readonly page = signal(0);
  readonly pageSize = signal(PAGE_SIZE);
  readonly totalItems = signal(0);
  readonly loading = signal(false);
  readonly error = signal(false);

  readonly toBranchRoute = toBranchRoute;

  ngOnInit(): void {
    this.load();
  }

  hasNext(): boolean {
    return (this.page() + 1) * this.pageSize() < this.totalItems();
  }

  pageLabel(): string {
    const pages = Math.max(1, Math.ceil(this.totalItems() / this.pageSize()));
    return `${xnkT('Trang')} ${this.page() + 1}/${pages}`;
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.go(0);
  }

  go(page: number): void {
    if (page < 0) {
      return;
    }
    this.page.set(page);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listBranches(this.page(), this.pageSize())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.rows.set(res.items);
          this.totalItems.set(res.totalItems);
          this.loading.set(false);
        },
        error: () => {
          this.rows.set([]);
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
