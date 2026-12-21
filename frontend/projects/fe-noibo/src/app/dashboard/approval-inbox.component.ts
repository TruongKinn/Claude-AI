import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { MASTER_DATA_API } from '../master-data/master-data.api';
import { TRADE_API } from '../trade/trade.api';
import type { ContractItem, OrderItem } from '../trade/models';
import { approvalInboxSections } from '../trade/trade.logic';
import { formatMoney } from '../trade/trade-labels';
import { ageInDays, agingBuckets, barPercent } from './approval-aging.logic';
import { DONUT_RADIUS, donutSegments, type ChartBar } from './dashboard-charts.logic';

/** Số bản ghi tải mỗi mục (CursorPage cho phép tới 200). Đủ để biểu đồ phản ánh hàng đợi; đầy trang thì hiện "N+". */
const INBOX_LIMIT = 100;
const OLDEST_SHOWN = 3;

interface AgedRow<T> {
  row: T;
  age: number | null;
}

/**
 * Hộp duyệt ở Tổng quan: hợp đồng chờ duyệt (contract:approve) và đơn chờ duyệt (order:approve).
 * Mỗi mục: vài số tóm tắt, một thanh phân bố theo số ngày đã chờ, và vài mục chờ lâu nhất.
 * Mục nào không có quyền thì ẩn. Danh sách chỉ để mở và duyệt; backend vẫn kiểm tra quyền và người nộp.
 */
@Component({
  selector: 'xnk-approval-inbox',
  imports: [RouterLink],
  styles: `
    :host {
      display: block;
      margin-top: var(--xnk-space-6);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
      gap: var(--xnk-space-4);
    }
    .panel {
      background: var(--dash-card);
      border: 1px solid var(--dash-rule);
      border-radius: 8px;
      padding: var(--xnk-space-4) var(--xnk-space-6);
      min-width: 0;
    }
    .panel__head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: var(--xnk-space-3);
      margin-bottom: var(--xnk-space-3);
    }
    .panel__title {
      margin: 0;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .link {
      color: var(--dash-accent);
      font-size: var(--xnk-text-sm);
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
    }
    .link:hover {
      text-decoration: underline;
    }
    a:focus-visible {
      outline: 2px solid var(--dash-accent);
      outline-offset: 2px;
    }
    .state {
      margin: 0;
      padding: var(--xnk-space-4) 0;
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    .state--error {
      color: var(--dash-red);
    }

    /* Số tóm tắt: không khung, ngăn bằng vạch mảnh, giống hàng số của các widget khác. */
    .stats {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      margin-bottom: var(--xnk-space-4);
    }
    .stat {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      padding-left: var(--xnk-space-3);
      border-left: 2px solid var(--dash-rule);
    }
    .stat:first-child {
      padding-left: 0;
      border-left: 0;
    }
    .stat__label {
      color: var(--dash-muted);
      font-size: var(--xnk-text-xs);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .stat__value {
      font-size: var(--xnk-text-lg);
      font-weight: 600;
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .stat__value--warn {
      color: var(--dash-amber);
    }

    /* Phân bố theo ngày chờ: một thanh 10px như các thanh khác, chia đoạn theo nhóm tuổi. */
    .aging__title {
      display: block;
      margin-bottom: var(--xnk-space-2);
      color: var(--dash-muted);
      font-size: var(--xnk-text-xs);
    }
    .aging__dot {
      display: inline-block;
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 2px;
      background: var(--dash-amber);
    }

    /* Hợp đồng: cột đứng, đầu cột bo 4px, đáy neo vào đường nền. */
    .cols {
      list-style: none;
      margin: 0 0 var(--xnk-space-4);
      padding: 0;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--xnk-space-4);
    }
    .cols__item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .cols__value {
      font-size: var(--xnk-text-sm);
      font-weight: 600;
      line-height: 18px;
    }
    .cols__track {
      position: relative;
      width: 100%;
      max-width: 44px;
      height: 96px;
      border-bottom: 2px solid var(--dash-rule);
    }
    .cols__bar {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      border-radius: 4px 4px 0 0;
      background: var(--dash-amber);
      transform-origin: bottom center;
      animation: rise 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    @keyframes rise {
      from {
        transform: scaleY(0);
      }
    }
    .cols__key {
      color: var(--dash-muted);
      font-size: var(--xnk-text-xs);
    }

    /* Đơn hàng: vòng donut ở trái, chú thích ở phải. */
    .ring {
      display: flex;
      align-items: center;
      gap: var(--xnk-space-6);
      margin-bottom: var(--xnk-space-4);
    }
    .ring__chart {
      position: relative;
      flex: none;
      width: 128px;
      height: 128px;
    }
    .ring__chart svg {
      width: 100%;
      height: 100%;
      transform: rotate(-90deg);
      overflow: visible;
      animation: spin-in 1s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    @keyframes spin-in {
      from {
        opacity: 0;
        transform: rotate(-270deg) scale(0.6);
      }
      to {
        opacity: 1;
        transform: rotate(-90deg) scale(1);
      }
    }
    .ring__track,
    .ring__seg {
      fill: none;
      stroke-width: 12;
    }
    .ring__track {
      stroke: var(--dash-track);
    }
    .ring__seg {
      stroke: var(--dash-amber);
    }
    .ring__center {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }
    .ring__center strong {
      font-size: var(--xnk-text-xl, 24px);
      font-weight: 600;
      line-height: 1.1;
    }
    .ring__center span {
      color: var(--dash-muted);
      font-size: var(--xnk-text-xs);
    }
    .ring__legend {
      list-style: none;
      margin: 0;
      padding: 0;
      flex: 1;
      min-width: 0;
      display: grid;
      gap: var(--xnk-space-2);
    }
    .ring__item {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto 4ch;
      align-items: center;
      gap: var(--xnk-space-2);
      font-size: var(--xnk-text-sm);
    }
    .ring__key {
      color: var(--dash-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ring__item strong {
      font-weight: 600;
    }
    .ring__share {
      color: var(--dash-muted);
      font-size: var(--xnk-text-xs);
      text-align: right;
    }

    /* Danh sách mục chờ lâu nhất: hàng kiểu .bar của các widget khác. */
    .recent {
      list-style: none;
      margin: 0 -8px;
      padding: 0;
      display: grid;
      gap: 2px;
    }
    .recent__row {
      display: grid;
      grid-template-columns: minmax(80px, auto) minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--xnk-space-3);
      padding: 6px 8px;
      border-radius: 6px;
      color: var(--dash-text);
      font-size: var(--xnk-text-sm);
    }
    .recent__row:hover {
      background: var(--dash-hover);
    }
    .recent__no {
      color: var(--dash-accent);
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
    }
    .recent__no:hover {
      text-decoration: underline;
    }
    .recent__partner {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .recent__age {
      color: var(--dash-muted);
      white-space: nowrap;
    }
    .recent__age strong {
      color: var(--dash-text);
      font-weight: 600;
    }

    @media (prefers-reduced-motion: reduce) {
      .cols__bar,
      .ring__chart svg {
        animation: none;
      }
    }
    @media (max-width: 520px) {
      .stats {
        grid-template-columns: 1fr 1fr;
        row-gap: var(--xnk-space-3);
      }
      .stat:nth-child(3) {
        padding-left: 0;
        border-left: 0;
      }
      .ring {
        flex-direction: column;
        align-items: stretch;
      }
      .ring__chart {
        align-self: center;
      }
    }
  `,
  template: `
    @if (sections().contracts || sections().orders) {
      <div class="grid">
        @if (sections().contracts) {
          <section class="panel" aria-labelledby="inbox-contracts">
            <div class="panel__head">
              <h2 class="panel__title" id="inbox-contracts" i18n>
                {{ i18n.t('Hợp đồng chờ duyệt') }}
              </h2>
              <a class="link" routerLink="/contracts" i18n>{{ i18n.t('Xem tất cả') }}</a>
            </div>
            @if (contractError()) {
              <p class="state state--error" role="alert" i18n>
                {{ i18n.t('Không tải được hợp đồng chờ duyệt.') }}
              </p>
            } @else if (contractRows().length === 0) {
              <p class="state" i18n>{{ i18n.t('Không có hợp đồng nào chờ duyệt.') }}</p>
            } @else {
              <div class="stats">
                <div class="stat">
                  <span class="stat__label" i18n>{{ i18n.t('Đang chờ') }}</span>
                  <strong class="stat__value xnk-num">{{ contractCountText() }}</strong>
                </div>
                <div class="stat">
                  <span class="stat__label" i18n>{{ i18n.t('Cần Giám đốc XNK') }}</span>
                  <strong class="stat__value stat__value--warn xnk-num">{{
                    directorCount()
                  }}</strong>
                </div>
                <div class="stat">
                  <span class="stat__label" i18n>{{ i18n.t('Chờ lâu nhất (ngày)') }}</span>
                  <strong class="stat__value xnk-num">{{ contractOldest() }}</strong>
                </div>
              </div>

              <span class="aging__title" i18n>{{ i18n.t('Số ngày đã chờ') }}</span>
              <ul class="cols" role="img" [attr.aria-label]="agingSummary(contractAging())">
                @for (b of contractAging(); track b.key; let i = $index) {
                  <li class="cols__item">
                    <span class="cols__value xnk-num">{{ b.count }}</span>
                    <span class="cols__track">
                      <span
                        class="cols__bar"
                        [style.height.%]="barPercent(b.count, contractCounts())"
                        [style.opacity]="0.45 + i * 0.18"
                      ></span>
                    </span>
                    <span class="cols__key xnk-num">{{ b.key }}</span>
                  </li>
                }
              </ul>

              <ul class="recent" role="list">
                @for (item of contractRecent(); track item.row.id) {
                  <li class="recent__row">
                    <a class="recent__no" [routerLink]="['/contracts', item.row.id]">{{
                      item.row.no
                    }}</a>
                    <span class="recent__partner">{{ partnerName(item.row.partnerId) }}</span>
                    <span class="recent__age xnk-num">
                      <strong>{{ item.age ?? '—' }}</strong> {{ i18n.t('ngày') }}
                    </span>
                  </li>
                }
              </ul>
            }
          </section>
        }

        @if (sections().orders) {
          <section class="panel" aria-labelledby="inbox-orders">
            <div class="panel__head">
              <h2 class="panel__title" id="inbox-orders" i18n>
                {{ i18n.t('Đơn hàng chờ duyệt') }}
              </h2>
              <a class="link" routerLink="/orders" i18n>{{ i18n.t('Xem tất cả') }}</a>
            </div>
            @if (orderError()) {
              <p class="state state--error" role="alert" i18n>
                {{ i18n.t('Không tải được đơn hàng chờ duyệt.') }}
              </p>
            } @else if (orderRows().length === 0) {
              <p class="state" i18n>{{ i18n.t('Không có đơn hàng nào chờ duyệt.') }}</p>
            } @else {
              <div class="stats">
                <div class="stat">
                  <span class="stat__label" i18n>{{ i18n.t('Đang chờ') }}</span>
                  <strong class="stat__value xnk-num">{{ orderCountText() }}</strong>
                </div>
                <div class="stat">
                  <span class="stat__label" i18n>{{ i18n.t('Tổng tiền') }}</span>
                  <strong class="stat__value xnk-num">{{ orderTotalText() }}</strong>
                </div>
                <div class="stat">
                  <span class="stat__label" i18n>{{ i18n.t('Chờ lâu nhất (ngày)') }}</span>
                  <strong class="stat__value xnk-num">{{ orderOldest() }}</strong>
                </div>
              </div>

              <span class="aging__title" i18n>{{ i18n.t('Số ngày đã chờ') }}</span>
              <div class="ring">
                <div class="ring__chart" role="img" [attr.aria-label]="agingSummary(orderAging())">
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    <circle class="ring__track" cx="50" cy="50" [attr.r]="radius" />
                    @for (s of orderDonut(); track s.key; let i = $index) {
                      @if (s.value > 0) {
                        <circle
                          class="ring__seg"
                          cx="50"
                          cy="50"
                          [attr.r]="radius"
                          [attr.stroke-dasharray]="s.dash"
                          [attr.stroke-dashoffset]="s.offset"
                          [style.opacity]="0.45 + i * 0.18"
                        />
                      }
                    }
                  </svg>
                  <div class="ring__center">
                    <strong class="xnk-num">{{ orderCountText() }}</strong>
                    <span i18n>{{ i18n.t('Đang chờ') }}</span>
                  </div>
                </div>
                <ul class="ring__legend" role="list">
                  @for (s of orderDonut(); track s.key; let i = $index) {
                    <li class="ring__item">
                      <span class="aging__dot" [style.opacity]="0.45 + i * 0.18"></span>
                      <span class="ring__key xnk-num">{{ s.key }} {{ i18n.t('ngày') }}</span>
                      <strong class="xnk-num">{{ s.value }}</strong>
                      <span class="ring__share xnk-num">{{ s.share }}%</span>
                    </li>
                  }
                </ul>
              </div>

              <ul class="recent" role="list">
                @for (item of orderRecent(); track item.row.id) {
                  <li class="recent__row">
                    <a class="recent__no" [routerLink]="['/orders', item.row.id]">{{
                      item.row.no
                    }}</a>
                    <span class="recent__partner">{{ partnerName(item.row.partnerId) }}</span>
                    <span class="recent__age xnk-num">
                      <strong>{{ item.age ?? '—' }}</strong> {{ i18n.t('ngày') }}
                    </span>
                  </li>
                }
              </ul>
            }
          </section>
        }
      </div>
    }
  `,
})
export class ApprovalInboxComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(TRADE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly barPercent = barPercent;
  protected readonly radius = DONUT_RADIUS;
  private readonly today = new Date();

  /** Mục nào hiện: theo quyền của người đăng nhập (approvalInboxSections). */
  readonly sections = computed(() => {
    const user = this.access.user();
    return approvalInboxSections({
      id: user?.id ?? '',
      permissions: user?.permissions ?? [],
      roles: user?.roles ?? [],
    });
  });

  readonly contractRows = signal<ContractItem[]>([]);
  readonly orderRows = signal<OrderItem[]>([]);
  readonly contractError = signal(false);
  readonly orderError = signal(false);
  private readonly partners = signal<Map<string, string>>(new Map());
  private started = false;

  // Hợp đồng: tuổi tính từ ngày ký.
  readonly contractAging = computed(() =>
    agingBuckets(this.contractRows().map((c) => ageInDays(c.signedDate, this.today))),
  );
  readonly contractCountText = computed(() => this.countText(this.contractRows().length));
  readonly orderCountText = computed(() => this.countText(this.orderRows().length));
  readonly contractCounts = computed(() => this.contractAging().map((b) => b.count));
  readonly directorCount = computed(
    () => this.contractRows().filter((c) => c.requiresDirectorApproval).length,
  );
  readonly contractRecent = computed(() =>
    this.agedRecent(this.contractRows(), (c) => c.signedDate),
  );
  readonly contractOldest = computed(() => this.oldestOf(this.contractRecent()));

  // Đơn hàng: tuổi tính từ ngày đơn.
  readonly orderAging = computed(() =>
    agingBuckets(this.orderRows().map((o) => ageInDays(o.orderDate, this.today))),
  );
  /** Các đoạn vòng donut; dùng lại hình học của donut ở widget biểu đồ. */
  readonly orderDonut = computed(() =>
    donutSegments(
      this.orderAging().map((b): ChartBar => ({
        key: b.key,
        label: b.key,
        value: b.count,
        valueText: String(b.count),
        percent: 0,
        tone: 'pending',
        link: null,
        aria: `${b.key}: ${b.count}`,
      })),
    ),
  );
  readonly orderRecent = computed(() => this.agedRecent(this.orderRows(), (o) => o.orderDate));
  readonly orderOldest = computed(() => this.oldestOf(this.orderRecent()));
  readonly orderTotalText = computed(() => {
    const totals = new Map<string, number>();
    for (const o of this.orderRows()) {
      totals.set(o.currency, (totals.get(o.currency) ?? 0) + Number(o.totalAmount ?? 0));
    }
    if (totals.size === 0) {
      return '—';
    }
    return [...totals.entries()]
      .map(([cur, sum]) => `${formatMoney(String(sum))} ${cur}`)
      .join(' · ');
  });

  constructor() {
    // /me có thể chưa nạp khi Tổng quan mở; chạy khi đã biết quyền, và chỉ một lần.
    effect(() => {
      const sections = this.sections();
      if (this.started || (!sections.contracts && !sections.orders)) {
        return;
      }
      this.started = true;
      untracked(() => this.load(sections));
    });
  }

  partnerName(id: string): string {
    return this.partners().get(id) ?? id.slice(0, 8);
  }

  /** Đầy trang tức là có thể còn nữa: hiện "100+" thay vì số tròn gây hiểu nhầm. */
  private countText(count: number): string {
    return count >= INBOX_LIMIT ? `${INBOX_LIMIT}+` : String(count);
  }

  agingSummary(buckets: readonly { key: string; count: number }[]): string {
    return buckets.map((b) => `${b.key}: ${b.count}`).join(', ');
  }

  private agedRecent<T extends { id: string }>(
    rows: readonly T[],
    dateOf: (row: T) => string | undefined,
  ): AgedRow<T>[] {
    return rows
      .map((row) => ({ row, age: ageInDays(dateOf(row), this.today) }))
      .sort((a, b) => (b.age ?? -1) - (a.age ?? -1))
      .slice(0, OLDEST_SHOWN);
  }

  private oldestOf<T>(items: readonly AgedRow<T>[]): number {
    return Math.max(0, ...items.map((i) => i.age ?? 0));
  }

  private load(sections: { contracts: boolean; orders: boolean }): void {
    this.master
      .listPartners({ limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.partners.set(new Map(page.items.map((p) => [p.id, p.name]))),
        error: () => this.partners.set(new Map()),
      });
    if (sections.contracts) {
      this.api
        .listContracts({ status: 'PENDING_APPROVAL', limit: INBOX_LIMIT })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (page) => this.contractRows.set(page.items),
          error: () => this.contractError.set(true),
        });
    }
    if (sections.orders) {
      this.api
        .listOrders({ status: 'SUBMITTED', limit: INBOX_LIMIT })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (page) => this.orderRows.set(page.items),
          error: () => this.orderError.set(true),
        });
    }
  }
}
