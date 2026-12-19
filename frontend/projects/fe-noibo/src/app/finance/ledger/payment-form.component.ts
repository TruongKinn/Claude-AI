import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TopbarComponent, XnkDatePickerComponent, xnkT, XnkI18n } from 'shared-ui';
import { WorkingBranchStore } from '../../branch/working-branch.store';
import { NzMessageService } from 'ng-zorro-antd/message';
import { PartnerDirectory } from '../../shared/partner-directory';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { FINANCE_API } from '../finance.api';
import type { AccountItem, ExchangeRateItem } from '../finance.models';
import { financeErrorMessage } from '../finance-labels';
import { isCarryOverRate } from '../rates/rate.logic';
import {
  AMOUNT_PATTERN,
  CURRENCY_PATTERN,
  type AllocationError,
  type PaymentHeaderError,
  allocatedTotal,
  checkAllocations,
  checkPaymentHeader,
  normalizeCurrency,
  paymentDirectionFor,
  unallocatedRemainder,
} from './ledger.logic';
import { formatMoney } from '../../trade/trade-labels';

const OPEN_STATUSES = ['OPEN', 'PARTIAL'];

/** Thông báo cho lỗi ở phần đầu phiếu thanh toán. */
export function paymentHeaderErrorText(error: PaymentHeaderError): string {
  switch (error) {
    case 'PARTNER_REQUIRED':
      return xnkT('Chọn đối tác.');
    case 'BRANCH_REQUIRED':
      return xnkT('Chọn chi nhánh.');
    case 'CURRENCY_INVALID':
      return xnkT('Đồng tiền gồm 3 chữ cái, ví dụ USD.');
    case 'AMOUNT_INVALID':
      return xnkT('Nhập số tiền thanh toán hợp lệ, tối đa 4 chữ số thập phân.');
    case 'PAID_AT_REQUIRED':
      return xnkT('Chọn ngày thanh toán.');
  }
}

/** Thông báo cho lỗi phân bổ phía trình duyệt. */
export function allocationErrorText(error: AllocationError): string {
  switch (error) {
    case 'NO_LINES':
      return xnkT('Thêm ít nhất một khoản phân bổ.');
    case 'MISSING_ACCOUNT':
      return xnkT('Chọn khoản công nợ cho mỗi dòng phân bổ.');
    case 'NON_POSITIVE':
      return xnkT('Số tiền phân bổ phải lớn hơn 0.');
    case 'INVALID_AMOUNT':
      return xnkT('Số tiền không hợp lệ, tối đa 4 chữ số thập phân.');
    case 'EXCEEDS_PAYMENT':
      return xnkT('Tổng phân bổ vượt số tiền thanh toán.');
    case 'EXCEEDS_OUTSTANDING':
      return xnkT('Số phân bổ vượt số còn lại của khoản công nợ.');
  }
}

/**
 * Ghi nhận thanh toán thủ công và phân bổ vào công nợ (payment:record). Phân bổ không vượt số tiền thanh toán,
 * mỗi dòng không vượt số còn lại. Tỷ giá ngày thanh toán là tỷ giá mang sang thì cảnh báo.
 */
@Component({
  selector: 'xnk-payment-form-page',
  imports: [XnkDatePickerComponent, ReactiveFormsModule, RouterLink, TopbarComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
        max-width: 860px;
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
        min-width: 0;
      }
      .wide {
        grid-column: 1 / -1;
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
        align-items: center;
        flex-wrap: wrap;
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Quản lý'), i18n.t('Công nợ'), i18n.t('Ghi thanh toán')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Ghi thanh toán') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Phân bổ số tiền thanh toán vào các khoản công nợ còn mở. Tổng phân bổ không vượt số tiền.') }}</p>

    <section class="card">
      <form [formGroup]="form" (ngSubmit)="save()" class="grid">
        <label>
          <span i18n>{{ i18n.t('Đối tác') }}</span>
          <select class="field" formControlName="partnerId" aria-required="true">
            <option value="" i18n>{{ i18n.t('Chọn đối tác') }}</option>
            @for (p of partners.options(); track p.value) {
              <option [value]="p.value">{{ p.label }}</option>
            }
          </select>
        </label>
        <label>
          <span i18n>{{ i18n.t('Chi nhánh') }}</span>
          <select class="field" formControlName="branchId" aria-required="true">
            <option value="" i18n>{{ i18n.t('Chọn chi nhánh') }}</option>
            @for (b of branches(); track b.id) {
              <option [value]="b.id">{{ b.name }}</option>
            }
          </select>
        </label>
        <label>
          <span i18n>{{ i18n.t('Đồng tiền (ví dụ USD)') }}</span>
          <input class="field" style="text-transform: uppercase" formControlName="currency" maxlength="3" autocomplete="off" aria-required="true" (input)="onCurrencyInput()" />
        </label>
        <label>
          <span i18n>{{ i18n.t('Số tiền thanh toán') }}</span>
          <input class="field" formControlName="amount" inputmode="decimal" placeholder="0.0000" aria-required="true" />
        </label>
        <label>
          <span i18n>{{ i18n.t('Ngày thanh toán') }}</span>
          <xnk-date-picker formControlName="paidAt" [ariaLabel]="i18n.t('Ngày thanh toán')" />
        </label>
        <label>
          <span i18n>{{ i18n.t('Hướng') }}</span>
          <input class="field" [value]="directionText()" disabled />
        </label>

        @if (carryOver()) {
          <div class="notice" role="status" i18n>
            {{ i18n.t('Ngày thanh toán dùng tỷ giá mang sang vì nguồn lỗi. Quy đổi VND của khoản này sẽ dùng tỷ giá đó.') }}
          </div>
        }

        @if (noOpenItems()) {
          <div class="notice" role="status" i18n>
            {{ i18n.t('Đối tác này không có khoản công nợ còn mở bằng đồng tiền đã chọn, nên chưa có khoản nào để phân bổ.') }}
          </div>
        }

        <div class="wide">
          <h2 style="font-size: var(--xnk-text-md); font-weight: 600; margin: 8px 0" i18n>{{ i18n.t('Phân bổ vào khoản công nợ') }}</h2>
          <table style="width: 100%; border-collapse: collapse">
            <thead>
              <tr>
                <th scope="col" style="text-align: left" i18n>{{ i18n.t('Khoản công nợ') }}</th>
                <th scope="col" style="text-align: left" i18n>{{ i18n.t('Còn lại') }}</th>
                <th scope="col" style="text-align: left" i18n>{{ i18n.t('Số tiền phân bổ') }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody formArrayName="allocations">
              @for (row of allocations.controls; track $index; let idx = $index) {
                <tr [formGroupName]="idx">
                  <td>
                    <select class="field" formControlName="accountItemId" [attr.aria-label]="i18n.t('Khoản công nợ')">
                      <option value="" i18n>{{ i18n.t('Chọn khoản') }}</option>
                      @for (o of openItems(); track o.id) {
                        <option [value]="o.id">{{ kindText(o) }} · {{ o.currency }} · {{ o.id.slice(0, 8) }}</option>
                      }
                    </select>
                  </td>
                  <td class="xnk-num">{{ outstandingOf(row.controls.accountItemId.value) }}</td>
                  <td><input class="field" formControlName="amount" inputmode="decimal" [attr.aria-label]="i18n.t('Số tiền phân bổ')" /></td>
                  <td><button type="button" class="link" style="background: none; border: 0; cursor: pointer" (click)="removeLine(idx)" i18n>{{ i18n.t('Xóa') }}</button></td>
                </tr>
              }
            </tbody>
          </table>
          <button type="button" class="ghost-btn" style="margin-top: 8px" (click)="addLine()" i18n>{{ i18n.t('Thêm dòng phân bổ') }}</button>
        </div>

        <div class="wide" style="display: flex; gap: 24px" aria-live="polite">
          <span i18n>{{ i18n.t('Tổng phân bổ:') }} <strong class="xnk-num">{{ totalText() }}</strong></span>
          <span i18n>{{ i18n.t('Chưa phân bổ:') }} <strong class="xnk-num">{{ remainderText() }}</strong></span>
        </div>

        @if (formError(); as message) {
          <p class="error-text wide" role="alert">{{ message }}</p>
        }

        <div class="wide bar">
          <a class="ghost-btn" routerLink="/cong-no" i18n>{{ i18n.t('Hủy') }}</a>
          <button type="submit" class="primary-btn" [disabled]="busy()" i18n>{{ i18n.t('Ghi thanh toán') }}</button>
        </div>
      </form>
    </section>
  `,
})
export class PaymentFormComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Khoản công nợ được mở từ chi tiết (?accountItemId=...). */
  readonly accountItemId = input<string>();

  private readonly api = inject(FINANCE_API);
  readonly partners = inject(PartnerDirectory);
  private readonly working = inject(WorkingBranchStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);

  /** Khóa idempotency cho lượt ghi này; giữ nguyên khi thử lại. */
  private readonly key = crypto.randomUUID();

  readonly busy = signal(false);
  readonly formError = signal<string | null>(null);
  readonly carryOver = signal(false);
  readonly openItems = signal<AccountItem[]>([]);
  /** Đã tải xong danh sách khoản công nợ cho đối tác và đồng tiền hợp lệ mà không có khoản nào còn mở. */
  readonly noOpenItems = signal(false);
  /** Đã bấm ghi ít nhất một lần: từ đó thông báo lỗi cập nhật theo từng thay đổi trên form. */
  private attempted = false;
  readonly branches = computed(() => this.working.allowed().filter((b) => b.id !== undefined).map((b) => ({ id: b.id as string, name: b.name })));

  readonly form = new FormGroup({
    partnerId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    branchId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    currency: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(CURRENCY_PATTERN)] }),
    amount: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(AMOUNT_PATTERN)] }),
    paidAt: new FormControl(new Date().toISOString().slice(0, 10), { nonNullable: true, validators: [Validators.required] }),
    allocations: new FormArray<FormGroup<{ accountItemId: FormControl<string>; amount: FormControl<string> }>>([]),
  });

  /** Hướng thanh toán theo loại khoản đã chọn; mặc định phải thu (IN). */
  readonly direction = signal<'IN' | 'OUT'>('IN');

  readonly allocations = this.form.controls.allocations;

  /** Số còn lại theo id khoản công nợ đang mở, để kiểm tra từng dòng. */
  readonly outstandingById = computed(() => Object.fromEntries(this.openItems().map((o) => [o.id, o.outstandingAmount])) as Record<string, string>);

  readonly allocationLines = signal<{ accountItemId: string; amount: string }[]>([]);

  readonly lineError = computed<AllocationError | null>(() => {
    const lines = this.allocationLines();
    return checkAllocations(this.form.controls.amount.value, lines, this.outstandingById());
  });

  /** Lý do chưa ghi được (tiếng Việt), null nếu hợp lệ. Dùng khi bấm ghi, không khóa nút để người dùng thấy lý do. */
  problemText(): string | null {
    const header = checkPaymentHeader(this.form.getRawValue());
    if (header) {
      return paymentHeaderErrorText(header);
    }
    const lines = this.lineError();
    return lines ? allocationErrorText(lines) : null;
  }

  readonly totalText = computed(() => {
    const total = allocatedTotal(this.allocationLines());
    return total === null ? '—' : formatMoney(total);
  });

  readonly remainderText = computed(() => {
    const r = unallocatedRemainder(this.form.controls.amount.value || '0', this.allocationLines());
    return r === null ? '—' : formatMoney(r);
  });

  readonly directionText = computed(() => (this.direction() === 'IN' ? xnkT('Thu tiền (phải thu)') : xnkT('Chi tiền (phải trả)')));

  ngOnInit(): void {
    this.partners.load();
    this.form.valueChanges.subscribe(() => {
      this.allocationLines.set(this.readLines());
      if (this.attempted && !this.busy()) {
        this.formError.set(this.problemText());
      }
    });
    this.form.controls.partnerId.valueChanges.subscribe(() => this.refreshOpenItems());
    this.form.controls.currency.valueChanges.subscribe(() => {
      this.refreshOpenItems();
      this.previewRate();
    });
    this.form.controls.paidAt.valueChanges.subscribe(() => this.previewRate());
    this.addLine();
    const id = this.accountItemId();
    if (id) {
      this.api.getAccountItem(id).subscribe({
        next: (item) => {
          this.form.patchValue({ partnerId: item.partnerId, currency: item.currency });
          this.direction.set(paymentDirectionFor(item.kind));
          this.allocations.at(0).patchValue({ accountItemId: item.id, amount: item.outstandingAmount });
          this.form.controls.amount.setValue(item.outstandingAmount);
        },
        error: () => this.formError.set(financeErrorMessage(null)),
      });
    }
  }

  kindText(item: AccountItem): string {
    return item.kind === 'AR' ? xnkT('Phải thu') : xnkT('Phải trả');
  }

  outstandingOf(id: string): string {
    const v = this.outstandingById()[id];
    return v === undefined ? '—' : formatMoney(v);
  }

  addLine(): void {
    this.allocations.push(new FormGroup({ accountItemId: new FormControl('', { nonNullable: true }), amount: new FormControl('', { nonNullable: true }) }));
  }

  removeLine(index: number): void {
    this.allocations.removeAt(index);
  }

  /** Gõ đồng tiền chữ thường ("usd") thì tự đổi thành chữ hoa để khớp định dạng yêu cầu. */
  onCurrencyInput(): void {
    const control = this.form.controls.currency;
    const normalized = normalizeCurrency(control.value);
    if (normalized !== control.value) {
      control.setValue(normalized);
    }
  }

  save(): void {
    this.attempted = true;
    const problem = this.problemText();
    if (problem) {
      this.form.markAllAsTouched();
      this.formError.set(problem);
      return;
    }
    const raw = this.form.getRawValue();
    this.busy.set(true);
    this.formError.set(null);
    this.api
      .recordPayment(
        {
          direction: this.direction(),
          partnerId: raw.partnerId,
          branchId: raw.branchId,
          currency: raw.currency,
          amount: raw.amount.trim(),
          paidAt: `${raw.paidAt}T00:00:00+07:00`,
          allocations: this.allocationLines().map((l) => ({ accountItemId: l.accountItemId, amount: l.amount.trim() })),
        },
        this.key,
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(xnkT('Đã ghi nhận thanh toán.'));
          void this.router.navigate(['/cong-no']);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.formError.set(financeErrorMessage(err));
        },
      });
  }

  private readLines(): { accountItemId: string; amount: string }[] {
    return this.allocations.controls
      .map((g) => g.getRawValue())
      .filter((v) => v.accountItemId !== '' || v.amount !== '');
  }

  /** Tải các khoản còn mở của đối tác và đồng tiền đã chọn. */
  private refreshOpenItems(): void {
    const { partnerId, currency } = this.form.getRawValue();
    if (!partnerId || !CURRENCY_PATTERN.test(currency)) {
      this.openItems.set([]);
      this.noOpenItems.set(false);
      return;
    }
    this.api.listAccountItems({ partnerId, currency, limit: 100 }).subscribe({
      next: (page) => {
        this.openItems.set(page.items.filter((i) => OPEN_STATUSES.includes(i.status)));
        this.noOpenItems.set(this.openItems().length === 0);
        const first = this.openItems()[0];
        if (first) {
          this.direction.set(paymentDirectionFor(first.kind));
        }
      },
      error: () => {
        this.openItems.set([]);
        this.noOpenItems.set(false);
      },
    });
  }

  /** Xem trước tỷ giá của ngày thanh toán để cảnh báo tỷ giá mang sang. */
  private previewRate(): void {
    const { currency, paidAt } = this.form.getRawValue();
    if (!CURRENCY_PATTERN.test(currency) || !paidAt) {
      this.carryOver.set(false);
      return;
    }
    this.api.lookupExchangeRate(currency, paidAt).subscribe({
      next: (rate: ExchangeRateItem) => this.carryOver.set(isCarryOverRate(rate) && rate.rateDate === paidAt),
      error: () => this.carryOver.set(false),
    });
  }
}
