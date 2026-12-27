import { ChangeDetectionStrategy, Component, OnChanges, computed, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { Subscription, catchError, forkJoin, map, of } from 'rxjs';
import type { Observable } from 'rxjs';
import { AccessContextStore, IdempotentAction, XnkDatePickerComponent, XnkI18n, XnkMoneyInputDirective, xnkT } from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { todayInVietnam } from '../../trade/trade.logic';
import { financeErrorMessage } from '../finance-labels';
import { FINANCE_API } from '../finance.api';
import type { CostType, LandedCostItem, OrderCostItem, OrderProfitItem } from '../finance.models';
import { isPositiveAmount } from '../ledger/aging.logic';
import { AMOUNT_PATTERN } from '../ledger/ledger.logic';
import { provideFinance } from '../provide-finance';
import {
  COST_TYPES,
  activeCostTotal,
  costTypeLabel,
  isLoss,
  landedIncompleteText,
  managementEstimateNote,
  profitIncompleteText,
} from './cost.logic';

interface PanelData {
  costs: OrderCostItem[];
  landed: LandedCostItem | null;
  profit: OrderProfitItem | null;
}

/**
 * Chi phí, giá vốn (đơn nhập) và lãi/lỗ (đơn xuất) của một đơn, nhúng trong chi tiết đơn hàng.
 * Cần finance:view để xem, payment:record để ghi hoặc hủy chi phí; thiếu quyền xem thì không hiện gì.
 * Tự cung cấp cổng dữ liệu tài chính vì route đơn hàng có thể không có.
 */
@Component({
  selector: 'xnk-order-finance-panel',
  imports: [
    ReactiveFormsModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    XnkDatePickerComponent,
    XnkMoneyInputDirective,
  ],
  providers: provideFinance(resolveMasterDataSource(document)),
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    LIST_PAGE_STYLES,
    `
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
      .head {
        display: flex;
        justify-content: space-between;
        gap: 8px;
      }
      .note {
        margin: 0 0 var(--xnk-space-3);
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      .warn {
        border: 1px solid var(--xnk-status-pending-fg);
        background: var(--xnk-status-pending-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin: 0 0 var(--xnk-space-3);
      }
      .totals {
        display: flex;
        flex-wrap: wrap;
        gap: var(--xnk-space-6);
        margin-bottom: var(--xnk-space-3);
      }
      .totals span {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      .totals strong {
        display: block;
        font-size: var(--xnk-text-lg);
        font-variant-numeric: tabular-nums;
      }
      .loss {
        color: var(--xnk-status-rejected-fg);
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
        gap: 0 var(--xnk-space-4);
        margin: var(--xnk-space-3) 0;
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-bottom: var(--xnk-space-3);
        font-size: var(--xnk-text-sm);
      }
      nz-select,
      input[nz-input] {
        width: 100%;
      }
      .bar {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
        margin: 8px 0;
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-xs);
      }
      .voided {
        color: var(--xnk-text-muted);
        text-decoration: line-through;
      }
      .wrap {
        white-space: normal;
      }
      .total-row td {
        font-weight: 600;
        border-top: 2px solid var(--xnk-rule);
      }
    `,
  ],
  template: `
    @if (visible()) {
      <section class="card" aria-labelledby="order-costs-title">
        <div class="head">
          <h2 class="card__title" id="order-costs-title" i18n>{{ i18n.t('Chi phí của đơn') }}</h2>
          @if (data() && canRecord() && !addOpen()) {
            <button nz-button nzType="default" type="button" (click)="openAdd()" i18n>{{ i18n.t('Thêm chi phí') }}</button>
          }
        </div>

        @if (notFound()) {
          <p class="note" i18n>{{ i18n.t('Tài chính chưa có dữ liệu của đơn này. Dữ liệu xuất hiện sau khi đơn được duyệt.') }}</p>
        } @else if (loadError(); as text) {
          <p class="error" role="alert">{{ text }}</p>
        } @else if (data(); as d) {
          <p class="note" i18n>{{ i18n.t('Quy đổi VND theo tỷ giá của ngày chi phí. Khoản ghi sai thì hủy và ghi lại.') }}</p>

          @if (addOpen()) {
            <form [formGroup]="form" (ngSubmit)="add()" novalidate>
              <div class="grid">
                <div class="field">
                  <span i18n>{{ i18n.t('Loại chi phí') }}</span>
                  <nz-select formControlName="costType" [nzOptions]="typeOptions" [attr.aria-label]="i18n.t('Loại chi phí')" />
                </div>
                <div class="field">
                  <span i18n>{{ i18n.t('Đồng tiền') }}</span>
                  <nz-select formControlName="currency" [nzOptions]="currencyOptions()" nzShowSearch [attr.aria-label]="i18n.t('Đồng tiền')" />
                </div>
                <label class="field">
                  <span i18n>{{ i18n.t('Số tiền') }}</span>
                  <input nz-input formControlName="amount" xnkMoney autocomplete="off" class="xnk-num" />
                  @if (submitted() && !amountOk()) {
                    <small class="error-text" role="alert" i18n>{{ i18n.t('Nhập số lớn hơn 0, tối đa 4 chữ số thập phân.') }}</small>
                  }
                </label>
                <label class="field">
                  <span i18n>{{ i18n.t('Ngày chi phí') }}</span>
                  <xnk-date-picker formControlName="costDate" [ariaLabel]="i18n.t('Ngày chi phí')" />
                  @if (submitted() && form.controls.costDate.invalid) {
                    <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn ngày chi phí.') }}</small>
                  }
                </label>
                <label class="field">
                  <span i18n>{{ i18n.t('Ghi chú') }}</span>
                  <input nz-input formControlName="note" maxlength="500" />
                </label>
              </div>
              @if (formError(); as text) {
                <p class="error-text" role="alert">{{ text }}</p>
              }
              <div class="bar">
                <button nz-button nzType="default" type="button" (click)="addOpen.set(false)" i18n>{{ i18n.t('Đóng') }}</button>
                <button nz-button nzType="primary" type="submit" [disabled]="busy()" i18n>{{ i18n.t('Ghi chi phí') }}</button>
              </div>
            </form>
          }

          @if (voiding(); as c) {
            <section [attr.aria-label]="i18n.t('Hủy khoản chi phí')">
              <label for="void-reason">{{ i18n.t('Lý do hủy khoản {type}', { type: typeText(c.costType) }) }}</label>
              <textarea nz-input id="void-reason" [formControl]="voidReason" rows="2" maxlength="1000"></textarea>
              @if (submitted() && !voidReason.value.trim()) {
                <small class="error-text" role="alert" i18n>{{ i18n.t('Nhập lý do.') }}</small>
              }
              @if (formError(); as text) {
                <p class="error-text" role="alert">{{ text }}</p>
              }
              <div class="bar">
                <button nz-button nzType="default" type="button" (click)="voiding.set(null)" i18n>{{ i18n.t('Đóng') }}</button>
                <button nz-button nzType="primary" nzDanger type="button" [disabled]="busy()" (click)="confirmVoid(c)" i18n>{{ i18n.t('Xác nhận hủy') }}</button>
              </div>
            </section>
          }

          <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
            <thead>
              <tr>
                <th scope="col" i18n>{{ i18n.t('Ngày chi phí') }}</th>
                <th scope="col" i18n>{{ i18n.t('Loại chi phí') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Số tiền') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Quy đổi VND') }}</th>
                <th scope="col" i18n>{{ i18n.t('Ghi chú') }}</th>
                <th scope="col"><span class="muted" i18n>{{ i18n.t('Thao tác') }}</span></th>
              </tr>
            </thead>
            <tbody>
              @for (c of d.costs; track c.id) {
                <tr>
                  <td class="xnk-num">{{ date(c.costDate) }}</td>
                  <td>{{ typeText(c.costType) }}</td>
                  <td class="num xnk-num" [class.voided]="c.voided">{{ money(c.amount) }} {{ c.currency }}</td>
                  <td class="num xnk-num" [class.voided]="c.voided">{{ money(c.baseAmount) }}</td>
                  <td class="wrap">
                    {{ c.note }}
                    @if (c.voided) {
                      <span class="muted">{{ i18n.t('Đã hủy: {reason}', { reason: c.voidReason || '—' }) }}</span>
                    }
                  </td>
                  <td>
                    @if (!c.voided && canRecord()) {
                      <button nz-button nzSize="small" nzDanger type="button" [disabled]="busy()" (click)="openVoid(c)" i18n>{{ i18n.t('Hủy khoản này') }}</button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="state" i18n>{{ i18n.t('Chưa ghi chi phí nào.') }}</td></tr>
              }
              @if (d.costs.length > 0) {
                <tr class="total-row">
                  <td colspan="3" i18n>{{ i18n.t('Tổng chi phí còn hiệu lực (VND)') }}</td>
                  <td class="num xnk-num">{{ money(total()) }}</td>
                  <td colspan="2"></td>
                </tr>
              }
            </tbody>
          </nz-table>
        } @else {
          <p class="note" i18n>{{ i18n.t('Đang tải…') }}</p>
        }
      </section>

      @if (data(); as d) {
        <section class="card" aria-labelledby="order-result-title">
          <h2 class="card__title" id="order-result-title">{{ direction() === 'IMPORT' ? i18n.t('Giá vốn đơn nhập') : i18n.t('Lãi/lỗ đơn xuất') }}</h2>
          <p class="note">{{ estimateNote() }}</p>

          @if (d.landed; as l) {
            @if (landedReason(l); as text) {
              <p class="warn" role="status">{{ text }}</p>
            } @else if (l.taxStage === 'ESTIMATE') {
              <p class="note" i18n>{{ i18n.t('Thuế nhập khẩu đang là số ước tính, giá vốn sẽ đổi khi thuế được chốt.') }}</p>
            }
            @if (l.lines.length > 0) {
              <div class="totals">
                <div><span i18n>{{ i18n.t('Tiền hàng') }}</span><strong>{{ money(l.goodsValue) }} {{ l.baseCurrency }}</strong></div>
                <div><span i18n>{{ i18n.t('Chi phí phân bổ') }}</span><strong>{{ money(l.costs) }} {{ l.baseCurrency }}</strong></div>
                <div><span i18n>{{ i18n.t('Thuế nhập khẩu') }}</span><strong>{{ money(l.importDuty) }} {{ l.baseCurrency }}</strong></div>
                <div><span i18n>{{ i18n.t('Tổng giá vốn') }}</span><strong>{{ money(l.landedTotal) }} {{ l.baseCurrency }}</strong></div>
              </div>
              <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
                <thead>
                  <tr>
                    <th scope="col" i18n>{{ i18n.t('Tên hàng') }}</th>
                    <th scope="col" class="num" i18n>{{ i18n.t('Số lượng') }}</th>
                    <th scope="col" class="num" i18n>{{ i18n.t('Tiền hàng') }}</th>
                    <th scope="col" class="num" i18n>{{ i18n.t('Chi phí phân bổ') }}</th>
                    <th scope="col" class="num" i18n>{{ i18n.t('Thuế nhập khẩu') }}</th>
                    <th scope="col" class="num" i18n>{{ i18n.t('Tổng giá vốn') }}</th>
                    <th scope="col" class="num" i18n>{{ i18n.t('Giá vốn một đơn vị') }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (line of l.lines; track line.lineNo) {
                    <tr>
                      <td class="wrap">{{ productName(line.productId) }}</td>
                      <td class="num xnk-num">{{ money(line.quantity) }}</td>
                      <td class="num xnk-num">{{ money(line.goodsValue) }}</td>
                      <td class="num xnk-num">{{ money(line.allocatedCost) }}</td>
                      <td class="num xnk-num">{{ money(line.importDuty) }}</td>
                      <td class="num xnk-num">{{ money(line.landedTotal) }}</td>
                      <td class="num xnk-num">{{ money(line.landedUnitCost) }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          } @else if (d.profit) {
            @let p = d.profit;
            @if (profitReason(p); as text) {
              <p class="warn" role="status">
                {{ text }}
                @if (p.missingCostProductIds.length > 0) {
                  {{ i18n.t('Sản phẩm: {names}.', { names: productNames(p.missingCostProductIds) }) }}
                }
              </p>
            }
            <div class="totals">
              <div><span i18n>{{ i18n.t('Doanh thu') }}</span><strong>{{ money(p.revenue) }} {{ p.baseCurrency }}</strong></div>
              <div><span i18n>{{ i18n.t('Chi phí') }}</span><strong>{{ money(p.costs) }} {{ p.baseCurrency }}</strong></div>
              @if (p.complete) {
                <div><span i18n>{{ i18n.t('Giá vốn') }}</span><strong>{{ money(p.costOfGoods) }} {{ p.baseCurrency }}</strong></div>
                <div><span i18n>{{ i18n.t('Lãi/lỗ') }}</span><strong [class.loss]="loss(p)">{{ money(p.profit) }} {{ p.baseCurrency }}</strong></div>
                <div><span i18n>{{ i18n.t('Biên lợi nhuận') }}</span><strong [class.loss]="loss(p)">{{ p.marginPercent ? p.marginPercent + '%' : '—' }}</strong></div>
              }
            </div>
          } @else {
            <p class="error" role="alert" i18n>{{ i18n.t('Không tải được phần tính này. Thử lại sau.') }}</p>
          }
        </section>
      }
    }
  `,
})
export class OrderFinancePanelComponent implements OnChanges {
  protected readonly i18n = inject(XnkI18n);
  readonly orderId = input.required<string>();
  readonly direction = input.required<'IMPORT' | 'EXPORT'>();
  /** Đồng tiền của đơn, chọn sẵn khi ghi chi phí. */
  readonly currency = input.required<string>();

  private readonly api = inject(FINANCE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly message = inject(NzMessageService);
  private request?: Subscription;
  private loadedOrderId: string | null = null;
  private readonly createCost = new IdempotentAction();

  readonly visible = computed(() => this.access.hasPermission('finance:view'));
  readonly canRecord = computed(() => this.access.hasPermission('payment:record'));

  readonly data = signal<PanelData | null>(null);
  readonly notFound = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly addOpen = signal(false);
  readonly voiding = signal<OrderCostItem | null>(null);
  readonly submitted = signal(false);
  readonly formError = signal<string | null>(null);
  private readonly products = signal<ReadonlyMap<string, string>>(new Map());
  private readonly currencies = signal<string[]>([]);

  readonly total = computed(() => activeCostTotal(this.data()?.costs ?? []));
  readonly currencyOptions = computed(() =>
    [...new Set([this.currency(), 'VND', ...this.currencies()])].map((c) => ({ label: c, value: c })),
  );
  readonly typeOptions = COST_TYPES.map((t) => ({ label: costTypeLabel(t), value: t }));

  readonly form = new FormGroup({
    costType: new FormControl<CostType>('FREIGHT', { nonNullable: true }),
    currency: new FormControl('', { nonNullable: true, validators: Validators.required }),
    amount: new FormControl('', { nonNullable: true }),
    costDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    note: new FormControl('', { nonNullable: true }),
  });
  readonly voidReason = new FormControl('', { nonNullable: true });

  ngOnChanges(): void {
    if (!this.visible()) {
      return;
    }
    if (this.loadedOrderId !== this.orderId()) {
      this.loadedOrderId = this.orderId();
      this.addOpen.set(false);
      this.voiding.set(null);
      this.data.set(null);
      this.loadReferences();
    }
    this.load();
  }

  openAdd(): void {
    this.form.reset({ costType: 'FREIGHT', currency: this.currency(), amount: '', costDate: todayInVietnam(), note: '' });
    this.voiding.set(null);
    this.submitted.set(false);
    this.formError.set(null);
    this.addOpen.set(true);
  }

  openVoid(cost: OrderCostItem): void {
    this.voidReason.reset('');
    this.addOpen.set(false);
    this.submitted.set(false);
    this.formError.set(null);
    this.voiding.set(cost);
  }

  amountOk(): boolean {
    const amount = this.form.controls.amount.value.trim();
    return AMOUNT_PATTERN.test(amount) && isPositiveAmount(amount);
  }

  add(): void {
    this.submitted.set(true);
    if (this.busy() || this.form.invalid || !this.amountOk()) {
      return;
    }
    const raw = this.form.getRawValue();
    const body = {
      costType: raw.costType,
      currency: raw.currency,
      amount: raw.amount.trim(),
      costDate: raw.costDate,
      note: raw.note.trim() || undefined,
    };
    const key = this.createCost.keyFor(JSON.stringify([this.orderId(), body]));
    this.run(
      this.api.createOrderCost(this.orderId(), body, key),
      xnkT('Đã ghi chi phí.'),
      () => {
        this.createCost.succeeded();
        this.addOpen.set(false);
      },
      (err) => this.createCost.failed(err),
    );
  }

  confirmVoid(cost: OrderCostItem): void {
    this.submitted.set(true);
    const reason = this.voidReason.value.trim();
    if (this.busy() || reason === '') {
      return;
    }
    this.run(this.api.voidOrderCost(this.orderId(), cost.id, reason), xnkT('Đã hủy khoản chi phí.'), () => this.voiding.set(null));
  }

  typeText(type: CostType): string {
    return costTypeLabel(type);
  }

  money(value: string | null | undefined): string {
    return formatMoney(value);
  }

  date(value: string): string {
    return formatDate(value);
  }

  estimateNote(): string {
    return managementEstimateNote();
  }

  landedReason(landed: LandedCostItem): string | null {
    return landedIncompleteText(landed);
  }

  profitReason(profit: OrderProfitItem): string | null {
    return profitIncompleteText(profit);
  }

  loss(profit: OrderProfitItem): boolean {
    return isLoss(profit.profit);
  }

  productName(id: string): string {
    return this.products().get(id) ?? id.slice(0, 8);
  }

  productNames(ids: readonly string[]): string {
    return ids.map((id) => this.productName(id)).join(', ');
  }

  private run(call: Observable<OrderCostItem>, success: string, done: () => void, failed?: (err: unknown) => void): void {
    this.busy.set(true);
    this.formError.set(null);
    call.subscribe({
      next: () => {
        this.busy.set(false);
        done();
        this.message.success(success);
        this.load();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        failed?.(err);
        this.formError.set(financeErrorMessage(err));
      },
    });
  }

  private load(): void {
    const id = this.orderId();
    // Phần tính lỗi không làm mất danh sách chi phí; lỗi của danh sách chi phí mới là lỗi cả khối.
    const result: Observable<Pick<PanelData, 'landed' | 'profit'>> =
      this.direction() === 'IMPORT'
        ? this.api.getOrderLandedCost(id).pipe(map((landed) => ({ landed, profit: null })))
        : this.api.getOrderProfit(id).pipe(map((profit) => ({ landed: null, profit })));
    this.request?.unsubscribe();
    this.request = forkJoin({
      costs: this.api.listOrderCosts(id),
      result: result.pipe(catchError(() => of({ landed: null, profit: null }))),
    }).subscribe({
      next: ({ costs, result: calc }) => {
        this.notFound.set(false);
        this.loadError.set(null);
        this.data.set({ costs, ...calc });
      },
      error: (err: unknown) => {
        this.data.set(null);
        const missing = (err as { httpStatus?: number } | null)?.httpStatus === 404;
        this.notFound.set(missing);
        this.loadError.set(missing ? null : financeErrorMessage(err));
      },
    });
  }

  private loadReferences(): void {
    this.master.listProducts({ limit: 100 }).subscribe({
      next: (page) => this.products.set(new Map(page.items.flatMap((p) => (p.id ? [[p.id, p.name] as const] : [])))),
      error: () => this.products.set(new Map()),
    });
    this.master.listCurrencies().subscribe({
      next: (rows) => this.currencies.set(rows.map((c) => c.code)),
      error: () => this.currencies.set([]),
    });
  }
}
