import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { TopbarComponent, xnkT, XnkI18n } from 'shared-ui';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { LOGISTICS_API } from '../logistics.api';
import type {
  MovementType,
  ShipmentItem,
  StockBalanceItem,
  WarehouseItem,
} from '../logistics.models';
import { isInboundAllowed } from '../shipments/shipment.logic';
import { logisticsErrorMessage, movementTypeLabel } from '../logistics-labels';
import { projectStock, type StockProjectionError } from './stock.logic';

const MOVEMENT_TYPES: readonly MovementType[] = ['IN', 'OUT', 'ADJUST'];
const QUANTITY_PATTERN = /^-?\d{1,15}(\.\d{1,4})?$/;

/** Thông báo cho lỗi kiểm tra phía trình duyệt của số lượng (backend kiểm tra lại). */
export function stockErrorText(error: StockProjectionError): string {
  switch (error) {
    case 'INVALID_QUANTITY':
      return xnkT('Số lượng phải là số, tối đa 4 chữ số thập phân.');
    case 'ZERO_NOT_ALLOWED':
      return xnkT('Số lượng phải khác 0.');
    case 'NEGATIVE_NOT_ALLOWED':
      return xnkT('Nhập và xuất phải là số dương.');
    case 'INSUFFICIENT_STOCK':
      return xnkT('Tồn kho không đủ để xuất số lượng này.');
    case 'NEGATIVE_BALANCE':
      return xnkT('Điều chỉnh làm tồn kho âm.');
  }
}

/**
 * Nhập, xuất, điều chỉnh kho (stock:move). Hiện tồn hiện tại và tồn sau khi ghi; xuất vượt tồn bị chặn ở đây
 * và ở backend (INSUFFICIENT_STOCK). Nhập kho từ lô hàng chỉ cho lô đã đến cảng trở đi, cùng chi nhánh với kho.
 */
@Component({
  selector: 'xnk-stock-movement-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TopbarComponent,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
        max-width: 1000px;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--xnk-space-3) var(--xnk-space-4);
      }
      /* Field có nz-select dùng <div class="fld"> thay cho <label>: click vào label chuyển sang ô input bên trong select, làm dropdown mở rồi đóng ngay. */
      label,
      .fld {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
      }
      .field {
        font: inherit;
        font-size: var(--xnk-text-base);
        padding: 6px 10px;
        border: 1px solid var(--xnk-rule);
        border-radius: 6px;
        background: var(--xnk-paper);
        color: var(--xnk-text);
      }
      nz-select,
      input[nz-input] {
        width: 100%;
      }
      .span-2 {
        grid-column: span 2;
      }
      .wide {
        grid-column: 1 / -1;
      }
      .figures {
        display: flex;
        gap: var(--xnk-space-6);
        padding: var(--xnk-space-3) 0;
        border-top: 1px solid var(--xnk-rule);
        border-bottom: 1px solid var(--xnk-rule);
      }
      .figures strong {
        display: block;
        font-size: var(--xnk-text-lg);
        font-variant-numeric: tabular-nums;
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
      .bar {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        margin-top: var(--xnk-space-3);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Tồn kho'), i18n.t('Nhập, xuất kho')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Nhập, xuất kho') }}</h1>
    <p class="sub" i18n>
      {{ i18n.t('Ghi nhập, xuất hoặc điều chỉnh tồn. Mọi lượt ghi được lưu vĩnh viễn.') }}
    </p>

    <section class="card">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="grid">
          <div class="fld">
            <span i18n>Kho</span>
            <nz-select
              formControlName="warehouseId"
              [nzOptions]="warehouseOptions()"
              [nzPlaceHolder]="i18n.t('Chọn kho')"
              nzShowSearch
              [attr.aria-required]="true"
            />
          </div>
          <div class="fld">
            <span i18n>{{ i18n.t('Sản phẩm') }}</span>
            <nz-select
              formControlName="productId"
              [nzOptions]="productOptions()"
              [nzPlaceHolder]="i18n.t('Chọn sản phẩm')"
              nzShowSearch
              [attr.aria-required]="true"
            />
          </div>
          <div class="fld">
            <span i18n>{{ i18n.t('Loại lượt ghi') }}</span>
            <nz-select
              formControlName="type"
              [nzOptions]="typeOptions"
              [attr.aria-required]="true"
            />
          </div>
          <label>
            <span i18n>{{ i18n.t('Số lượng') }}</span>
            <input
              nz-input
              formControlName="quantity"
              inputmode="decimal"
              placeholder="0.0000"
              aria-required="true"
            />
          </label>
          <div class="fld span-2">
            <span i18n>{{
              i18n.t('Lô hàng liên quan (không bắt buộc, bắt buộc khi nhập từ lô hàng)')
            }}</span>
            <nz-select
              formControlName="shipmentId"
              [nzOptions]="shipmentSelectOptions()"
              [nzPlaceHolder]="i18n.t('Không gắn lô hàng')"
              nzAllowClear
              nzShowSearch
            />
          </div>
          <label class="wide">
            <span i18n>{{ i18n.t('Tham chiếu') }}</span>
            <input nz-input formControlName="reference" maxlength="120" />
          </label>
        </div>

        @if (balance(); as b) {
          <div class="figures" style="margin-top: var(--xnk-space-4)" aria-live="polite">
            <div>
              <span class="muted" i18n>{{ i18n.t('Tồn hiện tại') }}</span><strong class="xnk-num">{{
                b.current
              }}</strong>
            </div>
            @if (b.projected !== null) {
              <div>
                <span class="muted" i18n>{{ i18n.t('Tồn sau lượt ghi') }}</span><strong
                  class="xnk-num"
                  >{{ b.projected }}</strong
                >
              </div>
            }
          </div>
        }

        @if (formError(); as message) {
          <p class="error-text" role="alert" style="margin-top: 12px">{{ message }}</p>
        }

        <div class="bar">
          <a nz-button nzType="default" routerLink="/inventory" i18n>{{ i18n.t('Hủy') }}</a>
          <button
            nz-button
            nzType="primary"
            type="submit"
            [nzLoading]="busy()"
            [disabled]="busy() || !canSubmit()"
            i18n
          >
            Ghi kho
          </button>
        </div>
      </form>
    </section>
  `,
})
export class StockMovementFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(LOGISTICS_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);

  /** Khóa idempotency cho lượt ghi này; giữ nguyên khi thử lại. */
  private readonly key = crypto.randomUUID();

  readonly types = MOVEMENT_TYPES;
  readonly typeOptions = MOVEMENT_TYPES.map((t) => ({ label: movementTypeLabel(t), value: t }));
  readonly warehouseOptions = computed(() =>
    this.warehouses().map((w) => ({ label: `${w.name} (${w.code})`, value: w.id })),
  );
  readonly productOptions = computed(() =>
    this.products().map((p) => ({ label: `${p.sku} · ${p.name}`, value: p.id })),
  );
  readonly shipmentSelectOptions = computed(() =>
    this.shipmentOptions().map((s) => ({
      label: this.inboundOk(s) ? s.no : `${s.no} ${this.i18n.t('(chưa đến cảng)')}`,
      value: s.id,
      disabled: !this.inboundOk(s),
    })),
  );
  readonly busy = signal(false);
  readonly formError = signal<string | null>(null);

  readonly warehouses = signal<WarehouseItem[]>([]);
  readonly products = signal<{ id: string; sku: string; name: string }[]>([]);
  readonly shipments = signal<ShipmentItem[]>([]);
  readonly stockRows = signal<StockBalanceItem[]>([]);

  readonly form = new FormGroup({
    warehouseId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    productId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    type: new FormControl<MovementType>('IN', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    quantity: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(QUANTITY_PATTERN)],
    }),
    shipmentId: new FormControl('', { nonNullable: true }),
    reference: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
  });

  private readonly values = signal(this.form.getRawValue());
  /** Đọc thẳng form.valid trong computed() không được theo dõi, nên nút ghi không bao giờ mở. */
  private readonly formValid = toSignal(this.form.statusChanges.pipe(map(() => this.form.valid)), {
    initialValue: this.form.valid,
  });

  /** Tồn hiện tại theo kho và sản phẩm đã chọn, và tồn sau lượt ghi nếu số lượng hợp lệ. */
  readonly balance = computed(() => {
    const v = this.values();
    if (!v.warehouseId || !v.productId) {
      return null;
    }
    const row = this.stockRows().find(
      (r) => r.warehouseId === v.warehouseId && r.productId === v.productId,
    );
    const current = row?.quantity ?? '0.0000';
    if (!QUANTITY_PATTERN.test(v.quantity)) {
      return { current, projected: null };
    }
    const result = projectStock(current, v.type, v.quantity);
    return { current, projected: result.ok ? result.next : null };
  });

  /** Lỗi kiểm tra phía trình duyệt của lượt ghi hiện tại (null nếu chưa nhập đủ hoặc hợp lệ). */
  readonly projectionError = computed<StockProjectionError | null>(() => {
    const v = this.values();
    if (!v.warehouseId || !v.productId || !QUANTITY_PATTERN.test(v.quantity)) {
      return null;
    }
    const row = this.stockRows().find(
      (r) => r.warehouseId === v.warehouseId && r.productId === v.productId,
    );
    const result = projectStock(row?.quantity ?? '0.0000', v.type, v.quantity);
    return result.ok ? null : result.error;
  });

  readonly canSubmit = computed(() => this.formValid() && this.projectionError() === null);

  readonly shipmentOptions = computed(() => {
    const w = this.warehouses().find((x) => x.id === this.values().warehouseId);
    return this.shipments().filter((s) => !w || s.branchId === w.branchId);
  });

  ngOnInit(): void {
    this.api.listWarehouses().subscribe({
      next: (rows) => this.warehouses.set(rows),
      error: () => this.warehouses.set([]),
    });
    this.master.listProducts({ limit: 200 }).subscribe({
      next: (page) =>
        this.products.set(
          page.items.flatMap((p) => (p.id ? [{ id: p.id, sku: p.sku, name: p.name }] : [])),
        ),
      error: () => this.products.set([]),
    });
    this.api.listShipments({ limit: 100 }).subscribe({
      next: (page) => this.shipments.set(page.items),
      error: () => this.shipments.set([]),
    });
    this.api.listStockBalances({ limit: 200 }).subscribe({
      next: (page) => this.stockRows.set(page.items),
      error: () => this.stockRows.set([]),
    });
    this.form.valueChanges.subscribe(() => this.values.set(this.form.getRawValue()));
  }

  inboundOk(s: ShipmentItem): boolean {
    return isInboundAllowed(s.status);
  }

  typeText(type: MovementType): string {
    return movementTypeLabel(type);
  }

  save(): void {
    if (!this.canSubmit()) {
      this.form.markAllAsTouched();
      const err = this.projectionError();
      this.formError.set(err ? stockErrorText(err) : null);
      return;
    }
    const raw = this.form.getRawValue();
    this.busy.set(true);
    this.formError.set(null);
    this.api
      .createStockMovement(
        {
          warehouseId: raw.warehouseId,
          productId: raw.productId,
          type: raw.type,
          quantity: raw.quantity.trim(),
          shipmentId: raw.shipmentId === '' ? null : raw.shipmentId,
          reference: raw.reference.trim() || undefined,
        },
        this.key,
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(xnkT('Đã ghi lượt kho.'));
          void this.router.navigate(['/inventory']);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.formError.set(logisticsErrorMessage(err));
        },
      });
  }
}
