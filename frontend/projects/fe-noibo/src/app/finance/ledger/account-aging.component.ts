import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzTableModule } from 'ng-zorro-antd/table';
import type { Subscription } from 'rxjs';
import { TopbarComponent, XnkI18n, xnkT } from 'shared-ui';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { FINANCE_API } from '../finance.api';
import type { AccountAgingResult, AccountKind } from '../finance.models';
import { AGING_BUCKETS, agingGroups, isPositiveAmount, type AgingBucket } from './aging.logic';

/** Báo cáo tuổi nợ (/ledger/aging, finance:view): theo đối tác và đồng tiền, mỗi đồng tiền một bảng và một dòng tổng. */
@Component({
  selector: 'xnk-account-aging-page',
  imports: [FormsModule, NzRadioModule, NzTableModule, TopbarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    LIST_PAGE_STYLES,
    `
      .group {
        margin-bottom: var(--xnk-space-4);
      }
      .group__title {
        margin: 0;
        padding: 16px 16px 8px;
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      .overdue {
        color: var(--xnk-status-rejected-fg);
      }
      .total-row td {
        font-weight: 600;
        border-top: 2px solid var(--xnk-rule);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Quản lý'), i18n.t('Công nợ'), i18n.t('Tuổi nợ')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Tuổi nợ') }}</h1>
    <p class="sub">
      {{ i18n.t('Số còn lại của các khoản chưa thanh toán đủ. Mỗi đồng tiền tính riêng, không cộng gộp.') }}
      @if (aging(); as a) {
        {{ i18n.t('Tính đến {date}.', { date: asOf(a) }) }}
      }
    </p>

    <div class="toolbar">
      <nz-radio-group [ngModel]="kind()" (ngModelChange)="selectKind($event)" nzButtonStyle="solid" [attr.aria-label]="i18n.t('Loại')">
        <label nz-radio-button nzValue="AR" i18n>{{ i18n.t('Phải thu') }}</label>
        <label nz-radio-button nzValue="AP" i18n>{{ i18n.t('Phải trả') }}</label>
      </nz-radio-group>
    </div>

    @if (error()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được báo cáo tuổi nợ. Thử lại sau.') }}</p>
    } @else if (loading()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    } @else {
      @for (g of groups(); track g.currency) {
        <section class="table-wrap group" [attr.aria-label]="g.currency">
          <h2 class="group__title">{{ g.currency }}</h2>
          <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
            <thead>
              <tr>
                <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
                @for (b of buckets; track b) {
                  <th scope="col" class="num">{{ bucketLabel(b) }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (r of g.rows; track r.partnerId) {
                <tr>
                  <td>{{ partners.name(r.partnerId) }}</td>
                  @for (b of buckets; track b) {
                    <td class="num xnk-num" [class.overdue]="isOverdue(b, r[b])">{{ money(r[b]) }}</td>
                  }
                </tr>
              }
              <tr class="total-row">
                <td>{{ i18n.t('Tổng {currency}', { currency: g.currency }) }}</td>
                @for (b of buckets; track b) {
                  <td class="num xnk-num" [class.overdue]="isOverdue(b, g.totals[b])">{{ money(g.totals[b]) }}</td>
                }
              </tr>
            </tbody>
          </nz-table>
        </section>
      } @empty {
        <p class="state" i18n>{{ i18n.t('Không có khoản công nợ nào đang mở.') }}</p>
      }
    }
  `,
})
export class AccountAgingComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);
  private readonly working = inject(WorkingBranchStore);
  readonly partners = inject(PartnerDirectory);
  private request?: Subscription;

  readonly buckets = AGING_BUCKETS;
  readonly kind = signal<AccountKind>('AR');
  readonly aging = signal<AccountAgingResult | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly groups = computed(() => agingGroups(this.aging()?.rows ?? [], this.kind()));

  constructor() {
    onWorkingBranchChange(() => this.load());
  }

  ngOnInit(): void {
    this.partners.load();
    this.load();
  }

  selectKind(kind: AccountKind): void {
    this.kind.set(kind);
    this.load();
  }

  asOf(aging: AccountAgingResult): string {
    return formatDate(aging.asOf);
  }

  bucketLabel(bucket: AgingBucket): string {
    switch (bucket) {
      case 'notDue':
        return xnkT('Chưa đến hạn');
      case 'days1To30':
        return xnkT('Quá 1–30 ngày');
      case 'days31To60':
        return xnkT('Quá 31–60 ngày');
      case 'days61To90':
        return xnkT('Quá 61–90 ngày');
      case 'daysOver90':
        return xnkT('Quá trên 90 ngày');
      case 'noDueDate':
        return xnkT('Chưa có hạn');
      case 'total':
        return xnkT('Tổng');
    }
  }

  isOverdue(bucket: AgingBucket, value: string | null): boolean {
    return bucket.startsWith('days') && isPositiveAmount(value);
  }

  money(value: string | null): string {
    return formatMoney(value);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api.getAccountAging({ kind: this.kind(), branchId: this.working.selectedId() ?? undefined }).subscribe({
      next: (aging) => {
        this.aging.set(aging);
        this.loading.set(false);
      },
      error: () => {
        this.aging.set(null);
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
