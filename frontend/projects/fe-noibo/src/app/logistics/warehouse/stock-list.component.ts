import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { HasPermissionDirective, TopbarComponent, XnkI18n } from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { formatDate } from '../../trade/trade-labels';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
import { LOGISTICS_API } from '../logistics.api';
import type { StockBalanceItem, StockMovementItem, WarehouseItem } from '../logistics.models';
import { movementTypeLabel } from '../logistics-labels';
import { signedQuantity } from './stock.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzSelectModule } from 'ng-zorro-antd/select';

interface ProductInfo {
  sku: string;
  name: string;
  unit: string;
}

/**
 * Tồn kho theo kho và sản phẩm (stock:read). Chỉ kho thuộc chi nhánh trong phạm vi; kho ngoài phạm vi trả 404.
 * Bảng lượt ghi gần nhất để đối chiếu với tồn.
 */
@Component({
  selector: 'xnk-stock-list-page',
  imports: [
    NzSelectModule,
    NzTableModule,
    NzButtonModule,
    RouterLink,
    FormsModule,
    HasPermissionDirective,
    TopbarComponent,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      .field {
        font: inherit;
        font-size: var(--xnk-text-base);
        padding: 6px 12px;
        border: 1px solid var(--xnk-rule);
        border-radius: 6px;
        background: var(--xnk-paper);
        min-width: 220px;
        margin-bottom: var(--xnk-space-4);
      }
      /* Không dùng <label> bao quanh nz-select: click vào label được chuyển cho ô input bên trong, làm dropdown mở rồi đóng ngay. */
      .warehouse-filter {
        display: block;
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
      }
      .field-label {
        display: block;
        margin-bottom: 6px;
      }
      .warehouse-select {
        min-width: 220px;
        margin-bottom: var(--xnk-space-4);
      }
      .section-title {
        margin: var(--xnk-space-6) 0 var(--xnk-space-3);
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Tồn kho')]">
      <div xnkActions>
        <a
          nz-button
          nzType="primary"
          *xnkHasPermission="'stock:move'"
          routerLink="/inventory/stock-movements"
          i18n
          >{{ i18n.t('Nhập, xuất kho') }}</a
        >
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Tồn kho') }}</h1>
    <p class="sub" i18n>
      {{
        i18n.t(
          'Tồn theo kho của chi nhánh bạn quản lý. Số lượng là số có tối đa 4 chữ số thập phân.'
        )
      }}
    </p>

    <div class="warehouse-filter">
      <span class="field-label" i18n>Kho</span>
      <nz-select
        class="warehouse-select"
        [ngModel]="warehouseId()"
        (ngModelChange)="selectWarehouse($event ?? '')"
        [nzOptions]="warehouseOptions()"
        [attr.aria-label]="i18n.t('Chọn kho')"
      />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được tồn kho. Thử lại sau.') }}
      </p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>Kho</th>
            <th scope="col" i18n>{{ i18n.t('Mã sản phẩm') }}</th>
            <th scope="col" i18n>{{ i18n.t('Sản phẩm') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đơn vị') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Tồn') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (b of balances(); track b.warehouseId + b.productId) {
            <tr>
              <td>{{ warehouseName(b.warehouseId) }}</td>
              <td>{{ product(b.productId).sku }}</td>
              <td>{{ product(b.productId).name }}</td>
              <td>{{ product(b.productId).unit }}</td>
              <td class="num xnk-num">{{ b.quantity }}</td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="5" class="state" i18n>{{ i18n.t('Chưa có tồn kho.') }}</td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <h2 class="section-title" i18n>{{ i18n.t('Lượt ghi gần nhất') }}</h2>
    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Thời điểm') }}</th>
            <th scope="col" i18n>Kho</th>
            <th scope="col" i18n>{{ i18n.t('Sản phẩm') }}</th>
            <th scope="col" i18n>{{ i18n.t('Loại') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Số lượng') }}</th>
            <th scope="col" i18n>{{ i18n.t('Tham chiếu') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (m of movements(); track m.id) {
            <tr>
              <td class="xnk-num">{{ timeText(m.occurredAt) }}</td>
              <td>{{ warehouseName(m.warehouseId) }}</td>
              <td>{{ product(m.productId).name }}</td>
              <td>{{ typeText(m.type) }}</td>
              <td class="num xnk-num">{{ quantityText(m) }}</td>
              <td>{{ m.reference || '—' }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6" class="state" i18n>{{ i18n.t('Chưa có lượt ghi nào.') }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </div>
  `,
})
export class StockListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(LOGISTICS_API);
  private readonly master = inject(MASTER_DATA_API);

  private readonly working = inject(WorkingBranchStore);
  /** Lượt tải đang chờ: hủy khi tải lại để kết quả cũ không ghi đè kết quả mới. */
  private request?: Subscription;

  readonly warehouses = signal<WarehouseItem[]>([]);
  /** Kho của chi nhánh đang làm việc (mọi kho trong phạm vi khi xem tất cả chi nhánh). */
  private readonly branchWarehouses = computed(() => {
    const branchId = this.working.selectedId();
    return this.warehouses().filter((w) => !branchId || w.branchId === branchId);
  });
  readonly warehouseOptions = computed(() => [
    { label: this.i18n.t('Tất cả kho'), value: '' },
    ...this.branchWarehouses().map((w) => ({ label: `${w.name} (${w.code})`, value: w.id })),
  ]);
  readonly warehouseId = signal('');
  readonly balances = signal<StockBalanceItem[]>([]);
  readonly movements = signal<StockMovementItem[]>([]);
  readonly products = signal<ReadonlyMap<string, ProductInfo>>(new Map());
  readonly loading = signal(false);
  readonly error = signal(false);

  readonly warehouseNames = computed(
    () => new Map(this.warehouses().map((w) => [w.id ?? '', `${w.name}`])),
  );

  constructor() {
    onWorkingBranchChange(() => {
      if (!this.branchWarehouses().some((w) => w.id === this.warehouseId())) {
        this.warehouseId.set('');
      }
      this.load();
    });
  }

  ngOnInit(): void {
    this.master.listProducts({ limit: 200 }).subscribe({
      next: (page) =>
        this.products.set(
          new Map(
            page.items.flatMap((p) =>
              p.id ? [[p.id, { sku: p.sku, name: p.name, unit: p.unit }] as const] : [],
            ),
          ),
        ),
      error: () => this.products.set(new Map()),
    });
    this.api.listWarehouses().subscribe({
      next: (rows) => this.warehouses.set(rows),
      error: () => this.warehouses.set([]),
    });
    this.load();
  }

  selectWarehouse(id: string): void {
    this.warehouseId.set(id ?? '');
    this.load();
  }

  warehouseName(id: string): string {
    return this.warehouseNames().get(id) ?? id.slice(0, 8);
  }

  product(id: string): ProductInfo {
    return this.products().get(id) ?? { sku: id.slice(0, 8), name: '—', unit: '' };
  }

  typeText(type: StockMovementItem['type']): string {
    return movementTypeLabel(type);
  }

  quantityText(m: StockMovementItem): string {
    return signedQuantity(m.type, m.quantity);
  }

  timeText(value: string | undefined): string {
    return value ? formatDate(value.slice(0, 10)) : '—';
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    const warehouseId = this.warehouseId() || undefined;
    const branchId = this.working.selectedId() ?? undefined;
    this.request?.unsubscribe();
    this.request = this.api.listStockBalances({ warehouseId, branchId, limit: 100 }).subscribe({
      next: (page) => {
        this.balances.set(page.items);
        this.loading.set(false);
      },
      error: () => {
        this.balances.set([]);
        this.error.set(true);
        this.loading.set(false);
      },
    });
    this.request.add(
      this.api.listStockMovements({ warehouseId, branchId, limit: 20 }).subscribe({
        next: (page) => this.movements.set(page.items),
        error: () => this.movements.set([]),
      }),
    );
  }
}
