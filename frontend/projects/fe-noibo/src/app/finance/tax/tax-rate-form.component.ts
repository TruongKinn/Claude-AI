import { Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { firstValueFrom } from 'rxjs';
import { XnkDatePickerComponent, xnkT, XnkI18n } from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { FINANCE_API } from '../finance.api';
import type { TaxType } from '../finance.models';
import { financeErrorMessage, taxTypeLabel } from '../finance-labels';
import { TAX_RATE_PATTERN, taxRangesOverlap } from './tax.logic';

const TAX_TYPES: readonly TaxType[] = ['IMPORT_DUTY', 'VAT'];

/**
 * Thêm biểu thuế (tax:manage), mở trong modal trên /hs-codes.
 * Khoảng ngày của cùng mã HS và loại thuế không được chồng lấn; màn hình kiểm trước, backend chặn lại (TAX_RATE_OVERLAP).
 */
@Component({
  selector: 'xnk-tax-rate-form',
  imports: [
    XnkDatePickerComponent,
    ReactiveFormsModule,
    RouterLink,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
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
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
      nz-select,
      input[nz-input] {
        width: 100%;
      }
      .wide {
        grid-column: 1 / -1;
      }
      .bar {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
    `,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" class="grid" novalidate>
      <div class="fld wide">
        <span i18n>{{ i18n.t('Mã HS') }}</span>
        <nz-select
          formControlName="hsCode"
          nzShowSearch
          nzServerSearch
          [nzOptions]="hsOptions()"
          (nzOnSearch)="searchHs($event)"
          [nzPlaceHolder]="i18n.t('Tìm mã HS')"
          [attr.aria-label]="i18n.t('Mã HS')"
        />
      </div>
      <div class="fld">
        <span i18n>{{ i18n.t('Loại thuế') }}</span>
        <nz-select formControlName="taxType" [nzOptions]="taxTypeOptions" />
      </div>
      <label>
        <span i18n>{{ i18n.t('Thuế suất (0,1 là 10 %)') }}</span>
        <input
          nz-input
          formControlName="rate"
          inputmode="decimal"
          placeholder="0.1"
          aria-required="true"
        />
      </label>
      <label>
        <span i18n>{{ i18n.t('Hiệu lực từ') }}</span>
        <xnk-date-picker formControlName="effectiveFrom" [ariaLabel]="i18n.t('Hiệu lực từ')" />
      </label>
      <label>
        <span i18n>{{ i18n.t('Hiệu lực đến (để trống là không thời hạn)') }}</span>
        <xnk-date-picker formControlName="effectiveTo" [ariaLabel]="i18n.t('Hiệu lực đến')" />
      </label>
      @if (formError(); as message) {
        <p class="error-text wide" role="alert">{{ message }}</p>
      }
      <div class="wide bar">
        <a nz-button nzType="default" routerLink="/hs-codes" i18n>{{ i18n.t('Hủy') }}</a>
        <button
          nz-button
          nzType="primary"
          type="submit"
          [nzLoading]="busy()"
          [disabled]="busy() || form.invalid"
          i18n
        >
          {{ i18n.t('Lưu biểu thuế') }}
        </button>
      </div>
    </form>
  `,
})
export class TaxRateFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);

  readonly taxTypes = TAX_TYPES;
  readonly taxTypeOptions = TAX_TYPES.map((t) => ({ label: taxTypeLabel(t), value: t }));
  readonly busy = signal(false);
  readonly formError = signal<string | null>(null);
  readonly hsOptions = signal<{ label: string; value: string }[]>([]);

  /** Khóa idempotency cho lần thêm biểu này. */
  private readonly key = crypto.randomUUID();

  readonly form = new FormGroup({
    hsCode: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(16)],
    }),
    taxType: new FormControl<TaxType>('IMPORT_DUTY', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    rate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(TAX_RATE_PATTERN)],
    }),
    effectiveFrom: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    effectiveTo: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.searchHs('');
  }

  taxText(type: TaxType): string {
    return taxTypeLabel(type);
  }

  async searchHs(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.master.listHsCodes(term.trim(), 20));
      const merged = page.items.map((h) => ({
        label: h.description ? `${h.code} · ${h.description}` : h.code,
        value: h.code,
      }));
      const current = this.form.controls.hsCode.value;
      if (current && !merged.some((o) => o.value === current)) {
        merged.unshift({ label: current, value: current });
      }
      this.hsOptions.set(merged);
    } catch {
      // Tìm mã HS lỗi không chặn nhập; backend vẫn kiểm mã.
    }
  }

  save(): void {
    const raw = this.form.getRawValue();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (raw.effectiveTo !== '' && raw.effectiveTo < raw.effectiveFrom) {
      this.formError.set(xnkT('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.'));
      return;
    }
    const candidate = {
      effectiveFrom: raw.effectiveFrom,
      effectiveTo: raw.effectiveTo === '' ? null : raw.effectiveTo,
    };
    this.busy.set(true);
    this.formError.set(null);
    // Kiểm trước chồng lấn trên các biểu cùng mã HS và loại thuế; backend vẫn chặn lại.
    this.api
      .listTaxRates({ hsCode: raw.hsCode.trim(), taxType: raw.taxType, page: 0, size: 100 })
      .subscribe({
        next: (page) => {
          const clash = page.items.find(
            (t) =>
              t.hsCode === raw.hsCode.trim() &&
              t.taxType === raw.taxType &&
              taxRangesOverlap(t, candidate),
          );
          if (clash) {
            this.busy.set(false);
            this.formError.set(financeErrorMessage({ code: 'TAX_RATE_OVERLAP' }));
            return;
          }
          this.submit(raw);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.formError.set(financeErrorMessage(err));
        },
      });
  }

  private submit(raw: {
    hsCode: string;
    taxType: TaxType;
    rate: string;
    effectiveFrom: string;
    effectiveTo: string;
  }): void {
    this.api
      .createTaxRate(
        {
          hsCode: raw.hsCode.trim(),
          taxType: raw.taxType,
          rate: raw.rate.trim(),
          effectiveFrom: raw.effectiveFrom,
          effectiveTo: raw.effectiveTo === '' ? null : raw.effectiveTo,
        },
        this.key,
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(xnkT('Đã thêm biểu thuế.'));
          void this.router.navigateByUrl('/hs-codes');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.formError.set(financeErrorMessage(err));
        },
      });
  }
}
