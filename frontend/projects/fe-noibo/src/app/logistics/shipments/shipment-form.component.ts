import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map, merge } from 'rxjs';
import { TopbarComponent, XnkDatePickerComponent, xnkT, XnkI18n } from 'shared-ui';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { WorkingBranchStore } from '../../branch/working-branch.store';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { TRADE_API } from '../../trade/trade.api';
import type { OrderItem } from '../../trade/models';
import { LOGISTICS_API } from '../logistics.api';
import type { ShipmentMode } from '../logistics.models';
import { logisticsErrorMessage, shipmentModeLabel } from '../logistics-labels';
import { toShipmentWriteBody } from './shipment.logic';

/**
 * Tạo lô hàng từ đơn đã duyệt (shipment:manage, FR-016). Chi nhánh và đối tác lấy theo đơn hàng ở backend.
 * Tạo xong mở trang chi tiết để thêm container và chuyển trạng thái.
 */
@Component({
  selector: 'xnk-shipment-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TopbarComponent,
    XnkDatePickerComponent,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      nz-select,
      input[nz-input] {
        width: 100%;
      }
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
        max-width: 880px;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--xnk-space-3) var(--xnk-space-4);
      }
      /* Field có nz-select dùng <div> thay cho <label>: click vào label làm dropdown mở rồi đóng ngay. */
      label,
      .fld {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
      }
      .wide {
        grid-column: 1 / -1;
      }
      .bar {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        flex-wrap: wrap;
        margin-top: var(--xnk-space-3);
      }
      .error-text {
        margin: 0;
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
    `,
  ],
  template: `
    <xnk-topbar
      [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Lô hàng'), i18n.t('Lô hàng mới')]"
    >
      <div xnkActions class="bar">
        <a nz-button nzType="default" routerLink="/shipments" i18n>{{
          i18n.t('Quay lại danh sách')
        }}</a>
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Tạo lô hàng') }}</h1>
    <p class="sub" i18n>
      {{ i18n.t('Chọn đơn hàng đã duyệt. Container được thêm ở trang chi tiết sau khi tạo.') }}
    </p>

    @if (ordersError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được danh sách đơn hàng. Thử lại sau.') }}
      </p>
    } @else if (noOrders()) {
      <p class="state" role="status" i18n>
        {{ i18n.t('Chưa có đơn hàng đã duyệt nào trong phạm vi của bạn.') }}
      </p>
    }

    <section class="card">
      <form [formGroup]="form" (ngSubmit)="save()" class="grid">
        <div class="fld">
          <span i18n>{{ i18n.t('Đơn hàng đã duyệt') }}</span>
          <nz-select
            formControlName="orderId"
            [nzOptions]="orderOptions()"
            [nzPlaceHolder]="i18n.t('Chọn đơn hàng')"
            nzShowSearch
            [attr.aria-required]="true"
          />
        </div>
        <div class="fld">
          <span i18n>{{ i18n.t('Chế độ') }}</span>
          <nz-select formControlName="mode" [nzOptions]="modeOptions" [attr.aria-required]="true" />
        </div>
        <label>
          <span i18n>{{ i18n.t('Hãng vận chuyển') }}</span>
          <input nz-input formControlName="carrier" maxlength="100" />
        </label>
        @if (state().mode === 'SEA') {
          <label>
            <span i18n>{{ i18n.t('Số vận đơn đường biển') }}</span>
            <input nz-input formControlName="blNo" maxlength="50" />
          </label>
        } @else {
          <label>
            <span i18n>{{ i18n.t('Số vận đơn hàng không') }}</span>
            <input nz-input formControlName="awbNo" maxlength="50" />
          </label>
        }
        <div class="fld">
          <span i18n>{{ i18n.t('Dự kiến đi') }}</span>
          <xnk-date-picker formControlName="etd" [ariaLabel]="i18n.t('Dự kiến đi')" />
        </div>
        <div class="fld">
          <span i18n>{{ i18n.t('Dự kiến đến') }}</span>
          <xnk-date-picker formControlName="eta" [ariaLabel]="i18n.t('Dự kiến đến')" />
        </div>

        @if (datesReversed()) {
          <p class="error-text wide" role="alert" i18n>
            {{ i18n.t('Ngày dự kiến đến không được trước ngày dự kiến đi.') }}
          </p>
        }
        @if (formError()) {
          <p class="error-text wide" role="alert">{{ formError() }}</p>
        }

        <div class="wide bar">
          <button nz-button nzType="primary" type="submit" [disabled]="busy() || !canSave()" i18n>
            {{ i18n.t('Tạo lô hàng') }}
          </button>
        </div>
      </form>
    </section>
  `,
})
export class ShipmentFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(LOGISTICS_API);
  private readonly trade = inject(TRADE_API);
  private readonly partners = inject(PartnerDirectory);
  private readonly working = inject(WorkingBranchStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);

  /** Khóa idempotency cho lần tạo; giữ nguyên khi thử lại (api-conventions). */
  private readonly createKey = crypto.randomUUID();

  readonly busy = signal(false);
  readonly formError = signal<string | null>(null);
  readonly ordersError = signal(false);
  private readonly orders = signal<OrderItem[] | null>(null);

  readonly noOrders = computed(() => this.orders()?.length === 0);
  readonly orderOptions = computed(() =>
    (this.orders() ?? []).map((o) => ({
      label: `${o.no} · ${this.partners.name(o.partnerId)}`,
      value: o.id,
    })),
  );
  readonly modeOptions = (['SEA', 'AIR'] as const).map((m) => ({
    label: shipmentModeLabel(m),
    value: m,
  }));

  readonly form = new FormGroup({
    orderId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    mode: new FormControl<ShipmentMode>('SEA', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    carrier: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] }),
    blNo: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(50)] }),
    awbNo: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(50)] }),
    etd: new FormControl('', { nonNullable: true }),
    eta: new FormControl('', { nonNullable: true }),
  });

  /** Giá trị form theo thời gian thực: đọc thẳng form.valid trong computed() không được theo dõi. */
  protected readonly state = toSignal(
    merge(this.form.valueChanges, this.form.statusChanges).pipe(map(() => this.readForm())),
    { initialValue: this.readForm() },
  );

  /** Ngày dạng yyyy-MM-dd nên so sánh chuỗi là đúng thứ tự thời gian. */
  readonly datesReversed = computed(() => {
    const { etd, eta } = this.state();
    return etd !== '' && eta !== '' && eta < etd;
  });
  readonly canSave = computed(() => this.state().valid && !this.datesReversed());

  ngOnInit(): void {
    this.partners.load();
    this.trade
      .listOrders({
        status: 'APPROVED',
        branchId: this.working.selectedId() ?? undefined,
        limit: 100,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.orders.set(page.items),
        error: () => this.ordersError.set(true),
      });
  }

  save(): void {
    if (this.busy() || !this.canSave()) {
      return;
    }
    this.busy.set(true);
    this.formError.set(null);
    this.api
      .createShipment(toShipmentWriteBody(this.form.getRawValue()), this.createKey)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (created) => {
          this.busy.set(false);
          this.message.success(xnkT('Đã tạo lô hàng.'));
          void this.router.navigate(['/shipments', created.id], { replaceUrl: true });
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.formError.set(logisticsErrorMessage(err));
        },
      });
  }

  private readForm() {
    return { valid: this.form.valid, ...this.form.getRawValue() };
  }
}
