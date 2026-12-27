import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalRef, NZ_MODAL_DATA } from 'ng-zorro-antd/modal';
import { HasPermissionDirective, TopbarComponent, XnkI18n } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { FINANCE_API } from '../finance.api';
import { DueDateModalComponent } from './due-date-modal.component';
import { dueWaitingText, installmentText, isOpenItem } from './due-date.logic';
import type { AccountItem, AccountKind, ExchangeRateItem } from '../finance.models';
import {
  accountKindLabel,
  accountStatusLabel,
  accountStatusTone,
  type FinanceTone,
} from '../finance-labels';
import { isCarryOverRate } from '../rates/rate.logic';

/** Dữ liệu truyền vào khi mở chi tiết trong popup (danh sách công nợ). */
export interface AccountItemDetailModalData {
  id: string;
}

/**
 * Chi tiết khoản công nợ. Dùng hai cách:
 * - Trong popup (mở từ danh sách, id lấy từ NZ_MODAL_DATA): header, KPI còn phải thu, thanh hành động ở footer.
 * - Trang riêng (/ledger/:id, id lấy từ route): có topbar như trước.
 * Cảnh báo khi tỷ giá của ngày giao dịch là tỷ giá mang sang: hiển thị inline trong nội dung.
 */
@Component({
  selector: 'xnk-account-item-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NzButtonModule,
    RouterLink,
    HasPermissionDirective,
    TopbarComponent,
    DueDateModalComponent,
  ],
  styles: [
    LIST_PAGE_STYLES,
    `
      .modal-head {
        padding-bottom: var(--xnk-space-4);
      }
      .modal-head__no {
        font-family: var(--xnk-font-mono);
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin-bottom: 4px;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
      }
      .title-row h2 {
        margin: 0;
        font-size: var(--xnk-text-lg);
        font-weight: 700;
      }
      .modal-head__sub {
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin-top: 4px;
      }
      .notice {
        border: 1px solid var(--xnk-status-pending-fg);
        background: var(--xnk-status-pending-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
        font-size: var(--xnk-text-sm);
      }
      .hero {
        padding: var(--xnk-space-4) var(--xnk-space-5);
        border-radius: 12px;
        background: var(--xnk-surface-muted);
        margin-bottom: var(--xnk-space-4);
      }
      .hero__row {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
      }
      .hero__label {
        font-size: var(--xnk-text-xs);
        color: var(--xnk-text-muted);
        margin-bottom: 4px;
      }
      .hero__value {
        font-size: 26px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .hero__meta {
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        font-variant-numeric: tabular-nums;
      }
      .bar-track {
        margin-top: 14px;
        height: 8px;
        border-radius: 4px;
        background: var(--xnk-rule);
        overflow: hidden;
      }
      .bar-fill {
        height: 100%;
        background: var(--xnk-status-approved-fg);
      }
      .grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: var(--xnk-space-5) var(--xnk-space-6);
        margin-bottom: var(--xnk-space-2);
      }
      .sec {
        font-size: var(--xnk-text-xs);
        font-weight: 600;
        color: var(--xnk-text-muted);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        margin: 0 0 var(--xnk-space-3);
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--xnk-space-2) var(--xnk-space-4);
        margin: 0 0 var(--xnk-space-3);
      }
      dt {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .alloc {
        display: flex;
        justify-content: space-between;
        gap: var(--xnk-space-3);
        font-size: var(--xnk-text-sm);
        padding: var(--xnk-space-2) 0;
        border-bottom: 1px solid var(--xnk-rule-soft);
      }
      .alloc:last-child {
        border-bottom: 0;
      }
      .muted-line {
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        padding-top: var(--xnk-space-2);
      }
      .modal-foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
        margin: var(--xnk-space-4) calc(var(--xnk-space-6) * -1) calc(var(--xnk-space-4) * -1);
        padding: var(--xnk-space-4) var(--xnk-space-6);
        border-top: 1px solid var(--xnk-rule);
        background: var(--xnk-rule-soft);
      }
      .bar {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      @media (max-width: 900px) {
        .grid {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    @if (!inModal) {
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
    } @else {
      <header class="modal-head">
        <div class="modal-head__no">{{ item()?.orderId ?? item()?.id ?? '…' }}</div>
        <div class="title-row">
          <h2 i18n>{{ i18n.t('Chi tiết công nợ') }}</h2>
          @if (statusInfo(); as s) {
            <span class="xnk-status" [class]="'xnk-status xnk-status--' + s.tone"
              >● {{ s.label }}</span
            >
          }
        </div>
        @if (item(); as i) {
          <div class="modal-head__sub">
            {{ partners.name(i.partnerId) }} · {{ i.currency }} ·
            @if (waiting(i); as text) {
              {{ text }}
            } @else {
              {{ i18n.t('Hạn thanh toán') }} {{ dateText(i.dueDate) }}
            }
          </div>
        }
      </header>
    }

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

      @if (carryHint(); as text) {
        <div class="notice" role="status">{{ text }}</div>
      }

      <div class="hero">
        <div class="hero__row">
          <div>
            <div class="hero__label">{{ outstandingLabel(i.kind) }}</div>
            <div class="hero__value xnk-num">{{ money(i.outstandingAmount) }} {{ i.currency }}</div>
          </div>
          @if (collected(); as c) {
            <div class="hero__meta">
              {{ collectedLabel(i.kind) }} {{ money(c.amount) }} / {{ money(i.originalAmount) }}
            </div>
          }
        </div>
        @if (collected(); as c) {
          <div
            class="bar-track"
            role="progressbar"
            [attr.aria-valuenow]="c.percent"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div class="bar-fill" [style.width.%]="c.percent"></div>
          </div>
        }
      </div>

      <div class="grid">
        <section aria-labelledby="conv-title">
          <h3 class="sec" id="conv-title" i18n>{{ i18n.t('Quy đổi') }}</h3>
          <dl>
            <dt i18n>{{ i18n.t('Số gốc') }}</dt>
            <dd class="xnk-num">{{ money(i.originalAmount) }} {{ i.currency }}</dd>
            <dt i18n>{{ i18n.t('Quy đổi VND') }}</dt>
            <dd class="xnk-num">{{ money(i.baseAmount) }}</dd>
            <dt i18n>{{ i18n.t('Tỷ giá ngày giao dịch') }}</dt>
            <dd class="xnk-num">{{ rate()?.rateToBase ? money(rate()!.rateToBase) : '—' }}</dd>
            <dt i18n>{{ i18n.t('Mã tỷ giá đã dùng') }}</dt>
            <dd class="mono">{{ i.rateId ?? '—' }}</dd>
            <dt i18n>{{ i18n.t('Ngày giao dịch') }}</dt>
            <dd class="xnk-num">{{ dateText(i.txnDate) }}</dd>
            @if (installment(i); as text) {
              <dt i18n>{{ i18n.t('Đợt thanh toán') }}</dt>
              <dd>{{ text }}</dd>
            }
          </dl>
        </section>

        <section aria-labelledby="alloc-title">
          <h3 class="sec" id="alloc-title" i18n>
            {{ i18n.t(i.kind === 'AR' ? 'Thu tiền' : 'Trả tiền') }}
          </h3>
          @for (a of i.allocations ?? []; track $index) {
            <div class="alloc">
              <span class="mono">{{ a.paymentId ?? '—' }}</span>
              <b class="xnk-num">{{ money(a.amount) }} {{ i.currency }}</b>
            </div>
          } @empty {
            <div class="muted-line" i18n>{{ i18n.t('Chưa có thanh toán nào.') }}</div>
          }
        </section>
      </div>

      @if (inModal) {
        <footer class="modal-foot">
          @if (isOpen(i)) {
            <button
              nz-button
              nzType="default"
              type="button"
              *xnkHasPermission="'payment:record'"
              (click)="dueDateOpen.set(true)"
            >
              {{ i18n.t('Đổi hạn thanh toán') }}
            </button>
          } @else {
            <span></span>
          }
          <div class="bar">
            @if (isOpen(i)) {
              <button
                nz-button
                nzType="primary"
                type="button"
                *xnkHasPermission="'payment:record'"
                (click)="recordPayment(i)"
              >
                {{ i.kind === 'AR' ? i18n.t('Ghi nhận thu tiền') : i18n.t('Ghi nhận trả tiền') }}
              </button>
            }
          </div>
        </footer>
      }
    } @else if (!loadError()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    }
  `,
})
export class AccountItemDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có từ route /ledger/:id (withComponentInputBinding). Trong popup để trống và lấy từ NZ_MODAL_DATA. */
  readonly id = input<string>();

  private readonly modalData = inject<AccountItemDetailModalData | null>(NZ_MODAL_DATA, {
    optional: true,
  });
  private readonly modalRef = inject<NzModalRef | null>(NzModalRef, { optional: true });
  private readonly router = inject(Router);
  /** Mở trong popup: ẩn topbar, hiện header và footer hành động. */
  readonly inModal = this.modalData !== null;
  readonly resolvedId = computed(() => this.id() ?? this.modalData?.id ?? '');

  private readonly api = inject(FINANCE_API);
  readonly partners = inject(PartnerDirectory);

  readonly item = signal<AccountItem | null>(null);
  readonly rate = signal<ExchangeRateItem | null>(null);
  readonly loadError = signal(false);
  readonly dueDateOpen = signal(false);

  readonly carryOver = computed(() => isCarryOverRate(this.rate()));
  /** Tỷ giá mang sang vì nguồn lỗi: giải thích số liệu ngay trong popup. */
  readonly carryHint = computed<string | null>(() =>
    this.carryOver()
      ? this.i18n.t(
          'Tỷ giá ngày giao dịch là tỷ giá mang sang vì nguồn lỗi. Quy đổi VND dùng tỷ giá này cho đến khi có tỷ giá mới.',
        )
      : null,
  );

  /** Phần đã thu/trả: số gốc trừ còn lại; null khi số liệu không hợp lệ. */
  readonly collected = computed<{ amount: string; percent: number } | null>(() => {
    const i = this.item();
    if (!i) {
      return null;
    }
    const original = Number(i.originalAmount);
    const outstanding = Number(i.outstandingAmount);
    if (!Number.isFinite(original) || !Number.isFinite(outstanding) || original <= 0) {
      return null;
    }
    const paid = Math.max(0, original - outstanding);
    return {
      amount: paid.toFixed(2),
      percent: Math.min(100, Math.round((paid / original) * 100)),
    };
  });

  readonly statusInfo = computed(() => {
    const i = this.item();
    return i ? { label: accountStatusLabel(i.status), tone: accountStatusTone(i.status) } : null;
  });

  ngOnInit(): void {
    this.partners.load();
    this.api.getAccountItem(this.resolvedId()).subscribe({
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

  outstandingLabel(kind: AccountKind): string {
    return kind === 'AR' ? this.i18n.t('Còn phải thu') : this.i18n.t('Còn phải trả');
  }

  collectedLabel(kind: AccountKind): string {
    return kind === 'AR' ? this.i18n.t('Đã thu') : this.i18n.t('Đã trả');
  }

  statusText(status: AccountItem['status']): string {
    return accountStatusLabel(status);
  }

  tone(status: AccountItem['status']): FinanceTone {
    return accountStatusTone(status);
  }

  money(value: string | undefined | null): string {
    return value === undefined || value === null ? '—' : formatMoney(value);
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

  /** Từ popup: đóng popup rồi sang màn ghi thanh toán với khoản này. */
  recordPayment(item: AccountItem): void {
    this.modalRef?.close();
    void this.router.navigate(['/ledger/payments'], { queryParams: { accountItemId: item.id } });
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
