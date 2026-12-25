import { Component, OnInit, computed, input, output, signal, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { ScopeEditError, cleanScopeSet, upsertValueLimit } from './scope-set.logic';
import type {
  ContractValueLimit,
  CurrencyItem,
  ScopeSetBody,
  PartnerItem,
  BranchItem,
} from '../../master-data/models';

import { xnkT, XnkI18n, XnkMoneyInputDirective } from 'shared-ui';
/** Thông báo lỗi cho từng mã lỗi của hạn mức. */
export function scopeErrorMessage(error: ScopeEditError): string {
  switch (error) {
    case 'CURRENCY_REQUIRED':
      return xnkT('Chọn đồng tiền cho hạn mức.');
    case 'AMOUNT_INVALID':
      return xnkT('Số tiền chỉ gồm chữ số và dấu chấm thập phân.');
    case 'AMOUNT_NOT_POSITIVE':
      return xnkT('Hạn mức phải lớn hơn 0.');
    case 'AMOUNT_SCALE':
      return xnkT('Số chữ số thập phân vượt quá quy định của đồng tiền.');
  }
}

/**
 * Chỉnh phạm vi theo từng loại: chi nhánh (BRANCH), đối tác (PARTNER), đồng tiền (CURRENCY),
 * hạn mức giá trị hợp đồng theo đồng tiền (ngưỡng giá trị).
 * Chỉ phát scopesChange khi người dùng thao tác; khởi tạo không phát, để mở form không ghi đè phạm vi.
 * Lưu theo contract là thay toàn bộ (PUT /users/{id}/scopes).
 */
@Component({
  selector: 'xnk-user-scope-editor',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzSelectModule, XnkMoneyInputDirective],
  styles: `
    :host {
      display: block;
    }
    .section {
      padding: var(--xnk-space-4) 0;
      border-top: 1px solid var(--xnk-rule);
    }
    .section:first-of-type {
      border-top: 0;
      padding-top: 0;
    }
    h3 {
      margin: 0 0 var(--xnk-space-2);
      font-size: var(--xnk-text-base);
      font-weight: 600;
    }
    .hint {
      margin: 0 0 var(--xnk-space-2);
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .limits {
      list-style: none;
      margin: var(--xnk-space-2) 0 0;
      padding: 0;
    }
    .limits li {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      border-top: 1px solid var(--xnk-rule);
    }
    .error {
      margin: var(--xnk-space-2) 0 0;
      color: var(--xnk-status-rejected-fg);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <section class="section">
      <h3 i18n>{{ i18n.t('Chi nhánh') }}</h3>
      <p class="hint" i18n>{{ i18n.t('Người dùng chỉ thấy dữ liệu của chi nhánh được chọn.') }}</p>
      <nz-select
        nzMode="multiple"
        style="width: 100%"
        [ngModel]="branchIds()"
        (ngModelChange)="setBranches($event)"
        [nzOptions]="branchOptions()"
        [nzPlaceHolder]="branchPlaceholder"
        [attr.aria-label]="i18n.t('Chi nhánh trong phạm vi')"
      />
    </section>

    <section class="section">
      <h3 i18n>{{ i18n.t('Đối tác') }}</h3>
      <p class="hint" i18n>
        {{ i18n.t('Để trống nếu vai trò nội bộ không giới hạn theo đối tác.') }}
      </p>
      <nz-select
        nzMode="multiple"
        style="width: 100%"
        [ngModel]="partnerIds()"
        (ngModelChange)="setPartners($event)"
        [nzOptions]="partnerOptions()"
        [nzPlaceHolder]="partnerPlaceholder"
        [attr.aria-label]="i18n.t('Đối tác trong phạm vi')"
      />
    </section>

    <section class="section">
      <h3 i18n>{{ i18n.t('Đồng tiền') }}</h3>
      <p class="hint" i18n>{{ i18n.t('Chỉ cho phép thao tác với các đồng tiền đã chọn.') }}</p>
      <nz-select
        nzMode="multiple"
        style="width: 100%"
        [ngModel]="currencyCodes()"
        (ngModelChange)="setCurrencies($event)"
        [nzOptions]="currencyOptions()"
        [nzPlaceHolder]="currencyPlaceholder"
        [attr.aria-label]="i18n.t('Đồng tiền trong phạm vi')"
      />
    </section>

    <section class="section">
      <h3 i18n>{{ i18n.t('Hạn mức giá trị hợp đồng') }}</h3>
      <p class="hint" i18n>
        {{
          i18n.t(
            'Hợp đồng vượt hạn mức theo đồng tiền sẽ bị từ chối. Không có dòng nghĩa là không giới hạn.'
          )
        }}
      </p>
      <div class="row">
        <nz-select
          style="width: 140px"
          [ngModel]="newCurrency()"
          (ngModelChange)="newCurrency.set($event)"
          [nzOptions]="currencyOptions()"
          [nzPlaceHolder]="currencyPlaceholder"
          [attr.aria-label]="i18n.t('Đồng tiền của hạn mức')"
        />
        <input
          nz-input
          xnkMoney
          style="width: 200px"
          [ngModel]="newAmount()"
          (ngModelChange)="newAmount.set($event)"
          [placeholder]="amountPlaceholder"
          [attr.aria-label]="i18n.t('Số tiền tối đa')"
        />
        <button nz-button type="button" (click)="addLimit()" i18n>
          {{ i18n.t('Thêm hạn mức') }}
        </button>
      </div>
      @if (limitError(); as message) {
        <p class="error" role="alert">{{ message }}</p>
      }
      <ul class="limits">
        @for (l of limits(); track l.currency) {
          <li>
            <span>{{ l.currency }}</span>
            <span class="xnk-num">{{ l.maxContractValue }}</span>
            <button nz-button nzType="link" type="button" (click)="removeLimit(l.currency)" i18n>
              {{ i18n.t('Xóa') }}
            </button>
          </li>
        }
      </ul>
    </section>
  `,
})
export class UserScopeEditorComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  readonly branches = input<readonly BranchItem[]>([]);
  readonly partners = input<readonly PartnerItem[]>([]);
  readonly currencies = input<readonly CurrencyItem[]>([]);
  /** Phạm vi ban đầu (nếu có). Khởi tạo không phát sự kiện. */
  readonly initial = input<ScopeSetBody | null>(null);
  readonly scopesChange = output<ScopeSetBody>();

  readonly branchPlaceholder = xnkT('Chọn chi nhánh');
  readonly partnerPlaceholder = xnkT('Chọn đối tác');
  readonly currencyPlaceholder = xnkT('Chọn đồng tiền');
  readonly amountPlaceholder = xnkT('Số tiền tối đa');

  readonly branchIds = signal<string[]>([]);
  readonly partnerIds = signal<string[]>([]);
  readonly currencyCodes = signal<string[]>([]);
  readonly limits = signal<ContractValueLimit[]>([]);
  readonly newCurrency = signal<string | null>(null);
  readonly newAmount = signal('');
  readonly limitError = signal<string | null>(null);

  readonly branchOptions = computed(() =>
    this.branches().map((b) => ({ label: b.name, value: b.id ?? '' })),
  );
  readonly partnerOptions = computed(() =>
    this.partners().map((p) => ({ label: `${p.code} · ${p.name}`, value: p.id })),
  );
  readonly currencyOptions = computed(() =>
    this.currencies().map((c) => ({ label: c.code, value: c.code })),
  );

  ngOnInit(): void {
    const scope = this.initial();
    this.branchIds.set([...(scope?.branchIds ?? [])]);
    this.partnerIds.set([...(scope?.partnerIds ?? [])]);
    this.currencyCodes.set([...(scope?.currencies ?? [])]);
    this.limits.set([...(scope?.contractValueLimits ?? [])]);
  }

  setBranches(ids: string[]): void {
    this.branchIds.set(ids);
    this.emit();
  }

  setPartners(ids: string[]): void {
    this.partnerIds.set(ids);
    this.emit();
  }

  setCurrencies(codes: string[]): void {
    this.currencyCodes.set(codes);
    this.emit();
  }

  addLimit(): void {
    const currency = this.newCurrency() ?? '';
    const scale = this.currencies().find((c) => c.code === currency)?.scale ?? 2;
    const result = upsertValueLimit(this.limits(), currency, this.newAmount(), scale);
    if (!result.ok) {
      this.limitError.set(scopeErrorMessage(result.error));
      return;
    }
    this.limitError.set(null);
    this.limits.set(result.list);
    this.newAmount.set('');
    this.emit();
  }

  removeLimit(currency: string): void {
    this.limits.update((list) => list.filter((l) => l.currency !== currency));
    this.emit();
  }

  private emit(): void {
    this.scopesChange.emit(
      cleanScopeSet({
        branchIds: this.branchIds(),
        partnerIds: this.partnerIds(),
        currencies: this.currencyCodes(),
        contractValueLimits: this.limits(),
      }),
    );
  }
}
