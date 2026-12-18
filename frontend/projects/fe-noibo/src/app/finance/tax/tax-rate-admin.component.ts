import { Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccessContextStore, FilterBarComponent, FilterDef, FilterValues, TopbarComponent } from 'shared-ui';
import { NzMessageService } from 'ng-zorro-antd/message';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { formatDate } from '../../trade/trade-labels';
import { FINANCE_API } from '../finance.api';
import type { TaxRateItem, TaxType } from '../finance.models';
import { financeErrorMessage, taxTypeLabel } from '../finance-labels';
import { TAX_RATE_PATTERN, formatRatePercent, taxRangesOverlap } from './tax.logic';

const PAGE_SIZE = 20;
const TAX_TYPES: readonly TaxType[] = ['IMPORT_DUTY', 'VAT'];

/** Đổi bộ lọc chuỗi sang tham số của master-service. */
export function toTaxRateFilters(values: FilterValues): { hsCode?: string; taxType?: TaxType } {
  return {
    hsCode: values['hsCode']?.trim() || undefined,
    taxType: TAX_TYPES.find((t) => t === values['taxType']),
  };
}

/**
 * Biểu thuế theo mã HS và ngày hiệu lực (tax:read; thêm biểu cần tax:manage).
 * Khoảng ngày của cùng mã HS và loại thuế không được chồng lấn; màn hình kiểm trước, backend chặn lại (TAX_RATE_OVERLAP).
 */
@Component({
  selector: 'xnk-tax-rate-admin-page',
  imports: [ReactiveFormsModule, FilterBarComponent, TopbarComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
        max-width: 880px;
        margin-bottom: var(--xnk-space-4);
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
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
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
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
    <xnk-topbar [breadcrumb]="['Danh mục', 'Mã HS và biểu thuế']">
      <div xnkActions>
        @if (canManage()) {
          <button type="button" class="primary-btn" (click)="toggleForm()" i18n>
            {{ formOpen() ? 'Đóng' : 'Thêm biểu thuế' }}
          </button>
        }
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>Mã HS và biểu thuế</h1>
    <p class="sub" i18n>Thuế suất có ngày hiệu lực. Đơn được tính theo biểu có hiệu lực vào ngày tính thuế.</p>

    @if (formOpen()) {
      <section class="card" aria-labelledby="new-rate-title">
        <h2 id="new-rate-title" style="font-size: var(--xnk-text-md); font-weight: 600; margin: 0 0 12px" i18n>Biểu thuế mới</h2>
        <form [formGroup]="form" (ngSubmit)="save()" class="grid">
          <label>
            <span i18n>Mã HS</span>
            <input class="field" formControlName="hsCode" placeholder="8482.10" aria-required="true" />
          </label>
          <label>
            <span i18n>Loại thuế</span>
            <select class="field" formControlName="taxType">
              @for (t of taxTypes; track t) {
                <option [value]="t">{{ taxText(t) }}</option>
              }
            </select>
          </label>
          <label>
            <span i18n>Thuế suất (0,1 là 10 %)</span>
            <input class="field" formControlName="rate" inputmode="decimal" placeholder="0.1" aria-required="true" />
          </label>
          <label>
            <span i18n>Hiệu lực từ</span>
            <input class="field" type="date" formControlName="effectiveFrom" aria-required="true" />
          </label>
          <label>
            <span i18n>Hiệu lực đến (để trống là không thời hạn)</span>
            <input class="field" type="date" formControlName="effectiveTo" />
          </label>
          @if (formError(); as message) {
            <p class="error-text wide" role="alert">{{ message }}</p>
          }
          <div class="wide bar">
            <button type="submit" class="primary-btn" [disabled]="busy() || form.invalid" i18n>Lưu biểu thuế</button>
          </div>
        </form>
      </section>
    }

    <div class="toolbar">
      <xnk-filter-bar [filters]="filters" (filtersChange)="onFilters($event)" />
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>Không tải được biểu thuế. Thử lại sau.</p>
    }

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col" i18n>Mã HS</th>
            <th scope="col" i18n>Loại thuế</th>
            <th scope="col" class="num" i18n>Thuế suất</th>
            <th scope="col" i18n>Hiệu lực từ</th>
            <th scope="col" i18n>Hiệu lực đến</th>
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track r.id ?? r.hsCode + r.taxType + r.effectiveFrom) {
            <tr>
              <td class="mono">{{ r.hsCode }}</td>
              <td>{{ taxText(r.taxType) }}</td>
              <td class="num xnk-num">{{ percent(r.rate) }}</td>
              <td class="xnk-num">{{ dateText(r.effectiveFrom) }}</td>
              <td class="xnk-num">{{ r.effectiveTo ? dateText(r.effectiveTo) : 'Không thời hạn' }}</td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr><td colspan="5" class="state" i18n>Chưa có biểu thuế phù hợp.</td></tr>
            }
          }
        </tbody>
      </table>
    </div>

    <div class="pager">
      <button type="button" [disabled]="page() === 0 || loading()" (click)="go(page() - 1)" i18n>Trước</button>
      <button type="button" [disabled]="(page() + 1) * PAGE >= total() || loading()" (click)="go(page() + 1)" i18n>Sau</button>
    </div>
  `,
})
export class TaxRateAdminComponent implements OnInit {
  private readonly api = inject(FINANCE_API);
  private readonly access = inject(AccessContextStore);
  private readonly message = inject(NzMessageService);

  readonly PAGE = PAGE_SIZE;
  readonly taxTypes = TAX_TYPES;
  readonly rows = signal<TaxRateItem[]>([]);
  readonly total = signal(0);
  readonly page = signal(0);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly formOpen = signal(false);
  readonly busy = signal(false);
  readonly formError = signal<string | null>(null);
  private filterValues: { hsCode?: string; taxType?: TaxType } = {};

  /** Khóa idempotency cho lần thêm biểu này. */
  private readonly key = crypto.randomUUID();

  readonly canManage = () => this.access.user()?.permissions.includes('tax:manage') ?? false;

  readonly filters: FilterDef[] = [
    { key: 'hsCode', label: $localize`Mã HS (tiền tố)`, type: 'text' },
    {
      key: 'taxType',
      label: $localize`Loại thuế`,
      type: 'select',
      options: TAX_TYPES.map((t) => ({ label: taxTypeLabel(t), value: t })),
    },
  ];

  readonly form = new FormGroup({
    hsCode: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(16)] }),
    taxType: new FormControl<TaxType>('IMPORT_DUTY', { nonNullable: true, validators: [Validators.required] }),
    rate: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(TAX_RATE_PATTERN)] }),
    effectiveFrom: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    effectiveTo: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    this.load();
  }

  onFilters(values: FilterValues): void {
    this.filterValues = toTaxRateFilters(values);
    this.page.set(0);
    this.load();
  }

  go(page: number): void {
    this.page.set(page);
    this.load();
  }

  toggleForm(): void {
    this.formOpen.update((open) => !open);
    this.formError.set(null);
  }

  taxText(type: TaxType): string {
    return taxTypeLabel(type);
  }

  percent(rate: string): string {
    return formatRatePercent(rate);
  }

  dateText(value: string): string {
    return formatDate(value);
  }

  save(): void {
    const raw = this.form.getRawValue();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (raw.effectiveTo !== '' && raw.effectiveTo < raw.effectiveFrom) {
      this.formError.set($localize`Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.`);
      return;
    }
    const candidate = { effectiveFrom: raw.effectiveFrom, effectiveTo: raw.effectiveTo === '' ? null : raw.effectiveTo };
    this.busy.set(true);
    this.formError.set(null);
    // Kiểm trước chồng lấn trên các biểu cùng mã HS và loại thuế; backend vẫn chặn lại.
    this.api.listTaxRates({ hsCode: raw.hsCode.trim(), taxType: raw.taxType, page: 0, size: 100 }).subscribe({
      next: (page) => {
        const clash = page.items.find((t) => t.hsCode === raw.hsCode.trim() && t.taxType === raw.taxType && taxRangesOverlap(t, candidate));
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

  private submit(raw: { hsCode: string; taxType: TaxType; rate: string; effectiveFrom: string; effectiveTo: string }): void {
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
          this.message.success($localize`Đã thêm biểu thuế.`);
          this.formOpen.set(false);
          this.form.reset({ hsCode: '', taxType: 'IMPORT_DUTY', rate: '', effectiveFrom: '', effectiveTo: '' });
          this.load();
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.formError.set(financeErrorMessage(err));
        },
      });
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api.listTaxRates({ ...this.filterValues, page: this.page(), size: PAGE_SIZE }).subscribe({
      next: (res) => {
        this.rows.set(res.items);
        this.total.set(res.totalItems);
        this.loading.set(false);
      },
      error: () => {
        this.rows.set([]);
        this.total.set(0);
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
