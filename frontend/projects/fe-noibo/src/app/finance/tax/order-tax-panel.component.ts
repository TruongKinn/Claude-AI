import {
  Component,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { formatMoney } from '../../trade/trade-labels';
import { FINANCE_API } from '../finance.api';
import type { TaxCalculationItem } from '../finance.models';
import { taxHeadline, taxStageLabel, taxStageNote, taxTypeLabel } from '../finance-labels';
import {
  effectiveTaxCalculations,
  estimateDelta,
  formatRatePercent,
  taxStageOfOrder,
  taxTotal,
} from './tax.logic';
import { NzTableModule } from 'ng-zorro-antd/table';

/**
 * Thuế của một đơn (finance:view), đặt trong chi tiết đơn hàng. Khi đã có số chốt (FINAL) thì hiện "Thuế đã chốt";
 * chưa có thì hiện "Thuế ước tính" và ghi rõ là chưa chốt. Không có quyền finance:view thì không hiện gì.
 */
@Component({
  selector: 'xnk-order-tax-panel',
  imports: [NzTableModule],
  styles: `
    :host {
      display: block;
    }
    .card {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: var(--xnk-space-4) var(--xnk-space-6);
      max-width: 1080px;
      margin-bottom: var(--xnk-space-4);
    }
    .card__title {
      margin: 0 0 4px;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .note {
      margin: 0 0 var(--xnk-space-3);
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .totals {
      display: flex;
      gap: var(--xnk-space-6);
      flex-wrap: wrap;
      margin-bottom: var(--xnk-space-3);
    }
    .totals strong {
      display: block;
      font-size: var(--xnk-text-lg);
      font-variant-numeric: tabular-nums;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--xnk-text-base);
    }
    th,
    td {
      text-align: left;
      padding: 8px 12px;
      border-top: 1px solid var(--xnk-rule);
    }
    th {
      border-top: 0;
      color: var(--xnk-text-muted);
      font-weight: 500;
      font-size: var(--xnk-text-sm);
    }
    .num {
      text-align: right;
    }
  `,
  template: `
    @if (visible()) {
      <section class="card" aria-labelledby="tax-title">
        <h2 class="card__title" id="tax-title">{{ headline() }}</h2>
        <p class="note">{{ note() }}</p>

        @if (calcs().length === 0) {
          <p class="note" i18n>
            {{ i18n.t('Chưa có thuế cho đơn này. Thuế ước tính được tính khi đơn được duyệt.') }}
          </p>
        } @else {
          <div class="totals">
            <div>
              <span class="note" i18n>{{ i18n.t('Thuế nhập khẩu') }}</span>
              <strong class="xnk-num">{{ money(importTotal()) }} VND</strong>
            </div>
            <div>
              <span class="note" i18n>{{ i18n.t('Thuế GTGT (VAT)') }}</span>
              <strong class="xnk-num">{{ money(vatTotal()) }} VND</strong>
            </div>
            @if (delta(); as d) {
              <div>
                <span class="note" i18n>{{ i18n.t('Chênh lệch khi chốt') }}</span>
                <strong class="xnk-num">{{ money(d) }} VND</strong>
              </div>
            }
          </div>

          <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th scope="col" i18n>{{ i18n.t('Mã HS') }}</th>
                <th scope="col" i18n>{{ i18n.t('Loại thuế') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Thuế suất') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Trị giá tính thuế') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Số thuế') }}</th>
                <th scope="col" i18n>{{ i18n.t('Giai đoạn') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (c of lines(); track $index) {
                <tr>
                  <td class="xnk-num">{{ c.hsCode }}</td>
                  <td>{{ taxText(c.taxType) }}</td>
                  <td class="num xnk-num">{{ percent(c.rate) }}</td>
                  <td class="num xnk-num">{{ money(c.basisAmount) }}</td>
                  <td class="num xnk-num">{{ money(c.taxAmount) }} {{ c.currency }}</td>
                  <td>{{ stageText(c.stage) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </section>
    }
  `,
})
export class OrderTaxPanelComponent implements OnChanges {
  protected readonly i18n = inject(XnkI18n);
  /** Id đơn hàng cần xem thuế. */
  readonly orderId = input.required<string>();

  private readonly api = inject(FINANCE_API);
  private readonly access = inject(AccessContextStore);

  readonly calcs = signal<TaxCalculationItem[]>([]);

  readonly visible = computed(
    () => this.access.user()?.permissions.includes('finance:view') ?? false,
  );

  /** Mỗi (dòng, loại thuế) lấy một bản: FINAL nếu có, không thì ESTIMATE. */
  readonly lines = computed(() => effectiveTaxCalculations(this.calcs()));
  readonly stage = computed(() => taxStageOfOrder(this.calcs()));
  readonly headline = computed(() => taxHeadline(this.stage()));
  readonly note = computed(() => taxStageNote(this.stage()));

  readonly importTotal = computed(() => taxTotal(this.lines(), 'IMPORT_DUTY'));
  readonly vatTotal = computed(() => taxTotal(this.lines(), 'VAT'));
  readonly delta = computed(() =>
    this.stage() === 'FINAL' ? estimateDelta(this.calcs(), 'IMPORT_DUTY') : null,
  );

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['orderId'] && this.visible()) {
      this.api.listOrderTaxCalculations(this.orderId()).subscribe({
        next: (rows) => this.calcs.set(rows),
        error: () => this.calcs.set([]),
      });
    }
  }

  taxText(type: TaxCalculationItem['taxType']): string {
    return taxTypeLabel(type);
  }

  stageText(stage: TaxCalculationItem['stage']): string {
    return taxStageLabel(stage);
  }

  percent(rate: string): string {
    return formatRatePercent(rate);
  }

  money(value: string | null | undefined): string {
    return value === null || value === undefined ? '—' : formatMoney(value);
  }
}
