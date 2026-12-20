import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom, catchError, map, merge, of } from 'rxjs';
import {
  AccessContextStore,
  TopbarComponent,
  XnkDatePickerComponent,
  XnkMoneyInputDirective,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { TRADE_API } from '../trade.api';
import type { OrderWriteBody } from '../models';
import { lineTotal, parseDecimal, sumDecimal, todayInVietnam } from '../trade.logic';
import {
  ORDER_DRAFT_STORAGE_KEY,
  parseStoredOrderPrefill,
  type OrderPrefill,
} from '../../assistant/assistant.logic';
import { formatMoney, tradeErrorMessage } from '../trade-labels';

type LineGroup = FormGroup<{
  productId: FormControl<string>;
  quantity: FormControl<string>;
  unitPrice: FormControl<string>;
}>;

/** Số lượng phải lớn hơn 0; đơn giá không âm. Cả hai tối đa 4 chữ số thập phân. */
function quantityValidator(control: AbstractControl) {
  const v = parseDecimal(control.value as string);
  return v === null ? { decimal: true } : v > 0n ? null : { positive: true };
}

function priceValidator(control: AbstractControl) {
  const v = parseDecimal(control.value as string);
  return v === null ? { decimal: true } : v >= 0n ? null : { negative: true };
}

/**
 * Tạo đơn (/orders/new?contractId=...) hoặc sửa đơn nháp, bị từ chối (/orders/:id/edit).
 * Đơn kế thừa đối tác, chi nhánh, đồng tiền, hướng từ hợp đồng đã duyệt. Thành tiền chỉ để xem trước; backend tính lại.
 */
@Component({
  selector: 'xnk-order-form-page',
  imports: [
    XnkDatePickerComponent,
    XnkMoneyInputDirective,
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
        padding: var(--xnk-space-6);
        margin-bottom: var(--xnk-space-4);
      }
      .grid {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr;
        gap: 0 var(--xnk-space-4);
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: var(--xnk-space-4);
      }
      .field > span {
        font-size: var(--xnk-text-sm);
        font-weight: 500;
      }
      .hint,
      .error-text {
        font-size: var(--xnk-text-xs);
      }
      .hint {
        color: var(--xnk-text-muted);
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
      }
      .summary {
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin: 0 0 var(--xnk-space-4);
      }
      nz-select,
      input[nz-input] {
        width: 100%;
      }
      .line {
        display: grid;
        grid-template-columns: minmax(0, 2.4fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) 64px;
        gap: 8px;
        align-items: start;
        margin-bottom: 8px;
      }
      .line > * {
        min-width: 0;
      }
      .line-head {
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin-bottom: 4px;
      }
      .total {
        display: flex;
        justify-content: flex-end;
        gap: var(--xnk-space-3);
        font-weight: 600;
        margin-top: var(--xnk-space-3);
      }
      .actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
      @media (max-width: 900px) {
        .grid,
        .line {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="breadcrumb()" />

    <h1 class="page-title">{{ isEdit() ? editTitle : newTitle }}</h1>

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được đơn hàng. Thử lại sau.') }}
      </p>
    }

    @if (!loading() && !loadError()) {
      @if (readOnly()) {
        <p class="summary" role="status" i18n>
          {{ i18n.t('Đơn ở trạng thái này không sửa được.') }}
        </p>
      }

      <form [formGroup]="form" (ngSubmit)="save()" class="card" novalidate>
        <div class="grid">
          <label class="field">
            <span i18n>{{ i18n.t('Hợp đồng đã duyệt') }}</span>
            <nz-select
              formControlName="contractId"
              [nzOptions]="contractOptions()"
              nzShowSearch
              [attr.aria-label]="i18n.t('Hợp đồng đã duyệt')"
            />
            @if (form.controls.contractId.touched && form.controls.contractId.invalid) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Chọn hợp đồng đã duyệt.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Ngày đơn') }}</span>
            <xnk-date-picker formControlName="orderDate" [ariaLabel]="i18n.t('Ngày đặt hàng')" />
            @if (form.controls.orderDate.touched && form.controls.orderDate.invalid) {
              <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn ngày đơn.') }}</small>
            }
          </label>
        </div>

        @if (contract(); as c) {
          <p class="summary" role="note">
            <span i18n>{{
              i18n.t('Đối tác, chi nhánh, đồng tiền và hướng lấy từ hợp đồng:')
            }}</span>
            <span class="xnk-num"
              >{{ c.direction === 'IMPORT' ? importText : exportText }} · {{ c.currency }}</span
            >
          </p>
        }

        <div class="line-head line" aria-hidden="true">
          <span i18n>{{ i18n.t('Hàng hóa') }}</span>
          <span i18n>{{ i18n.t('Mã HS') }}</span>
          <span class="xnk-num" i18n>{{ i18n.t('Số lượng') }}</span>
          <span class="xnk-num" i18n>{{ i18n.t('Đơn giá') }}</span>
          <span></span>
        </div>

        <div formArrayName="lines">
          @for (line of lines.controls; track $index; let i = $index) {
            <div class="line" [formGroupName]="i">
              <div>
                <nz-select
                  formControlName="productId"
                  [nzOptions]="productOptions()"
                  nzShowSearch
                  [attr.aria-label]="i18n.t('Hàng hóa dòng') + ' ' + (i + 1)"
                />
                @if (line.controls.productId.touched && line.controls.productId.invalid) {
                  <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn hàng hóa.') }}</small>
                }
              </div>
              <span class="mono" style="padding-top: 6px">{{
                hsCodeOf(line.controls.productId.value)
              }}</span>
              <div>
                <input
                  nz-input
                  formControlName="quantity"
                  inputmode="decimal"
                  class="xnk-num"
                  [attr.aria-label]="i18n.t('Số lượng dòng') + ' ' + (i + 1)"
                />
                @if (line.controls.quantity.touched && line.controls.quantity.invalid) {
                  <small class="error-text" role="alert" i18n>{{
                    i18n.t('Số lượng lớn hơn 0.')
                  }}</small>
                }
              </div>
              <div>
                <input
                  nz-input
                  formControlName="unitPrice"
                  xnkMoney
                  [xnkMoneyScale]="moneyScale()"
                  class="xnk-num"
                  [attr.aria-label]="i18n.t('Đơn giá dòng') + ' ' + (i + 1)"
                />
                @if (line.controls.unitPrice.touched && line.controls.unitPrice.invalid) {
                  <small class="error-text" role="alert" i18n>{{
                    i18n.t('Đơn giá không âm.')
                  }}</small>
                }
              </div>
              @if (!readOnly()) {
                <button
                  nz-button
                  nzType="link"
                  type="button"
                  [disabled]="lines.length === 1"
                  (click)="removeLine(i)"
                  i18n
                >
                  {{ i18n.t('Xóa') }}
                </button>
              } @else {
                <span></span>
              }
            </div>
            <div class="hint" style="margin: -4px 0 12px; text-align: right">
              <span i18n>{{ i18n.t('Thành tiền dòng:') }}</span>
              <span class="xnk-num">{{ lineAmount(i) }}</span>
            </div>
          }
        </div>

        @if (!readOnly()) {
          <div>
            <button nz-button type="button" (click)="addLine()" i18n>
              {{ i18n.t('Thêm dòng hàng') }}
            </button>
          </div>
        }

        <div class="total">
          <span i18n>{{ i18n.t('Tổng tiền') }}</span>
          <span class="xnk-num">{{ total() }}</span>
        </div>
      </form>

      <div class="actions">
        <a nz-button nzType="default" [routerLink]="cancelLink()" i18n>{{ i18n.t('Hủy') }}</a>
        @if (!readOnly()) {
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="saving()"
            (click)="save()"
            i18n
          >
            {{ i18n.t('Lưu nháp') }}
          </button>
        }
      </div>
    }
  `,
})
export class OrderFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có khi mở /orders/:id/edit. Không có khi tạo mới. */
  readonly id = input<string>();

  private readonly api = inject(TRADE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly newTitle = xnkT('Tạo đơn hàng');
  readonly editTitle = xnkT('Sửa đơn hàng');
  readonly importText = xnkT('Nhập');
  readonly exportText = xnkT('Xuất');

  /** Khóa idempotency giữ nguyên qua các lần lưu lại (api-conventions mục 5). */
  private readonly idempotencyKey = crypto.randomUUID();

  readonly isEdit = computed(() => this.id() !== undefined);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly readOnly = signal(false);
  readonly orderNo = signal('');
  readonly breadcrumb = computed(() => [
    xnkT('Nghiệp vụ'),
    xnkT('Đơn hàng'),
    this.isEdit() ? this.orderNo() || this.editTitle : this.newTitle,
  ]);
  readonly cancelLink = computed(() => (this.isEdit() ? ['/orders', this.id()] : ['/orders']));

  readonly contractOptions = signal<{ label: string; value: string }[]>([]);
  readonly productOptions = signal<{ label: string; value: string }[]>([]);
  private readonly hsCodes = signal<Map<string, string>>(new Map());
  private readonly currencyScales = signal<Map<string, number>>(new Map());
  private readonly contracts = signal<Map<string, { currency: string; direction: string }>>(
    new Map(),
  );

  readonly form = this.fb.group({
    contractId: this.fb.control('', Validators.required),
    orderDate: this.fb.control(todayInVietnam(), Validators.required),
    lines: this.fb.array<LineGroup>([]),
  });

  get lines(): FormArray<LineGroup> {
    return this.form.controls.lines;
  }

  /**
   * Giá trị form theo thời gian thực để tính thành tiền xem trước. Đọc getRawValue() vì form.value bỏ
   * các trường bị disable (hợp đồng khi sửa, mọi trường khi chỉ xem); statusChanges báo khi disable.
   */
  private readonly formValue = toSignal(
    merge(this.form.valueChanges, this.form.statusChanges).pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  readonly contract = computed(() => {
    const id = this.formValue().contractId;
    const info = id ? this.contracts().get(id) : undefined;
    return info ? info : null;
  });

  /** Số lẻ của đồng tiền hợp đồng (VND = 0). Null khi chưa chọn hợp đồng: ô không giới hạn. */
  readonly moneyScale = computed(() =>
    this.contract() ? (this.currencyScales().get(this.contract()?.currency ?? '') ?? null) : null,
  );

  private readonly scale = computed(
    () => this.currencyScales().get(this.contract()?.currency ?? '') ?? 2,
  );

  /** Thành tiền từng dòng, làm tròn theo đồng tiền của hợp đồng. Dòng chưa hợp lệ hiện dấu gạch. */
  readonly lineAmounts = computed(() =>
    (this.formValue().lines ?? []).map(
      (l) => lineTotal(l?.quantity ?? '', l?.unitPrice ?? '', this.scale()) ?? null,
    ),
  );

  readonly total = computed(() => {
    const amounts = this.lineAmounts();
    if (amounts.some((a) => a === null)) {
      return '—';
    }
    const sum = sumDecimal(amounts as string[]);
    return sum === null ? '—' : `${formatMoney(sum)} ${this.contract()?.currency ?? ''}`.trim();
  });

  private etag: string | null = null;

  async ngOnInit(): Promise<void> {
    const canWrite = this.access.hasPermission(this.isEdit() ? 'order:update' : 'order:create');
    if (!canWrite) {
      this.form.disable();
      this.readOnly.set(true);
    }
    try {
      const [contracts, products, currencies] = await Promise.all([
        firstValueFrom(
          this.api
            .listContracts({ status: 'APPROVED', limit: 100 })
            .pipe(catchError(() => of({ items: [], nextCursor: null }))),
        ),
        firstValueFrom(
          this.master
            .listProducts({ limit: 100 })
            .pipe(catchError(() => of({ items: [], nextCursor: null }))),
        ),
        firstValueFrom(this.master.listCurrencies().pipe(catchError(() => of([])))),
      ]);
      this.contracts.set(
        new Map(
          contracts.items.map((c) => [c.id, { currency: c.currency, direction: c.direction }]),
        ),
      );
      this.contractOptions.set(
        contracts.items.map((c) => ({ label: `${c.no} · ${c.currency}`, value: c.id })),
      );
      this.productOptions.set(
        products.items.flatMap((p) =>
          p.id ? [{ label: `${p.sku} · ${p.name}`, value: p.id }] : [],
        ),
      );
      this.hsCodes.set(
        new Map(
          products.items.flatMap((p) => (p.id ? [[p.id, p.hsCode] as [string, string]] : [])),
        ),
      );
      this.currencyScales.set(new Map(currencies.map((c) => [c.code, c.scale])));

      if (this.isEdit()) {
        const { value, etag } = await firstValueFrom(this.api.getOrder(this.id() as string));
        this.etag = etag;
        this.orderNo.set(value.no);
        if (value.status !== 'DRAFT' && value.status !== 'REJECTED') {
          this.form.disable();
          this.readOnly.set(true);
        }
        this.form.patchValue({
          contractId: value.contractId,
          orderDate: value.orderDate ?? todayInVietnam(),
        });
        for (const line of value.lines) {
          this.lines.push(
            this.lineGroup({
              productId: line.productId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
            }),
          );
        }
      } else {
        const preset = this.route.snapshot.queryParamMap.get('contractId');
        if (preset) {
          this.form.controls.contractId.setValue(preset);
        }
        const prefill = this.takeOrderDraft();
        if (prefill) {
          this.fromAiDraft = true;
          this.form.patchValue({ contractId: prefill.contractId, orderDate: prefill.orderDate });
          for (const line of prefill.lines) {
            this.lines.push(this.lineGroup(line));
          }
        }
        if (this.lines.length === 0) {
          this.lines.push(this.lineGroup());
        }
      }
      this.loading.set(false);
    } catch {
      this.loadError.set(true);
      this.loading.set(false);
    }
  }

  addLine(): void {
    this.lines.push(this.lineGroup());
  }

  removeLine(index: number): void {
    if (this.lines.length > 1) {
      this.lines.removeAt(index);
    }
  }

  lineAmount(index: number): string {
    const amount = this.lineAmounts()[index];
    return amount ? `${formatMoney(amount)} ${this.contract()?.currency ?? ''}`.trim() : '—';
  }

  hsCodeOf(productId: string): string {
    return this.hsCodes().get(productId) ?? '—';
  }

  async save(): Promise<void> {
    if (this.saving() || this.readOnly()) {
      return;
    }
    this.form.markAllAsTouched();
    if (this.form.invalid || this.lines.length === 0) {
      return;
    }
    this.saving.set(true);
    try {
      const raw = this.form.getRawValue();
      const body: OrderWriteBody = {
        contractId: raw.contractId,
        orderDate: raw.orderDate,
        lines: raw.lines.map((l) => ({
          productId: l.productId,
          quantity: l.quantity.trim(),
          unitPrice: l.unitPrice.trim(),
        })),
        ...(this.fromAiDraft && !this.isEdit() ? { origin: 'AI_DRAFT' as const } : {}),
      };
      let savedId: string;
      if (this.isEdit()) {
        if (!this.etag) {
          // PATCH cần If-Match; không có phiên bản thì không sửa để tránh ghi đè.
          throw new Error('ETAG_MISSING');
        }
        const saved = await firstValueFrom(
          this.api.updateOrder(this.id() as string, this.etag, body),
        );
        savedId = saved.id;
      } else {
        const created = await firstValueFrom(this.api.createOrder(body, this.idempotencyKey));
        savedId = created.id;
      }
      this.message.success(xnkT('Đã lưu đơn hàng.'));
      void this.router.navigate(['/orders', savedId]);
    } catch (err) {
      this.message.error(tradeErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  /** Đọc nháp từ khung chat đúng một lần rồi xóa khóa; sai hình dạng thì bỏ qua. Không ghi nội dung ra log. */
  /** Đặt khi form được nạp từ nháp của Trợ lý XNK; gửi origin=AI_DRAFT để AI không tự duyệt đơn này. */
  private fromAiDraft = false;

  private takeOrderDraft(): OrderPrefill | null {
    try {
      const raw = sessionStorage.getItem(ORDER_DRAFT_STORAGE_KEY);
      sessionStorage.removeItem(ORDER_DRAFT_STORAGE_KEY);
      return parseStoredOrderPrefill(raw);
    } catch {
      return null;
    }
  }

  private lineGroup(value?: { productId: string; quantity: string; unitPrice: string }): LineGroup {
    return this.fb.group({
      productId: this.fb.control(value?.productId ?? '', Validators.required),
      quantity: this.fb.control(value?.quantity ?? '', [Validators.required, quantityValidator]),
      unitPrice: this.fb.control(value?.unitPrice ?? '', [Validators.required, priceValidator]),
    });
  }
}
