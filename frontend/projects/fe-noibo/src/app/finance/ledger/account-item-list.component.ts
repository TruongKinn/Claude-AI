import { Component, OnInit, inject, signal } from '@angular/core';
import { NzModalService } from 'ng-zorro-antd/modal';
import {
  AccountItemDetailComponent,
  type AccountItemDetailModalData,
} from './account-item-detail.component';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
import { initialFiltersFrom } from '../../shared/query-filters';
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
import { CursorPager } from '../../shared/cursor-pager';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { FINANCE_API } from '../finance.api';
import { DueDateModalComponent } from './due-date-modal.component';
import { dueWaitingText, installmentText, isOpenItem } from './due-date.logic';
import type {
  AccountItem,
  AccountItemQuery,
  AccountItemStatus,
  AccountKind,
} from '../finance.models';
import {
  accountKindLabel,
  accountStatusLabel,
  accountStatusTone,
  type FinanceTone,
} from '../finance-labels';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;
const STATUSES: readonly AccountItemStatus[] = ['OPEN', 'PARTIAL', 'SETTLED', 'CANCELLED'];

/** Đổi bộ lọc chuỗi sang tham số API. */
export function toAccountItemQuery(values: FilterValues): AccountItemQuery {
  return {
    kind:
      values['kind'] === 'AR' || values['kind'] === 'AP'
        ? (values['kind'] as AccountKind)
        : undefined,
    status: STATUSES.find((s) => s === values['status']),
    currency: /^[A-Z]{3}$/.test(values['currency'] ?? '') ? values['currency'] : undefined,
    overdue: values['overdue'] === 'true' ? true : undefined,
  };
}

/** Công nợ phải thu (AR) và phải trả (AP) theo từng đồng tiền (finance:view). */
@Component({
  selector: 'xnk-account-item-list-page',
  imports: [
    NzTableModule,
    NzButtonModule,
    XnkIconButtonComponent,
    XnkPageSizeComponent,
    RouterLink,
    FilterBarComponent,
    HasPermissionDirective,
    TopbarComponent,
    DueDateModalComponent,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      .detail {
        display: block;
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-xs);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Quản lý'), i18n.t('Công nợ')]">
      <div xnkActions style="display: flex; gap: 8px">
        <a nz-button nzType="default" routerLink="/ledger/aging" i18n>{{ i18n.t('Tuổi nợ') }}</a>
        <a
          nz-button
          nzType="default"
          *xnkHasPermission="'payment:record'"
          routerLink="/ledger/reconciliation"
          i18n
          >{{ i18n.t('Đối soát') }}</a
        >
        <a
          nz-button
          nzType="primary"
          *xnkHasPermission="'payment:record'"
          routerLink="/ledger/payments"
          i18n
          >{{ i18n.t('Ghi thanh toán') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Công nợ') }}</h1>
    <p class="sub" i18n>
      {{ i18n.t('Số tiền theo đồng tiền gốc. Quy đổi VND theo tỷ giá đúng ngày của giao dịch.') }}
    </p>

    <div class="toolbar">
      <xnk-filter-bar
        [filters]="filters"
        [initial]="initialFilters"
        (filtersChange)="onFilters($event)"
      />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được công nợ. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Loại') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đồng tiền') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Số gốc') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Còn lại') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Quy đổi VND') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hạn') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col">
              <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (i of rows(); track i.id) {
            <tr>
              <td>
                {{ kindText(i.kind) }}
                @if (installment(i); as text) {
                  <span class="detail">{{ text }}</span>
                }
              </td>
              <td>{{ partners.name(i.partnerId) }}</td>
              <td>{{ i.currency }}</td>
              <td class="num xnk-num">{{ money(i.originalAmount) }}</td>
              <td class="num xnk-num">{{ money(i.outstandingAmount) }}</td>
              <td class="num xnk-num">{{ money(i.baseAmount) }}</td>
              <td>
                @if (waiting(i); as text) {
                  <span class="muted">{{ text }}</span>
                } @else {
                  <span class="xnk-num">{{ dateText(i.dueDate) }}</span>
                }
              </td>
              <td>
                <span class="xnk-status" [class]="'xnk-status xnk-status--' + tone(i.status)">{{
                  statusText(i.status)
                }}</span>
              </td>
              <td class="actions">
                <button
                  type="button"
                  xnkIconBtn="eye"
                  [label]="i18n.t('Xem công nợ')"
                  (click)="openDetail(i.id)"
                ></button>
                @if (isOpen(i)) {
                  <ng-container *xnkHasPermission="'payment:record'"
                    ><button
                      type="button"
                      xnkIconBtn="clock"
                      [label]="i18n.t('Đặt hạn thanh toán')"
                      (click)="dueDateItem.set(i)"
                    ></button
                  ></ng-container>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="9" class="state" i18n>
                  {{ i18n.t('Không có khoản công nợ phù hợp.') }}
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    @if (dueDateItem(); as item) {
      <xnk-due-date-modal
        [item]="item"
        (saved)="onDueDateSaved()"
        (closed)="dueDateItem.set(null)"
      />
    }

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button
        nz-button
        nzType="default"
        type="button"
        [disabled]="!pager.hasPrevious || loading()"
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
export class AccountItemListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);
  readonly partners = inject(PartnerDirectory);

  readonly pager = new CursorPager();
  readonly pageSize = signal(PAGE_SIZE);
  private readonly working = inject(WorkingBranchStore);
  private readonly modal = inject(NzModalService);
  /** Lượt tải đang chờ: hủy khi tải lại để kết quả cũ không ghi đè kết quả mới. */
  private request?: Subscription;
  readonly rows = signal<AccountItem[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  /** Khoản đang đặt hạn; null là không mở hộp thoại. */
  readonly dueDateItem = signal<AccountItem | null>(null);
  /** Bộ lọc đến từ đường dẫn (bảng điều khiển): giá trị lạ bị bỏ khi đổi sang tham số API. */
  readonly initialFilters: FilterValues = initialFiltersFrom(
    inject(ActivatedRoute).snapshot.queryParamMap,
    ['kind', 'status'],
  );
  private query: AccountItemQuery = toAccountItemQuery(this.initialFilters);

  readonly filters: FilterDef[] = [
    {
      key: 'kind',
      label: xnkT('Loại'),
      type: 'select',
      options: [
        { label: xnkT('Phải thu'), value: 'AR' },
        { label: xnkT('Phải trả'), value: 'AP' },
      ],
    },
    {
      key: 'status',
      label: xnkT('Trạng thái'),
      type: 'select',
      options: STATUSES.map((s) => ({ label: accountStatusLabel(s), value: s })),
    },
    {
      key: 'overdue',
      label: xnkT('Quá hạn'),
      type: 'select',
      options: [{ label: xnkT('Chỉ khoản quá hạn'), value: 'true' }],
    },
    { key: 'currency', label: xnkT('Đồng tiền (ví dụ USD)'), type: 'text' },
  ];

  constructor() {
    onWorkingBranchChange(() => {
      this.pager.reset();
      this.load();
    });
  }

  ngOnInit(): void {
    this.partners.load();
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.query = toAccountItemQuery(values);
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

  kindText(kind: AccountKind): string {
    return accountKindLabel(kind);
  }

  statusText(status: AccountItemStatus): string {
    return accountStatusLabel(status);
  }

  tone(status: AccountItemStatus): FinanceTone {
    return accountStatusTone(status);
  }

  money(value: string | undefined): string {
    return value === undefined ? '—' : formatMoney(value);
  }

  installment(item: AccountItem): string {
    return installmentText(item);
  }

  waiting(item: AccountItem): string {
    return dueWaitingText(item);
  }

  isOpen(item: AccountItem): boolean {
    return isOpenItem(item);
  }

  /** Mở chi tiết khoản trong popup; đóng popup thì tải lại danh sách vì số còn lại có thể đã đổi. */
  openDetail(id: string): void {
    const data: AccountItemDetailModalData = { id };
    this.modal
      .create({
        nzContent: AccountItemDetailComponent,
        nzData: data,
        nzFooter: null,
        nzWidth: 780,
        nzMaskClosable: true,
        nzClosable: true,
      })
      .afterClose.subscribe(() => this.load());
  }

  onDueDateSaved(): void {
    this.dueDateItem.set(null);
    this.load();
  }

  dateText(value: string | null | undefined): string {
    return value ? formatDate(value) : '—';
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api
      .listAccountItems({
        ...this.query,
        branchId: this.working.selectedId() ?? undefined,
        cursor: this.pager.cursor ?? undefined,
        limit: this.pageSize(),
      })
      .subscribe({
        next: (page) => {
          this.rows.set(page.items);
          this.nextCursor.set(page.nextCursor);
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
