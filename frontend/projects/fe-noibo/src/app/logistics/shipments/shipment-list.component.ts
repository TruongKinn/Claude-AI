import { Component, OnInit, inject, signal } from '@angular/core';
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
import { CursorPager } from '../../shared/cursor-pager';
import { initialFiltersFrom } from '../../shared/query-filters';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { instantDateText } from './storage-charge.logic';
import { LOGISTICS_API } from '../logistics.api';
import type {
  ShipmentItem,
  ShipmentMode,
  ShipmentQuery,
  ShipmentStatus,
} from '../logistics.models';
import {
  shipmentModeLabel,
  shipmentStatusLabel,
  shipmentStatusTone,
  type LogisticsTone,
} from '../logistics-labels';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { ShipmentDetailComponent, type ShipmentDetailModalData } from './shipment-detail.component';

const PAGE_SIZE = 20;
const SHIPMENT_STATUSES: readonly ShipmentStatus[] = [
  'PLANNED',
  'BOOKED',
  'IN_TRANSIT',
  'ARRIVED',
  'CUSTOMS_CLEARANCE',
  'DELIVERED',
  'CLOSED',
  'CANCELLED',
];
const MODES: readonly ShipmentMode[] = ['SEA', 'AIR'];

/** Đổi bộ lọc chuỗi sang tham số API. Giá trị lạ bị bỏ. */
export function toShipmentQuery(values: FilterValues): ShipmentQuery {
  return {
    status: SHIPMENT_STATUSES.find((s) => s === values['status']),
    mode: MODES.find((m) => m === values['mode']),
  };
}

/** Danh sách lô hàng (shipment:read). Lô hàng được tạo từ đơn đã duyệt. */
@Component({
  selector: 'xnk-shipment-list-page',
  imports: [
    HasPermissionDirective,
    NzTableModule,
    NzButtonModule,
    XnkIconButtonComponent,
    XnkPageSizeComponent,
    RouterLink,
    TopbarComponent,
    FilterBarComponent,
  ],
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Lô hàng')]">
      <div xnkActions>
        <a
          nz-button
          nzType="primary"
          *xnkHasPermission="'shipment:manage'"
          routerLink="/shipments/new"
          i18n
          >{{ i18n.t('Tạo lô hàng') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Lô hàng') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t(
          'Theo dõi lô hàng từ đơn đã duyệt đến khi giao và đóng. Trạng thái chỉ đi tiến theo thứ tự.'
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
        {{ i18n.t('Không tải được danh sách lô hàng. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Số lô hàng') }}</th>
            <th scope="col" i18n>{{ i18n.t('Chế độ') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
            <th scope="col" i18n>{{ i18n.t('Hãng vận chuyển') }}</th>
            <th scope="col" i18n>{{ i18n.t('Số vận đơn') }}</th>
            <th scope="col" i18n>{{ i18n.t('Dự kiến đến') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col">
              <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (s of rows(); track s.id) {
            <tr>
              <td>{{ s.no }}</td>
              <td>{{ modeText(s.mode) }}</td>
              <td>{{ partners.name(s.partnerId) }}</td>
              <td>{{ s.carrier || '—' }}</td>
              <td>{{ s.mode === 'SEA' ? s.blNo || '—' : s.awbNo || '—' }}</td>
              <td class="xnk-num">{{ dateText(s.eta) }}</td>
              <td>
                <span
                  class="xnk-status"
                  [class]="'xnk-status xnk-status--' + statusTone(s.status)"
                  >{{ statusText(s.status) }}</span
                >
              </td>
              <td class="actions">
                <a xnkIconBtn="eye" [label]="i18n.t('Xem lô hàng')" (click)="openDetail(s.id)"></a>
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="8" class="state" i18n>{{ i18n.t('Không có lô hàng phù hợp.') }}</td>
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
export class ShipmentListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(LOGISTICS_API);
  private readonly modal = inject(NzModalService);
  readonly partners = inject(PartnerDirectory);

  readonly pager = new CursorPager();
  readonly pageSize = signal(PAGE_SIZE);
  private readonly working = inject(WorkingBranchStore);
  /** Lượt tải đang chờ: hủy khi tải lại để kết quả cũ không ghi đè kết quả mới. */
  private request?: Subscription;
  readonly rows = signal<ShipmentItem[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  /** Bộ lọc đến từ đường dẫn (bảng điều khiển bấm vào một trạng thái): ?status=...; giá trị lạ bị bỏ. */
  readonly initialFilters: FilterValues = initialFiltersFrom(
    inject(ActivatedRoute).snapshot.queryParamMap,
  );
  private query: ShipmentQuery = toShipmentQuery(this.initialFilters);

  readonly filters: FilterDef[] = [
    {
      key: 'status',
      label: xnkT('Trạng thái'),
      type: 'select',
      options: SHIPMENT_STATUSES.map((s) => ({ label: shipmentStatusLabel(s), value: s })),
    },
    {
      key: 'mode',
      label: xnkT('Chế độ'),
      type: 'select',
      options: MODES.map((m) => ({ label: shipmentModeLabel(m), value: m })),
    },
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
    this.query = toShipmentQuery(values);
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

  statusText(status: ShipmentStatus): string {
    return shipmentStatusLabel(status);
  }

  statusTone(status: ShipmentStatus): LogisticsTone {
    return shipmentStatusTone(status);
  }

  modeText(mode: ShipmentMode): string {
    return shipmentModeLabel(mode);
  }

  dateText(value: string | null | undefined): string {
    return instantDateText(value);
  }

  /** Mở chi tiết lô hàng trong popup; đóng popup thì tải lại danh sách để thấy trạng thái mới. */
  openDetail(id: string): void {
    const data: ShipmentDetailModalData = { id };
    this.modal
      .create({
        nzContent: ShipmentDetailComponent,
        nzData: data,
        nzFooter: null,
        nzWidth: 780,
        nzMaskClosable: true,
        nzClosable: true,
      })
      .afterClose.subscribe(() => this.load());
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api
      .listShipments({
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
