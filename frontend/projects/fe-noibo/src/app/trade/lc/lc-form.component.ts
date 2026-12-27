import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { catchError, firstValueFrom, of } from 'rxjs';
import {
  AccessContextStore,
  IdempotentAction,
  TopbarComponent,
  XnkDatePickerComponent,
  XnkI18n,
  XnkMoneyInputDirective,
  xnkT,
} from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import type { ContractItem, OrderItem } from '../models';
import { TRADE_API } from '../trade.api';
import { tradeErrorMessage } from '../trade-labels';
import {
  canEditLc,
  isLcAmountValid,
  lcDateProblem,
  toLcWriteBody,
  type LcFormValue,
} from './lc.logic';

const notBlank = (control: AbstractControl): ValidationErrors | null =>
  (control.value as string).trim() === '' ? { required: true } : null;
const positiveAmount = (control: AbstractControl): ValidationErrors | null =>
  isLcAmountValid(control.value as string) ? null : { amount: true };
const presentationRange = (control: AbstractControl): ValidationErrors | null => {
  const text = (control.value as string).trim();
  return /^\d{1,2}$/.test(text) && Number(text) >= 1 && Number(text) <= 90 ? null : { range: true };
};
const dateOrder = (group: AbstractControl): ValidationErrors | null => {
  const problem = lcDateProblem(group.getRawValue() as LcFormValue);
  return problem ? { [problem]: true } : null;
};

/**
 * Tạo L/C (/letters-of-credit/new) hoặc sửa L/C DRAFT, ISSUED (/letters-of-credit/:id/edit).
 * Chỉ chọn được hợp đồng đã duyệt; đồng tiền theo hợp đồng. Khi sửa không đổi được hợp đồng.
 */
@Component({
  selector: 'xnk-lc-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    TopbarComponent,
    XnkDatePickerComponent,
    XnkMoneyInputDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0 var(--xnk-space-6);
      }
      .wide {
        grid-column: 1 / -1;
      }
      nz-select,
      input[nz-input] {
        width: 100%;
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
      .notice {
        border: 1px solid var(--xnk-status-pending-fg);
        background: var(--xnk-status-pending-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
      @media (max-width: 900px) {
        .grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="breadcrumb()" />
    <h1 class="page-title">{{ title() }}</h1>

    @if (loadError()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được L/C. Thử lại sau.') }}</p>
    } @else if (loading()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" class="card" novalidate>
        <div class="grid">
          <label class="field">
            <span i18n>{{ i18n.t('Số L/C') }}</span>
            <input nz-input formControlName="lcNo" maxlength="50" autocomplete="off" />
            @if (invalid('lcNo')) {
              <small class="error-text" role="alert" i18n>{{ i18n.t('Nhập số L/C.') }}</small>
            }
          </label>

          <!-- Field có nz-select không bọc bằng <label>: xem ghi chú ở contract-form. -->
          <div class="field">
            <span i18n>{{ i18n.t('Hợp đồng') }}</span>
            <nz-select
              formControlName="contractId"
              [nzOptions]="contractOptions()"
              nzShowSearch
              [nzNotFoundContent]="i18n.t('Không có hợp đồng đã duyệt.')"
              [attr.aria-label]="i18n.t('Hợp đồng')"
              (ngModelChange)="onContract($event)"
            />
            @if (invalid('contractId')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Chọn hợp đồng đã duyệt.')
              }}</small>
            }
          </div>

          <div class="field">
            <span i18n>{{ i18n.t('Đơn hàng (không bắt buộc)') }}</span>
            <nz-select
              formControlName="orderId"
              [nzOptions]="orderOptions()"
              nzAllowClear
              [attr.aria-label]="i18n.t('Đơn hàng (không bắt buộc)')"
            />
            <small class="hint" i18n>{{
              i18n.t('Gắn đơn để ngày giao hàng được tự điền từ lô hàng của đơn đó.')
            }}</small>
          </div>

          <label class="field">
            <span i18n>{{ i18n.t('Ngân hàng phát hành') }}</span>
            <input nz-input formControlName="issuingBank" maxlength="200" />
            @if (invalid('issuingBank')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Nhập ngân hàng phát hành.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Ngân hàng thông báo') }}</span>
            <input nz-input formControlName="advisingBank" maxlength="200" />
          </label>

          <label class="field">
            <span>{{ amountLabel() }}</span>
            <input nz-input formControlName="amount" xnkMoney autocomplete="off" class="xnk-num" />
            @if (invalid('amount')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Nhập số lớn hơn 0, tối đa 4 chữ số thập phân.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Dung sai giá trị (%)') }}</span>
            <input
              nz-input
              formControlName="tolerancePercent"
              inputmode="decimal"
              maxlength="5"
              class="xnk-num"
            />
            @if (invalid('tolerancePercent')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Nhập số dưới 100, tối đa 2 chữ số thập phân.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Ngày phát hành') }}</span>
            <xnk-date-picker formControlName="issueDate" [ariaLabel]="i18n.t('Ngày phát hành')" />
            @if (invalid('issueDate')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Chọn ngày phát hành.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Ngày hết hạn L/C') }}</span>
            <xnk-date-picker
              formControlName="expiryDate"
              [ariaLabel]="i18n.t('Ngày hết hạn L/C')"
            />
            @if (invalid('expiryDate')) {
              <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn ngày hết hạn.') }}</small>
            } @else if (form.hasError('EXPIRY_BEFORE_ISSUE')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Ngày hết hạn không được trước ngày phát hành.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Hạn giao hàng') }}</span>
            <xnk-date-picker
              formControlName="latestShipmentDate"
              [ariaLabel]="i18n.t('Hạn giao hàng')"
            />
            @if (invalid('latestShipmentDate')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Chọn hạn giao hàng.')
              }}</small>
            } @else if (form.hasError('SHIPMENT_AFTER_EXPIRY')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Hạn giao hàng không được sau ngày hết hạn L/C.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Số ngày xuất trình chứng từ') }}</span>
            <input
              nz-input
              formControlName="presentationDays"
              inputmode="numeric"
              maxlength="2"
              class="xnk-num"
            />
            @if (invalid('presentationDays')) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Nhập số nguyên từ 1 đến 90.')
              }}</small>
            } @else {
              <small class="hint" i18n>{{
                i18n.t('Tính từ ngày giao hàng, không vượt quá ngày hết hạn L/C.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Ngày giao hàng thực tế') }}</span>
            <xnk-date-picker
              formControlName="shippedDate"
              [ariaLabel]="i18n.t('Ngày giao hàng thực tế')"
            />
            <small class="hint" i18n>{{
              i18n.t('Để trống nếu chưa giao; hệ thống tự điền khi lô hàng khởi hành.')
            }}</small>
          </label>

          <label class="field wide">
            <span i18n>{{ i18n.t('Ghi chú') }}</span>
            <textarea nz-input formControlName="note" rows="3" maxlength="1000"></textarea>
          </label>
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
            {{ i18n.t('Lưu L/C') }}
          </button>
        }
      </div>
    }
  `,
})
export class LcFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có khi mở /letters-of-credit/:id/edit. Không có khi tạo mới. */
  readonly id = input<string>();

  private readonly api = inject(TRADE_API);
  private readonly access = inject(AccessContextStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Khóa idempotency của lệnh tạo: giữ khi chưa rõ kết quả, đổi khi server đã từ chối hoặc nội dung khác. */
  private readonly createAction = new IdempotentAction();
  private etag: string | null = null;

  readonly isEdit = computed(() => this.id() !== undefined);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly readOnly = signal(false);
  private readonly readOnlyHint = computed<string | null>(() =>
    this.readOnly() ? xnkT('Chỉ sửa được L/C ở trạng thái Nháp hoặc Đã phát hành.') : null,
  );
  private readonly readOnlyToast = showStatusNotice(this.readOnlyHint, (text) => ({
    type: 'info',
    text,
  }));
  readonly currency = signal('');
  readonly title = computed(() => (this.isEdit() ? xnkT('Sửa L/C') : xnkT('Tạo L/C')));
  readonly breadcrumb = computed(() => [
    xnkT('Nghiệp vụ'),
    xnkT('Thư tín dụng (L/C)'),
    this.title(),
  ]);
  readonly cancelLink = computed(() =>
    this.isEdit() ? ['/letters-of-credit', this.id()] : ['/letters-of-credit'],
  );
  readonly amountLabel = computed(() =>
    this.currency()
      ? xnkT('Giá trị L/C ({currency})', { currency: this.currency() })
      : xnkT('Giá trị L/C'),
  );

  private readonly contracts = signal<Pick<ContractItem, 'id' | 'no' | 'currency'>[]>([]);
  readonly contractOptions = computed(() =>
    this.contracts().map((c) => ({ label: `${c.no} (${c.currency})`, value: c.id })),
  );
  readonly orderOptions = signal<{ label: string; value: string }[]>([]);

  readonly form = this.fb.group(
    {
      lcNo: ['', notBlank],
      contractId: ['', Validators.required],
      orderId: [''],
      issuingBank: ['', notBlank],
      advisingBank: [''],
      amount: ['', positiveAmount],
      tolerancePercent: ['', Validators.pattern(/^\s*\d{1,2}(\.\d{1,2})?\s*$/)],
      issueDate: ['', Validators.required],
      expiryDate: ['', Validators.required],
      latestShipmentDate: ['', Validators.required],
      presentationDays: ['21', presentationRange],
      shippedDate: [''],
      note: [''],
    },
    { validators: dateOrder },
  );

  async ngOnInit(): Promise<void> {
    if (!this.access.hasPermission('lc:manage')) {
      this.lock();
    }
    try {
      if (this.isEdit()) {
        await this.loadExisting(this.id() as string);
      } else {
        const page = await firstValueFrom(
          this.api.listContracts({ status: 'APPROVED', limit: 100 }),
        );
        this.contracts.set(page.items);
      }
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  invalid(name: keyof LcFormValue): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  /** Đổi hợp đồng: đồng tiền theo hợp đồng mới, đơn đã chọn không còn đúng nên bỏ. */
  onContract(contractId: string): void {
    if (this.isEdit()) {
      return;
    }
    this.currency.set(this.contracts().find((c) => c.id === contractId)?.currency ?? '');
    this.form.controls.orderId.setValue('');
    void this.loadOrders(contractId);
  }

  async save(): Promise<void> {
    if (this.saving() || this.readOnly()) {
      return;
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    this.saving.set(true);
    try {
      const body = toLcWriteBody(this.form.getRawValue());
      let saved;
      if (this.isEdit()) {
        if (!this.etag) {
          throw new Error('ETAG_MISSING');
        }
        saved = await firstValueFrom(
          this.api.updateLetterOfCredit(this.id() as string, this.etag, body),
        );
      } else {
        saved = await firstValueFrom(
          this.api.createLetterOfCredit(body, this.createAction.keyFor(JSON.stringify(body))),
        );
        this.createAction.succeeded();
      }
      this.message.success(xnkT('Đã lưu L/C.'));
      void this.router.navigate(['/letters-of-credit', saved.id]);
    } catch (err) {
      if (!this.isEdit()) {
        this.createAction.failed(err);
      }
      this.message.error(tradeErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  private async loadExisting(id: string): Promise<void> {
    const { value, etag } = await firstValueFrom(this.api.getLetterOfCredit(id));
    this.etag = etag;
    this.currency.set(value.currency);
    this.contracts.set([{ id: value.contractId, no: value.contractNo, currency: value.currency }]);
    this.form.setValue({
      lcNo: value.lcNo,
      contractId: value.contractId,
      orderId: value.orderId ?? '',
      issuingBank: value.issuingBank,
      advisingBank: value.advisingBank ?? '',
      amount: value.amount,
      tolerancePercent: value.tolerancePercent ?? '',
      issueDate: value.issueDate,
      expiryDate: value.expiryDate,
      latestShipmentDate: value.latestShipmentDate,
      presentationDays: String(value.presentationDays),
      shippedDate: value.shippedDate ?? '',
      note: value.note ?? '',
    });
    this.form.controls.contractId.disable();
    if (!canEditLc(value.status)) {
      this.lock();
    }
    await this.loadOrders(value.contractId, value.orderId);
  }

  /** Đơn của hợp đồng, bỏ đơn đã hủy hoặc bị từ chối. Đơn đang gắn luôn có mặt để không mất khi lưu lại. */
  private async loadOrders(contractId: string, linkedId?: string | null): Promise<void> {
    this.orderOptions.set([]);
    if (!contractId) {
      return;
    }
    const page = await firstValueFrom(
      this.api
        .listOrders({ contractId, limit: 100 })
        .pipe(catchError(() => of({ items: [] as OrderItem[], nextCursor: null }))),
    );
    if (this.form.controls.contractId.value !== contractId) {
      return;
    }
    const options = page.items
      .filter((o) => o.id === linkedId || (o.status !== 'CANCELLED' && o.status !== 'REJECTED'))
      .map((o) => ({ label: o.no, value: o.id }));
    if (linkedId && !options.some((o) => o.value === linkedId)) {
      options.unshift({ label: linkedId.slice(0, 8), value: linkedId });
    }
    this.orderOptions.set(options);
  }

  private lock(): void {
    this.form.disable();
    this.readOnly.set(true);
  }
}
