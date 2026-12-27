import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TopbarComponent, XnkDatePickerComponent, xnkT, XnkI18n } from 'shared-ui';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { FINANCE_API } from '../finance.api';
import type { ExchangeRateItem } from '../finance.models';
import { financeErrorMessage } from '../finance-labels';
import { isCarryOverRate } from './rate.logic';

const RATE_PATTERN = /^\d{1,12}(\.\d{1,8})?$/;

/**
 * Nhập tỷ giá thủ công (rate:manage). Khi chọn đồng tiền và ngày, xem trước tỷ giá áp dụng;
 * nếu đó là tỷ giá mang sang (nguồn lỗi) thì cảnh báo trước khi ghi đè.
 */
@Component({
  selector: 'xnk-rate-form-page',
  imports: [
    XnkDatePickerComponent,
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
        max-width: 800px;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--xnk-space-3) var(--xnk-space-4);
      }
      label {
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
      .notice {
        grid-column: 1 / -1;
        border: 1px solid var(--xnk-status-pending-fg);
        background: var(--xnk-status-pending-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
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
    <xnk-topbar [breadcrumb]="[i18n.t('Danh mục'), i18n.t('Tỷ giá'), i18n.t('Nhập tỷ giá')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Nhập tỷ giá') }}</h1>
    <p class="sub" i18n>
      {{ i18n.t('Tỷ giá nhập tay được đánh dấu là nhập tay và ghi nhận thời điểm nhập.') }}
    </p>

    <section class="card">
      <form [formGroup]="form" (ngSubmit)="save()" class="grid">
        <label>
          <span i18n>{{ i18n.t('Đồng tiền') }}</span>
          <nz-select
            formControlName="currency"
            [nzOptions]="currencyOptions()"
            [nzPlaceHolder]="i18n.t('Chọn đồng tiền')"
            [attr.aria-required]="true"
          />
        </label>
        <label>
          <span i18n>{{ i18n.t('Ngày áp dụng') }}</span>
          <xnk-date-picker formControlName="rateDate" [ariaLabel]="i18n.t('Ngày áp dụng tỷ giá')" />
        </label>
        <label>
          <span i18n>{{ i18n.t('Tỷ giá quy về VND (1 đơn vị ngoại tệ)') }}</span>
          <input
            nz-input
            formControlName="rateToBase"
            inputmode="decimal"
            placeholder="25400.5000"
            aria-required="true"
          />
          @if (form.controls.rateToBase.touched && form.controls.rateToBase.invalid) {
            <small class="error-text" role="alert" i18n>{{
              i18n.t('Nhập số dương, tối đa 8 chữ số thập phân.')
            }}</small>
          }
        </label>

        @if (formError(); as message) {
          <p class="error-text" role="alert" style="grid-column: 1 / -1">{{ message }}</p>
        }

        <div class="bar" style="grid-column: 1 / -1">
          <a nz-button nzType="default" routerLink="/exchange-rates" i18n>{{ i18n.t('Hủy') }}</a>
          <button
            nz-button
            nzType="primary"
            type="submit"
            [nzLoading]="busy()"
            [disabled]="busy() || form.invalid"
            i18n
          >
            {{ i18n.t('Lưu tỷ giá') }}
          </button>
        </div>
      </form>
    </section>
  `,
})
export class RateFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);

  readonly currencies = signal<string[]>([]);
  readonly currencyOptions = computed(() => this.currencies().map((c) => ({ label: c, value: c })));
  readonly busy = signal(false);
  readonly formError = signal<string | null>(null);
  readonly carryOver = signal(false);
  /** Ngày đang dùng tỷ giá mang sang: báo bằng thông báo thay cho banner. */
  private readonly carryHint = computed<string | null>(() =>
    this.carryOver()
      ? this.i18n.t(
          'Ngày này đang dùng tỷ giá mang sang vì nguồn lỗi. Ghi tỷ giá mới sẽ thay thế cách tính đó cho ngày này.',
        )
      : null,
  );
  private readonly carryToast = showStatusNotice(this.carryHint, (text) => ({
    type: 'info',
    text,
  }));

  readonly form = new FormGroup({
    currency: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    rateDate: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    rateToBase: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(RATE_PATTERN)],
    }),
  });

  ngOnInit(): void {
    this.master.listCurrencies().subscribe({
      next: (rows) => this.currencies.set(rows.map((c) => c.code).filter((c) => c !== 'VND')),
      error: () => this.currencies.set([]),
    });
    this.form.controls.currency.valueChanges.subscribe(() => this.preview());
    this.form.controls.rateDate.valueChanges.subscribe(() => this.preview());
  }

  /** Xem trước tỷ giá áp dụng cho đồng tiền và ngày đã chọn, để cảnh báo tỷ giá mang sang. */
  private preview(): void {
    const currency = this.form.controls.currency.value;
    const date = this.form.controls.rateDate.value;
    if (!currency || !date) {
      this.carryOver.set(false);
      return;
    }
    this.api.lookupExchangeRate(currency, date).subscribe({
      next: (rate: ExchangeRateItem) =>
        this.carryOver.set(isCarryOverRate(rate) && rate.rateDate === date),
      error: () => this.carryOver.set(false),
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    this.busy.set(true);
    this.formError.set(null);
    this.api
      .setManualExchangeRate({
        currency: raw.currency,
        rateDate: raw.rateDate,
        rateToBase: raw.rateToBase.trim(),
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(xnkT('Đã lưu tỷ giá.'));
          void this.router.navigate(['/exchange-rates']);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.formError.set(financeErrorMessage(err));
        },
      });
  }
}
