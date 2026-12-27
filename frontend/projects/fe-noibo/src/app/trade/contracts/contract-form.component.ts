import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { toSignal } from '@angular/core/rxjs-interop';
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
import { firstValueFrom, catchError, map, merge, of } from 'rxjs';
import {
  AccessContextStore,
  IdempotentAction,
  TopbarComponent,
  XnkDatePickerComponent,
  XnkMoneyInputDirective,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { WorkingBranchStore } from '../../branch/working-branch.store';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { TRADE_API } from '../trade.api';
import { INCOTERMS } from '../models';
import type { ApprovalThreshold, ContractWriteBody, Direction, Incoterm } from '../models';
import { directorCheck, parseDecimal, todayInVietnam } from '../trade.logic';
import { formatMoney, tradeErrorMessage } from '../trade-labels';
import { PaymentTermsEditorComponent } from './payment-terms-editor.component';
import {
  paymentTermsProblem,
  toPaymentTerms,
  toTermDrafts,
  type PaymentTermDraft,
} from './payment-terms.logic';

/** Giá trị phải là số dương, tối đa 4 chữ số thập phân. */
function positiveDecimal(control: AbstractControl): ValidationErrors | null {
  const value = parseDecimal(control.value as string);
  if (value === null) {
    return { decimal: true };
  }
  return value > 0n ? null : { positive: true };
}

/** Hiệu lực đến không được trước hiệu lực từ. */
function validityOrder(group: AbstractControl): ValidationErrors | null {
  const from = group.get('validFrom')?.value as string;
  const to = group.get('validTo')?.value as string;
  return from && to && to < from ? { validityOrder: true } : null;
}

/**
 * Tạo hợp đồng (/contracts/new) hoặc sửa hợp đồng DRAFT, APPROVED (/contracts/:id/edit).
 * Cảnh báo ngưỡng chỉ là ước tính trên giao diện; ngưỡng áp dụng thật là ngưỡng tại thời điểm nộp (backend).
 */
@Component({
  selector: 'xnk-contract-form-page',
  imports: [
    XnkDatePickerComponent,
    XnkMoneyInputDirective,
    ReactiveFormsModule,
    RouterLink,
    TopbarComponent,
    PaymentTermsEditorComponent,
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
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0 var(--xnk-space-6);
      }
      .span-2 {
        grid-column: span 2;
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
        color: var(--xnk-text);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        margin-top: var(--xnk-space-4);
      }
      @media (max-width: 900px) {
        .grid {
          grid-template-columns: 1fr;
        }
        .span-2 {
          grid-column: auto;
        }
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="breadcrumb()" />

    <h1 class="page-title">{{ isEdit() ? editTitle : newTitle }}</h1>

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được hợp đồng. Thử lại sau.') }}
      </p>
    }

    @if (!loading() && !loadError()) {
      <form [formGroup]="form" (ngSubmit)="save()" class="card" novalidate>
        <div class="grid">
          <!-- Field có nz-select không bọc bằng <label>: click vào label chuyển sang ô input bên trong select, làm dropdown mở rồi đóng ngay. -->
          <div class="field">
            <span i18n>{{ i18n.t('Đối tác') }}</span>
            <nz-select
              formControlName="partnerId"
              [nzOptions]="partnerOptions()"
              nzShowSearch
              [attr.aria-label]="i18n.t('Đối tác')"
            />
            @if (form.controls.partnerId.touched && form.controls.partnerId.invalid) {
              <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn đối tác.') }}</small>
            }
          </div>

          <div class="field">
            <span i18n>{{ i18n.t('Chi nhánh') }}</span>
            <nz-select
              formControlName="branchId"
              [nzOptions]="branchOptions()"
              [attr.aria-label]="i18n.t('Chi nhánh')"
            />
            @if (form.controls.branchId.touched && form.controls.branchId.invalid) {
              <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn chi nhánh.') }}</small>
            }
          </div>

          <div class="field">
            <span i18n>{{ i18n.t('Hướng') }}</span>
            <nz-select
              formControlName="direction"
              [nzOptions]="directionOptions"
              [attr.aria-label]="i18n.t('Hướng')"
            />
          </div>

          <div class="field">
            <span i18n>Incoterms</span>
            <nz-select
              formControlName="incoterm"
              [nzOptions]="incotermOptions"
              aria-label="Incoterms"
            />
          </div>

          <label class="field span-2">
            <span i18n>{{ i18n.t('Địa điểm Incoterms') }}</span>
            <input nz-input formControlName="incotermPlace" maxlength="200" />
          </label>

          <div class="field">
            <span i18n>{{ i18n.t('Đồng tiền') }}</span>
            <nz-select
              formControlName="currency"
              [nzOptions]="currencyOptions()"
              [attr.aria-label]="i18n.t('Đồng tiền')"
            />
            @if (form.controls.currency.touched && form.controls.currency.invalid) {
              <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn đồng tiền.') }}</small>
            }
          </div>

          <label class="field">
            <span i18n>{{ i18n.t('Giá trị hợp đồng') }}</span>
            <input
              nz-input
              formControlName="totalValue"
              xnkMoney
              autocomplete="off"
              class="xnk-num"
            />
            @if (form.controls.totalValue.touched && form.controls.totalValue.invalid) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Nhập số lớn hơn 0, tối đa 4 chữ số thập phân.')
              }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Ngày ký') }}</span>
            <xnk-date-picker formControlName="signedDate" [ariaLabel]="i18n.t('Ngày ký')" />
            @if (form.controls.signedDate.touched && form.controls.signedDate.invalid) {
              <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn ngày ký.') }}</small>
            }
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Hiệu lực từ') }}</span>
            <xnk-date-picker formControlName="validFrom" [ariaLabel]="i18n.t('Hiệu lực từ')" />
          </label>

          <label class="field">
            <span i18n>{{ i18n.t('Hiệu lực đến') }}</span>
            <xnk-date-picker formControlName="validTo" [ariaLabel]="i18n.t('Hiệu lực đến')" />
            @if (form.errors?.['validityOrder'] && form.touched) {
              <small class="error-text" role="alert" i18n>{{
                i18n.t('Ngày hết hiệu lực phải sau ngày bắt đầu.')
              }}</small>
            }
          </label>
        </div>
      </form>

      <section class="card">
        <xnk-payment-terms-editor
          [(terms)]="terms"
          [disabled]="readOnly()"
          [showErrors]="submitted()"
        />
      </section>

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
export class ContractFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có khi mở /contracts/:id/edit. Không có khi tạo mới. */
  readonly id = input<string>();

  private readonly api = inject(TRADE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly working = inject(WorkingBranchStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly newTitle = xnkT('Tạo hợp đồng');
  readonly editTitle = xnkT('Sửa hợp đồng');
  readonly directionOptions = [
    { label: xnkT('Nhập'), value: 'IMPORT' },
    { label: xnkT('Xuất'), value: 'EXPORT' },
  ];
  readonly incotermOptions = INCOTERMS.map((t) => ({ label: t, value: t }));

  /** Khóa idempotency của lệnh tạo: giữ khi chưa rõ kết quả, đổi khi server đã từ chối hoặc nội dung khác. */
  private readonly createAction = new IdempotentAction();

  readonly isEdit = computed(() => this.id() !== undefined);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly contractNo = signal('');
  readonly breadcrumb = computed(() => [
    xnkT('Nghiệp vụ'),
    xnkT('Hợp đồng'),
    this.isEdit() ? this.contractNo() || this.newTitle : this.newTitle,
  ]);
  readonly readOnly = signal(false);
  /** Hợp đồng không sửa được và hợp đồng cần Giám đốc duyệt: báo bằng thông báo thay cho banner. */
  private readonly readOnlyHint = computed<string | null>(() =>
    this.readOnly() ? xnkT('Hợp đồng ở trạng thái này không sửa được.') : null,
  );
  private readonly directorHint = computed<string | null>(() =>
    this.director().required
      ? `${xnkT('Hợp đồng này cần Giám đốc XNK duyệt.')} ${xnkT('Giá trị đạt hoặc vượt ngưỡng hiện hành:')} ${this.thresholdText()} ${xnkT('Hệ thống xác định lại ngưỡng khi bạn nộp duyệt.')}`
      : null,
  );
  private readonly readOnlyToast = showStatusNotice(this.readOnlyHint, (text) => ({
    type: 'info',
    text,
  }));
  private readonly directorToast = showStatusNotice(this.directorHint, (text) => ({
    type: 'warning',
    text,
  }));
  readonly cancelLink = computed(() =>
    this.isEdit() ? ['/contracts', this.id()] : ['/contracts'],
  );

  readonly partnerOptions = signal<{ label: string; value: string }[]>([]);
  readonly currencyOptions = signal<{ label: string; value: string }[]>([]);
  readonly branchOptions = computed(() =>
    this.working.allowed().flatMap((b) => (b.id ? [{ label: b.name, value: b.id }] : [])),
  );
  readonly thresholds = signal<ApprovalThreshold[]>([]);

  /** Các đợt thanh toán đang nhập. Khi sửa phải nạp đủ: backend thay toàn bộ danh sách khi lưu. */
  readonly terms = signal<PaymentTermDraft[]>([]);
  readonly submitted = signal(false);

  readonly form = this.fb.group(
    {
      partnerId: this.fb.control('', Validators.required),
      branchId: this.fb.control(this.working.selectedId() ?? '', Validators.required),
      direction: this.fb.control<Direction>('IMPORT', Validators.required),
      incoterm: this.fb.control<Incoterm>('FOB', Validators.required),
      incotermPlace: this.fb.control(''),
      currency: this.fb.control('', [Validators.required, Validators.pattern(/^[A-Z]{3}$/)]),
      totalValue: this.fb.control('', [Validators.required, positiveDecimal]),
      signedDate: this.fb.control('', Validators.required),
      validFrom: this.fb.control(''),
      validTo: this.fb.control(''),
    },
    { validators: validityOrder },
  );

  /**
   * Giá trị form theo thời gian thực, để cảnh báo ngưỡng cập nhật khi người dùng gõ. Đọc getRawValue() vì
   * form.value bỏ các trường đã disable (khi chỉ xem); statusChanges báo khi disable.
   */
  private readonly formValue = toSignal(
    merge(this.form.valueChanges, this.form.statusChanges).pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  /** Cảnh báo ngưỡng: chỉ tính khi đủ tiền tệ và giá trị hợp lệ. Ngày so sánh là hôm nay (giờ Việt Nam). */
  readonly director = computed(() => {
    const v = this.formValue();
    const none = { required: false, threshold: null as ApprovalThreshold | null };
    if (!v.currency || !v.totalValue || parseDecimal(v.totalValue) === null) {
      return none;
    }
    return directorCheck(v.totalValue, v.currency, todayInVietnam(), this.thresholds());
  });

  readonly thresholdText = computed(() => {
    const t = this.director().threshold;
    return t ? `${formatMoney(t.amount)} ${t.currency}` : '';
  });

  private etag: string | null = null;

  async ngOnInit(): Promise<void> {
    if (!this.access.hasPermission(this.isEdit() ? 'contract:update' : 'contract:create')) {
      this.form.disable();
      this.readOnly.set(true);
    }
    try {
      const [partners, currencies, thresholds] = await Promise.all([
        firstValueFrom(
          this.master
            .listPartners({ limit: 100 })
            .pipe(catchError(() => of({ items: [], nextCursor: null }))),
        ),
        firstValueFrom(this.master.listCurrencies().pipe(catchError(() => of([])))),
        firstValueFrom(this.api.listApprovalThresholds().pipe(catchError(() => of([])))),
      ]);
      this.partnerOptions.set(
        partners.items.map((p) => ({ label: `${p.name} (${p.code})`, value: p.id })),
      );
      this.currencyOptions.set(currencies.map((c) => ({ label: c.code, value: c.code })));
      this.thresholds.set(thresholds);

      if (this.isEdit()) {
        const { value, etag } = await firstValueFrom(this.api.getContract(this.id() as string));
        this.etag = etag;
        this.contractNo.set(value.no);
        if (value.status !== 'DRAFT' && value.status !== 'APPROVED') {
          this.form.disable();
          this.readOnly.set(true);
        }
        this.form.patchValue({
          partnerId: value.partnerId,
          branchId: value.branchId,
          direction: value.direction,
          incoterm: value.incoterm,
          incotermPlace: value.incotermPlace ?? '',
          currency: value.currency,
          totalValue: value.totalValue,
          signedDate: value.signedDate,
          validFrom: value.validFrom ?? '',
          validTo: value.validTo ?? '',
        });
        this.terms.set(toTermDrafts(value.paymentTerms));
      }
      this.loading.set(false);
    } catch {
      this.loadError.set(true);
      this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    if (this.saving() || this.readOnly()) {
      return;
    }
    this.form.markAllAsTouched();
    this.submitted.set(true);
    if (this.form.invalid || paymentTermsProblem(this.terms()) !== null) {
      return;
    }
    this.saving.set(true);
    try {
      const raw = this.form.getRawValue();
      const body: ContractWriteBody = {
        partnerId: raw.partnerId,
        branchId: raw.branchId,
        direction: raw.direction,
        incoterm: raw.incoterm,
        incotermPlace: raw.incotermPlace.trim() || undefined,
        currency: raw.currency,
        totalValue: raw.totalValue.trim(),
        signedDate: raw.signedDate,
        validFrom: raw.validFrom || undefined,
        validTo: raw.validTo || undefined,
        paymentTerms: toPaymentTerms(this.terms()),
      };
      let savedId: string;
      if (this.isEdit()) {
        if (!this.etag) {
          // PATCH cần If-Match; không có phiên bản thì không sửa để tránh ghi đè.
          throw new Error('ETAG_MISSING');
        }
        const saved = await firstValueFrom(
          this.api.updateContract(this.id() as string, this.etag, body),
        );
        savedId = saved.id;
      } else {
        const key = this.createAction.keyFor(JSON.stringify(body));
        const created = await firstValueFrom(this.api.createContract(body, key));
        this.createAction.succeeded();
        savedId = created.id;
      }
      this.message.success(xnkT('Đã lưu hợp đồng.'));
      void this.router.navigate(['/contracts', savedId]);
    } catch (err) {
      if (!this.isEdit()) {
        this.createAction.failed(err);
      }
      this.message.error(tradeErrorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
