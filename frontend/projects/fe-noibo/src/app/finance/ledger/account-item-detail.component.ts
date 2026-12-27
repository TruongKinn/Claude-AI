import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { RouterLink } from '@angular/router';
import { HasPermissionDirective, TopbarComponent, XnkI18n } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { FINANCE_API } from '../finance.api';
import { DueDateModalComponent } from './due-date-modal.component';
import { dueWaitingText, installmentText, isOpenItem } from './due-date.logic';
import type { AccountItem, ExchangeRateItem } from '../finance.models';
import {
  accountKindLabel,
  accountStatusLabel,
  accountStatusTone,
  type FinanceTone,
} from '../finance-labels';
import { isCarryOverRate } from '../rates/rate.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

/**
 * Chi tiết khoản công nợ (/ledger/:id): số gốc, còn lại, quy đổi, tỷ giá áp dụng và các lần phân bổ thanh toán.
 * Cảnh báo khi tỷ giá của ngày giao dịch là tỷ giá mang sang.
 */
@Component({
  selector: 'xnk-account-item-detail-page',
  imports: [
    NzTableModule,
    NzButtonModule,
    RouterLink,
    HasPermissionDirective,
    TopbarComponent,
    DueDateModalComponent,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: var(--xnk-space-4);
        max-width: 1080px;
        margin-bottom: var(--xnk-space-4);
      }
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
      }
      .card__title {
        margin: 0 0 var(--xnk-space-3);
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--xnk-space-2) var(--xnk-space-4);
        margin: 0;
      }
      dt {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      dd {
        margin: 0;
      }
      .notice {
        max-width: 1080px;
        border: 1px solid var(--xnk-status-pending-fg);
        background: var(--xnk-status-pending-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      @media (max-width: 900px) {
        .layout {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    <xnk-topbar
      [breadcrumb]="[i18n.t('Quản lý'), i18n.t('Công nợ'), item() ? kindText(item()!.kind) : '…']"
      [status]="statusInfo()"
    >
      <div xnkActions>
        @if (item(); as i) {
          @if (isOpen(i)) {
            <button
              nz-button
              nzType="default"
              type="button"
              *xnkHasPermission="'payment:record'"
              style="margin-right: 8px"
              (click)="dueDateOpen.set(true)"
              i18n
            >
              {{ i18n.t('Đặt hạn thanh toán') }}
            </button>
            <a
              nz-button
              nzType="primary"
              *xnkHasPermission="'payment:record'"
              [routerLink]="['/ledger/payments']"
              [queryParams]="{ accountItemId: i.id }"
              i18n
              >{{ i18n.t('Ghi thanh toán') }}</a
            >
          }
        }
      </div>
    </xnk-topbar>

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được khoản công nợ. Có thể đã bị ẩn theo phạm vi của bạn.') }}
      </p>
    }

    @if (item(); as i) {
      @if (dueDateOpen()) {
        <xnk-due-date-modal
          [item]="i"
          (saved)="onDueDateSaved($event)"
          (closed)="dueDateOpen.set(false)"
        />
      }
      <div class="layout">
        <section class="card" aria-labelledby="amount-title">
          <h2 class="card__title" id="amount-title" i18n>{{ i18n.t('Số tiền') }}</h2>
          <dl>
            <dt i18n>{{ i18n.t('Đối tác') }}</dt>
            <dd>{{ partners.name(i.partnerId) }}</dd>
            <dt i18n>{{ i18n.t('Đồng tiền') }}</dt>
            <dd class="mono">{{ i.currency }}</dd>
            <dt i18n>{{ i18n.t('Số gốc') }}</dt>
            <dd class="xnk-num">{{ money(i.originalAmount) }}</dd>
            <dt i18n>{{ i18n.t('Còn lại') }}</dt>
            <dd class="xnk-num">{{ money(i.outstandingAmount) }}</dd>
            <dt i18n>{{ i18n.t('Quy đổi VND') }}</dt>
            <dd class="xnk-num">{{ money(i.baseAmount) }}</dd>
            @if (installment(i); as text) {
              <dt i18n>{{ i18n.t('Đợt thanh toán') }}</dt>
              <dd>{{ text }}</dd>
            }
            <dt i18n>{{ i18n.t('Trạng thái') }}</dt>
            <dd>
              <span class="xnk-status" [class]="'xnk-status xnk-status--' + tone(i.status)">{{
                statusText(i.status)
              }}</span>
            </dd>
          </dl>
        </section>

        <section class="card" aria-labelledby="dates-title">
          <h2 class="card__title" id="dates-title" i18n>{{ i18n.t('Ngày và tỷ giá') }}</h2>
          <dl>
            <dt i18n>{{ i18n.t('Ngày giao dịch') }}</dt>
            <dd class="xnk-num">{{ dateText(i.txnDate) }}</dd>
            <dt i18n>{{ i18n.t('Hạn thanh toán') }}</dt>
            <dd>
              @if (waiting(i); as text) {
                <span class="muted">{{ text }}</span>
              } @else {
                <span class="xnk-num">{{ dateText(i.dueDate) }}</span>
              }
            </dd>
            <dt i18n>{{ i18n.t('Tỷ giá ngày giao dịch') }}</dt>
            <dd class="xnk-num">{{ rate()?.rateToBase ? money(rate()!.rateToBase) : '—' }}</dd>
            <dt i18n>{{ i18n.t('Mã tỷ giá đã dùng') }}</dt>
            <dd class="mono">{{ i.rateId ?? '—' }}</dd>
            <dt i18n>{{ i18n.t('Đơn hàng') }}</dt>
            <dd class="mono">{{ i.orderId ?? '—' }}</dd>
          </dl>
        </section>
      </div>

      <section class="table-wrap" aria-labelledby="alloc-title" style="max-width: 1080px">
        <h2 class="card__title" id="alloc-title" style="padding: 16px 16px 0; margin: 0" i18n>
          {{ i18n.t('Các lần thanh toán') }}
        </h2>
        <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
          <thead>
            <tr>
              <th scope="col" i18n>{{ i18n.t('Mã thanh toán') }}</th>
              <th scope="col" class="num" i18n>{{ i18n.t('Số tiền phân bổ') }}</th>
              <th scope="col" class="num" i18n>{{ i18n.t('Quy đổi VND') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (a of i.allocations ?? []; track $index) {
              <tr>
                <td>{{ a.paymentId ?? '—' }}</td>
                <td class="num xnk-num">{{ money(a.amount) }} {{ i.currency }}</td>
                <td class="num xnk-num">{{ money(a.baseAmount) }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="3" class="state" i18n>{{ i18n.t('Chưa có thanh toán nào.') }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </section>
    } @else if (!loadError()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    }
  `,
})
export class AccountItemDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có từ route /ledger/:id (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly api = inject(FINANCE_API);
  readonly partners = inject(PartnerDirectory);

  readonly item = signal<AccountItem | null>(null);
  readonly rate = signal<ExchangeRateItem | null>(null);
  readonly loadError = signal(false);
  readonly dueDateOpen = signal(false);

  readonly carryOver = computed(() => isCarryOverRate(this.rate()));
  /** Tỷ giá mang sang vì nguồn lỗi: báo bằng thông báo khi khoản này đang dùng tỷ giá đó. */
  private readonly carryHint = computed<string | null>(() =>
    this.carryOver()
      ? this.i18n.t(
          'Tỷ giá ngày giao dịch là tỷ giá mang sang vì nguồn lỗi. Quy đổi VND dùng tỷ giá này cho đến khi có tỷ giá mới.',
        )
      : null,
  );
  private readonly carryToast = showStatusNotice(this.carryHint, (text) => ({
    type: 'info',
    text,
  }));

  readonly statusInfo = computed(() => {
    const i = this.item();
    return i ? { label: accountStatusLabel(i.status), tone: accountStatusTone(i.status) } : null;
  });

  ngOnInit(): void {
    this.partners.load();
    this.api.getAccountItem(this.id()).subscribe({
      next: (item) => {
        this.item.set(item);
        this.loadError.set(false);
        if (item.txnDate) {
          this.api.lookupExchangeRate(item.currency, item.txnDate).subscribe({
            next: (rate) => this.rate.set(rate),
            error: () => this.rate.set(null),
          });
        }
      },
      error: () => this.loadError.set(true),
    });
  }

  kindText(kind: AccountItem['kind']): string {
    return accountKindLabel(kind);
  }

  statusText(status: AccountItem['status']): string {
    return accountStatusLabel(status);
  }

  tone(status: AccountItem['status']): FinanceTone {
    return accountStatusTone(status);
  }

  money(value: string | undefined): string {
    return value === undefined ? '—' : formatMoney(value);
  }

  installment(item: AccountItem): string {
    return installmentText(item);
  }

  waiting(item: AccountItem): string {
    return dueWaitingText(item);
  }

  isOpen(item: AccountItem): boolean {
    return isOpenItem(item);
  }

  onDueDateSaved(item: AccountItem): void {
    this.dueDateOpen.set(false);
    // Chỉ lấy hạn mới: phản hồi của lệnh ghi có thể không kèm các lần phân bổ như API chi tiết.
    this.item.update((current) => (current ? { ...current, dueDate: item.dueDate } : item));
  }

  dateText(value: string | null | undefined): string {
    return value ? formatDate(value) : '—';
  }
}
