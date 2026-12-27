import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { XnkI18n, XnkIconButtonComponent } from 'shared-ui';
import type { PaymentTermTrigger } from '../models';
import {
  MAX_PAYMENT_TERMS,
  PAYMENT_TRIGGERS,
  formatHundredths,
  isDaysValid,
  isPercentValid,
  moveTerm,
  newTermDraft,
  paymentTermsProblem,
  paymentTermsProblemText,
  termsTotal,
  triggerLabel,
  type PaymentTermDraft,
} from './payment-terms.logic';

/** Bảng nhập các đợt thanh toán của hợp đồng: thêm, xóa, đổi thứ tự và tổng phần trăm theo thời gian thực. */
@Component({
  selector: 'xnk-payment-terms-editor',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzSelectModule, XnkIconButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .title {
      margin: 0 0 4px;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .hint {
      margin: 0 0 var(--xnk-space-3);
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 28px minmax(90px, 1fr) minmax(150px, 2fr) minmax(90px, 1fr) auto;
      gap: 8px;
      align-items: end;
      margin-bottom: 8px;
    }
    .no {
      padding-bottom: 6px;
      color: var(--xnk-text-muted);
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: var(--xnk-text-sm);
    }
    nz-select,
    input[nz-input] {
      width: 100%;
    }
    .foot {
      display: flex;
      flex-wrap: wrap;
      gap: var(--xnk-space-4);
      align-items: center;
      margin-top: var(--xnk-space-3);
    }
    .bad {
      color: var(--xnk-status-rejected-fg);
    }
    .error-text {
      display: block;
      margin-top: 8px;
      color: var(--xnk-status-rejected-fg);
      font-size: var(--xnk-text-xs);
    }
    @media (max-width: 700px) {
      li {
        grid-template-columns: 1fr;
        align-items: stretch;
        padding-bottom: 8px;
        border-bottom: 1px solid var(--xnk-rule);
      }
    }
  `,
  template: `
    <h2 class="title" i18n>{{ i18n.t('Điều khoản thanh toán') }}</h2>
    <p class="hint" i18n>{{ i18n.t('Để trống nếu chưa thỏa thuận; khi đó công nợ của đơn không có hạn thanh toán.') }}</p>

    <ol>
      @for (term of terms(); track term.key; let i = $index; let first = $first; let last = $last) {
        <li>
          <span class="no xnk-num">{{ i + 1 }}.</span>
          <label class="field">
            <span i18n>{{ i18n.t('Phần trăm (%)') }}</span>
            <input
              nz-input
              class="xnk-num"
              inputmode="decimal"
              autocomplete="off"
              maxlength="6"
              [ngModel]="term.percent"
              (ngModelChange)="patch(i, { percent: $event })"
              [disabled]="disabled()"
              [attr.aria-invalid]="showErrors() && !percentOk(term)"
            />
          </label>
          <!-- Không bọc nz-select bằng <label>: xem ghi chú ở contract-form. -->
          <div class="field">
            <span i18n>{{ i18n.t('Tính từ') }}</span>
            <nz-select
              [ngModel]="term.trigger"
              (ngModelChange)="patch(i, { trigger: $event })"
              [nzOptions]="triggerOptions"
              [nzDisabled]="disabled()"
              [attr.aria-label]="i18n.t('Tính từ')"
            />
          </div>
          <label class="field">
            <span i18n>{{ i18n.t('Số ngày sau mốc') }}</span>
            <input
              nz-input
              class="xnk-num"
              inputmode="numeric"
              autocomplete="off"
              maxlength="3"
              [ngModel]="term.days"
              (ngModelChange)="patch(i, { days: $event })"
              [disabled]="disabled()"
              [attr.aria-invalid]="showErrors() && !daysOk(term)"
            />
          </label>
          @if (!disabled()) {
            <span>
              <button nz-button nzSize="small" type="button" [disabled]="first" (click)="move(i, -1)" [attr.aria-label]="i18n.t('Chuyển đợt lên trên')">↑</button>
              <button nz-button nzSize="small" type="button" [disabled]="last" (click)="move(i, 1)" [attr.aria-label]="i18n.t('Chuyển đợt xuống dưới')">↓</button>
              <button type="button" xnkIconBtn="trash" [label]="i18n.t('Xóa đợt')" (click)="remove(i)"></button>
            </span>
          }
        </li>
      }
    </ol>

    <div class="foot">
      @if (!disabled()) {
        <button nz-button nzType="default" type="button" [disabled]="terms().length >= max" (click)="add()" i18n>{{ i18n.t('Thêm đợt') }}</button>
      }
      @if (terms().length > 0) {
        <span role="status" [class.bad]="totalText() !== '100'">
          <span i18n>{{ i18n.t('Tổng:') }}</span> <strong class="xnk-num">{{ totalText() }}%</strong> / 100%
        </span>
      }
    </div>
    @if (showErrors() && problemText(); as text) {
      <small class="error-text" role="alert">{{ text }}</small>
    }
  `,
})
export class PaymentTermsEditorComponent {
  protected readonly i18n = inject(XnkI18n);

  readonly terms = model.required<PaymentTermDraft[]>();
  readonly disabled = input(false);
  /** Bật sau lần lưu đầu tiên để không báo lỗi khi người dùng còn đang gõ. */
  readonly showErrors = input(false);

  protected readonly max = MAX_PAYMENT_TERMS;
  protected readonly triggerOptions = PAYMENT_TRIGGERS.map((t) => ({ label: triggerLabel(t), value: t }));
  protected readonly totalText = computed(() => formatHundredths(termsTotal(this.terms())));
  protected readonly problemText = computed(() => {
    const problem = paymentTermsProblem(this.terms());
    return problem ? paymentTermsProblemText(problem) : null;
  });

  protected percentOk(term: PaymentTermDraft): boolean {
    return isPercentValid(term.percent);
  }

  protected daysOk(term: PaymentTermDraft): boolean {
    return isDaysValid(term.days);
  }

  protected patch(index: number, change: { percent?: string; trigger?: PaymentTermTrigger; days?: string }): void {
    this.terms.update((list) => list.map((t, i) => (i === index ? { ...t, ...change } : t)));
  }

  protected add(): void {
    this.terms.update((list) => [...list, newTermDraft(list)]);
  }

  protected remove(index: number): void {
    this.terms.update((list) => list.filter((_, i) => i !== index));
  }

  protected move(index: number, step: -1 | 1): void {
    this.terms.update((list) => moveTerm(list, index, step));
  }
}
