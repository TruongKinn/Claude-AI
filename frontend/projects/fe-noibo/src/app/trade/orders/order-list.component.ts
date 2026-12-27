import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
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
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { CursorPager } from '../../shared/cursor-pager';
import { initialFiltersFrom } from '../../shared/query-filters';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { TRADE_API } from '../trade.api';
import { OrderDetailComponent, type OrderDetailModalData } from './order-detail.component';
import type { Direction, OrderItem, OrderQuery, OrderStatus } from '../models';
import {
  directionLabel,
  formatDate,
  formatMoney,
  orderStatusLabel,
  orderStatusTone,
  type TradeTone,
} from '../trade-labels';
import { listPartnerConfirmation, partnerConfirmationLabel, partnerConfirmationTone } from './partner-confirmation.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';

const PAGE_SIZE = 20;
const ORDER_STATUSES: readonly OrderStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'IN_FULFILLMENT',
  'COMPLETED',
  'CANCELLED',
];

/** Đổi bộ lọc chuỗi sang tham số của API. Giá trị lạ bị bỏ, không gửi lên server. */
export function toOrderQuery(values: FilterValues): OrderQuery {
  const status = ORDER_STATUSES.find((s) => s === values['status']);
  const direction: Direction | undefined =
    values['direction'] === 'IMPORT' || values['direction'] === 'EXPORT'
      ? values['direction']
      : undefined;
  return { status, direction };
}

/** Danh sách đơn hàng (order:read). Đối tác chỉ thấy đơn của mình: backend tự giới hạn. */
@Component({
  selector: 'xnk-order-list-page',
  imports: [
    NzTableModule,
    NzButtonModule,
    XnkIconButtonComponent,
    XnkPageSizeComponent,
    NgClass,
    RouterLink,
    TopbarComponent,
    FilterBarComponent,
    HasPermissionDirective,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      .order-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Đơn hàng')]">
      <div xnkActions class="order-actions">
        <a
          nz-button
          nzType="default"
          *xnkHasPermission="'order:import'"
          routerLink="/orders/import"
          i18n
          >{{ i18n.t('Nhập từ XLSX') }}</a
        >
        <a
          nz-button
          nzType="primary"
          *xnkHasPermission="'order:create'"
          routerLink="/orders/new"
          i18n
          >{{ i18n.t('Tạo đơn hàng') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Đơn hàng') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t(
          'Đơn nhập và xuất gắn với hợp đồng đã duyệt. Đơn chờ duyệt nằm trong hộp duyệt ở Tổng quan.'
        )
      }}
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
        {{ i18n.t('Không tải được danh sách đơn hàng. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Số đơn') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hợp đồng') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hướng') }}</th>
            <th scope="col" i18n>{{ i18n.t('Ngày đơn') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Tổng tiền') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col">
              <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (o of rows(); track o.id) {
            <tr>
              <td>{{ o.no }}</td>
              <td>{{ contractNo(o.contractId) }}</td>
              <td>{{ partnerName(o) }}</td>
              <td>{{ directionText(o.direction) }}</td>
              <td class="xnk-num">{{ dateText(o.orderDate) }}</td>
              <td class="num xnk-num">{{ amount(o) }}</td>
              <td>
                <span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(o.status)">{{
                  statusText(o.status)
                }}</span>
                @if (partnerResponse(o); as response) {
                  <span class="xnk-status" [ngClass]="'xnk-status--' + partnerTone(response)">{{
                    partnerText(response)
                  }}</span>
                }
              </td>
              <td class="actions">
                <a
                  xnkIconBtn="eye"
                  [label]="i18n.t('Xem đơn hàng')"
                  (click)="openDetail(o.id)"
                ></a>
                @if (o.status === 'DRAFT') {
                  <ng-container *xnkHasPermission="'order:update'"
                    ><a
                      xnkIconBtn="edit"
                      [label]="i18n.t('Sửa đơn hàng')"
                      [routerLink]="['/orders', o.id, 'edit']"
                    ></a
                  ></ng-container>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="8" class="state" i18n>{{ i18n.t('Không có đơn hàng phù hợp.') }}</td>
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
export class OrderListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  protected readonly partnerResponse = listPartnerConfirmation;
  protected readonly partnerText = partnerConfirmationLabel;
  protected readonly partnerTone = partnerConfirmationTone;
  private readonly api = inject(TRADE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);
  /** Mở chi tiết đơn hàng trong popup; trang riêng /orders/:id vẫn giữ nguyên. */
  openDetail(id: string): void {
    const data: OrderDetailModalData = { id };
    this.modal.create({
      nzContent: OrderDetailComponent,
      nzData: data,
      nzFooter: null,
      nzWidth: 840,
      nzMaskClosable: true,
      nzClosable: true,
    });
  }

  private readonly pager = new CursorPager();
  readonly pageSize = signal(PAGE_SIZE);
  private readonly working = inject(WorkingBranchStore);
  /** Lượt tải đang chờ: hủy khi tải lại để kết quả cũ không ghi đè kết quả mới. */
  private request?: Subscription;

  readonly filters: FilterDef[] = [
    {
      key: 'status',
      label: xnkT('Trạng thái'),
      type: 'select',
      options: ORDER_STATUSES.map((s) => ({ label: orderStatusLabel(s), value: s })),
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
  ];

  readonly rows = signal<OrderItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canPrevious = signal(false);

  /** Số hợp đồng và tên đối tác theo id, để hiện thay cho mã kỹ thuật. Lấy trang đầu của danh mục. */
  private readonly contractNos = signal<Map<string, string>>(new Map());
  private readonly partnerNames = signal<Map<string, string>>(new Map());

  /** Bộ lọc đến từ đường dẫn (bảng điều khiển bấm vào một trạng thái): ?status=...; giá trị lạ bị bỏ. */
  readonly initialFilters: FilterValues = initialFiltersFrom(
    inject(ActivatedRoute).snapshot.queryParamMap,
  );
  private query: OrderQuery = toOrderQuery(this.initialFilters);

  constructor() {
    onWorkingBranchChange(() => {
      this.pager.reset();
      this.load();
    });
  }

  ngOnInit(): void {
    this.api
      .listContracts({ size: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.contractNos.set(new Map(page.items.map((c) => [c.id, c.no]))),
        error: () => this.contractNos.set(new Map()),
      });
    this.master
      .listPartners({ limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.partnerNames.set(new Map(page.items.map((p) => [p.id, p.name]))),
        error: () => this.partnerNames.set(new Map()),
      });
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.query = toOrderQuery(values);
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

  contractNo(contractId: string): string {
    return this.contractNos().get(contractId) ?? contractId.slice(0, 8);
  }

  partnerName(order: OrderItem): string {
    return this.partnerNames().get(order.partnerId) ?? order.partnerId.slice(0, 8);
  }

  directionText(direction: Direction): string {
    return directionLabel(direction);
  }

  dateText(value: string | undefined): string {
    return formatDate(value);
  }

  amount(order: OrderItem): string {
    return `${formatMoney(order.totalAmount)} ${order.currency}`;
  }

  statusText(status: OrderStatus): string {
    return orderStatusLabel(status);
  }

  statusTone(status: OrderStatus): TradeTone {
    return orderStatusTone(status);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api
      .listOrders({ ...this.query, branchId: this.working.selectedId() ?? undefined, cursor: this.pager.cursor ?? undefined, limit: this.pageSize() })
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
