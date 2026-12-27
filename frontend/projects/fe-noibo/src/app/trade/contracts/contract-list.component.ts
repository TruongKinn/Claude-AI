import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzModalService } from 'ng-zorro-antd/modal';
import type { Subscription } from 'rxjs';
import { ContractDetailComponent, ContractDetailModalData } from './contract-detail.component';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
import { initialFiltersFrom } from '../../shared/query-filters';
import {
  FilterBarComponent,
  FilterDef,
  FilterValues,
  HasPermissionDirective,
  TopbarComponent,
  XnkIconButtonComponent,
  XnkPagerComponent,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { TRADE_API } from '../trade.api';
import type { ContractItem, ContractQuery, ContractStatus, Direction } from '../models';
import {
  contractStatusLabel,
  contractStatusTone,
  directionLabel,
  formatDate,
  formatMoney,
} from '../trade-labels';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;
const CONTRACT_STATUSES: readonly ContractStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'CLOSED',
];

/** Đổi bộ lọc chuỗi sang tham số của API. Giá trị lạ bị bỏ, không gửi lên server. */
export function toContractQuery(values: FilterValues): ContractQuery {
  const status = CONTRACT_STATUSES.find((s) => s === values['status']);
  const direction: Direction | undefined =
    values['direction'] === 'IMPORT' || values['direction'] === 'EXPORT'
      ? values['direction']
      : undefined;
  const currency = /^[A-Z]{3}$/.test(values['currency'] ?? '') ? values['currency'] : undefined;
  const partnerId = values['partnerId']?.trim() || undefined;
  return { status, direction, currency, partnerId };
}

/** Danh sách hợp đồng (contract:read). Phạm vi chi nhánh, đối tác và đồng tiền do backend áp. */
@Component({
  selector: 'xnk-contract-list-page',
  imports: [
    NzTableModule,
    NzButtonModule,
    XnkIconButtonComponent,
    XnkPagerComponent,
    NgClass,
    RouterLink,
    TopbarComponent,
    FilterBarComponent,
    HasPermissionDirective,
  ],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Hợp đồng')]">
      <div xnkActions>
        <a
          nz-button
          nzType="primary"
          *xnkHasPermission="'contract:create'"
          routerLink="/contracts/new"
          i18n
          >{{ i18n.t('Tạo hợp đồng') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Hợp đồng') }}</h1>
    <p class="sub" i18n>
      {{ i18n.t('Hợp đồng ngoại thương. Hợp đồng vượt ngưỡng cần Giám đốc XNK duyệt.') }}
    </p>

    <div class="toolbar">
      <xnk-filter-bar
        [filters]="filters()"
        [initial]="initialFilters"
        (filtersChange)="onFilters($event)"
      />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được danh sách hợp đồng. Thử lại sau.') }}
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
            <th scope="col" i18n>{{ i18n.t('Số hợp đồng') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hướng') }}</th>
            <th scope="col" i18n>Incoterms</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Giá trị') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hiệu lực đến') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col">
              <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (c of rows(); track c.id) {
            <tr>
              <td>{{ c.no }}</td>
              <td>{{ partnerName(c.partnerId) }}</td>
              <td>{{ directionText(c.direction) }}</td>
              <td>{{ c.incoterm }}</td>
              <td class="num xnk-num">{{ amount(c) }}</td>
              <td class="xnk-num">{{ dateText(c.validTo) }}</td>
              <td>
                <span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(c.status)">{{
                  statusText(c.status)
                }}</span>
              </td>
              <td class="actions">
                <a xnkIconBtn="eye" [label]="i18n.t('Xem hợp đồng')" (click)="openDetail(c.id)"></a>
                @if (c.status === 'DRAFT' || c.status === 'APPROVED') {
                  <ng-container *xnkHasPermission="'contract:update'"
                    ><a
                      xnkIconBtn="edit"
                      [label]="i18n.t('Sửa hợp đồng')"
                      [routerLink]="['/contracts', c.id, 'edit']"
                    ></a
                  ></ng-container>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="8" class="state" i18n>{{ i18n.t('Không có hợp đồng phù hợp.') }}</td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <xnk-pager
      [page]="page()"
      [size]="pageSize()"
      [total]="total()"
      (pageChange)="goPage($event)"
      (sizeChange)="onPageSize($event)"
    />
  `,
})
export class ContractListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(TRADE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modal = inject(NzModalService);
  readonly page = signal(0);
  readonly total = signal(0);
  readonly pageSize = signal(PAGE_SIZE);
  private readonly working = inject(WorkingBranchStore);
  /** Lượt tải đang chờ: hủy khi tải lại để kết quả cũ không ghi đè kết quả mới. */
  private request?: Subscription;

  readonly rows = signal<ContractItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);

  /** Tên đối tác theo id, lấy từ danh mục (trang đầu). */
  private readonly partners = signal<Map<string, string>>(new Map());
  readonly filters = computed<FilterDef[]>(() => [
    {
      key: 'status',
      label: xnkT('Trạng thái'),
      type: 'select',
      options: CONTRACT_STATUSES.map((s) => ({ label: contractStatusLabel(s), value: s })),
    },
    {
      key: 'direction',
      label: xnkT('Hướng'),
      type: 'select',
      options: [
        { label: xnkT('Nhập'), value: 'IMPORT' },
        { label: xnkT('Xuất'), value: 'EXPORT' },
      ],
    },
    {
      key: 'partnerId',
      label: xnkT('Đối tác'),
      type: 'select',
      options: [...this.partners().entries()].map(([id, name]) => ({ label: name, value: id })),
    },
    { key: 'currency', label: xnkT('Đồng tiền (ISO)'), type: 'text' },
  ]);

  /** Bộ lọc đến từ đường dẫn (bảng điều khiển): giá trị lạ bị bỏ khi đổi sang tham số API. */
  readonly initialFilters: FilterValues = initialFiltersFrom(
    inject(ActivatedRoute).snapshot.queryParamMap,
    ['status'],
  );
  private query: ContractQuery = toContractQuery(this.initialFilters);

  constructor() {
    onWorkingBranchChange(() => {
      this.page.set(0);
      this.load();
    });
  }

  ngOnInit(): void {
    this.master
      .listPartners({ limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.partners.set(new Map(page.items.map((p) => [p.id, p.name]))),
        error: () => this.partners.set(new Map()),
      });
    this.load();
  }

  /** Mở chi tiết hợp đồng trong popup; đóng popup thì tải lại danh sách để thấy trạng thái mới. */
  openDetail(id: string): void {
    const data: ContractDetailModalData = { id };
    this.modal
      .create({
        nzContent: ContractDetailComponent,
        nzData: data,
        nzFooter: null,
        nzWidth: 840,
        nzMaskClosable: true,
        nzClosable: true,
      })
      .afterClose.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
  }

  onFilters(values: FilterValues): void {
    this.query = toContractQuery(values);
    this.page.set(0);
    this.load();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.page.set(0);
    this.load();
  }

  goPage(page: number): void {
    this.page.set(page);
    this.load();
  }

  partnerName(id: string): string {
    return this.partners().get(id) ?? id.slice(0, 8);
  }

  directionText(direction: Direction): string {
    return directionLabel(direction);
  }

  statusText(status: ContractStatus): string {
    return contractStatusLabel(status);
  }

  statusTone(status: ContractStatus) {
    return contractStatusTone(status);
  }

  amount(c: ContractItem): string {
    return `${formatMoney(c.totalValue)} ${c.currency}`;
  }

  dateText(value: string | undefined): string {
    return formatDate(value);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api
      .listContracts({
        ...this.query,
        branchId: this.working.selectedId() ?? undefined,
        page: this.page(),
        size: this.pageSize(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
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
