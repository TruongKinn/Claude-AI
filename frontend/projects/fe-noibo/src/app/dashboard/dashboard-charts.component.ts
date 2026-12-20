import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map, shareReplay } from 'rxjs';
import type { Observable } from 'rxjs';
import { AccessContextStore, XnkI18n, xnkT } from 'shared-ui';
import { JOBS_API } from '../admin/jobs/jobs.api';
import { serviceLabel } from '../admin/jobs/jobs.logic';
import { formatDate } from '../trade/trade-labels';
import {
  chartWidgetsFor,
  contractBars,
  debtGroups,
  documentBars,
  dueKindLabel,
  hasDebt,
  jobHealthBars,
  orderBars,
  shipmentBars,
  sumOf,
  type ChartBar,
  type ChartWidgetDef,
  type ChartWidgetKey,
  type DebtGroup,
  type DueItem,
  type DueKind,
} from './dashboard-charts.logic';
import { DASHBOARD_DATA_API, type OrdersByStatusData } from './dashboard-data.api';
import { CHART_VISUAL } from './dashboard-visuals.logic';
import {
  ColumnsChartComponent,
  DonutChartComponent,
  GaugeChartComponent,
  PipelineChartComponent,
  StackedBarChartComponent,
} from './dashboard-visuals.component';
import { NzButtonModule } from 'ng-zorro-antd/button';

/** Trạng thái tải của một widget: đang tải, lỗi, hoặc có dữ liệu. */
type Slot<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T };

/** Dữ liệu đã chuẩn bị để vẽ: các cột theo trạng thái cùng ghi chú. */
interface BarsView {
  kind: 'bars';
  bars: ChartBar[];
  total: number;
  note: string | null;
}
interface DebtView {
  kind: 'debt';
  items: DueItem[];
  withoutDueDate: number;
  asOf: string;
}
type View = BarsView | DebtView;

/**
 * Biểu đồ theo vai trò. Mỗi widget dùng một dạng riêng, chọn theo dữ liệu (xem CHART_VISUAL): cột, donut,
 * thanh xếp chồng, chuỗi giai đoạn, đồng hồ, và thanh công nợ. Vẽ bằng SVG/HTML/CSS, không thêm thư viện.
 * Mỗi widget tự tải số liệu đã thu hẹp theo phạm vi của người dùng. Bấm vào đâu cũng đi tới danh sách đã lọc.
 * Component được tải lười từ Tổng quan.
 */
@Component({
  selector: 'xnk-dashboard-charts',
  imports: [
    NzButtonModule,
    RouterLink,
    ColumnsChartComponent,
    DonutChartComponent,
    StackedBarChartComponent,
    PipelineChartComponent,
    GaugeChartComponent,
  ],
  styles: `
    :host {
      display: block;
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
    a:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--dash-accent);
      outline-offset: 2px;
    }
    .bars {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 2px;
    }
    .bar {
      display: grid;
      grid-template-columns: minmax(96px, 150px) minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--xnk-space-3);
      padding: 6px 8px;
      margin: 0 -8px;
      border-radius: 6px;
      color: var(--dash-text);
      text-decoration: none;
    }
    .bar:hover {
      background: var(--dash-hover);
    }
    .bar__label {
      font-size: var(--xnk-text-sm);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bar__track {
      height: 10px;
      border-radius: 5px;
      background: var(--dash-track);
      overflow: hidden;
    }
    .bar__fill {
      display: block;
      height: 100%;
      border-radius: 5px;
      min-width: 0;
      transform-origin: left center;
      animation: grow 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    @keyframes grow {
      from {
        transform: scaleX(0);
      }
    }
    .tone--pending {
      background: var(--dash-amber);
    }
    .tone--approved {
      background: var(--dash-green);
    }
    .tone--rejected {
      background: var(--dash-red);
    }
    .tone--cancelled {
      background: var(--dash-gray);
    }
    .bar__value {
      min-width: 2ch;
      text-align: right;
      font-size: var(--xnk-text-sm);
      font-weight: 600;
    }
    .bar--wide {
      grid-template-columns: minmax(120px, 170px) minmax(0, 1fr) minmax(86px, auto);
    }
    .group + .group {
      margin-top: var(--xnk-space-4);
    }
    .group__head {
      display: flex;
      justify-content: space-between;
      font-size: var(--xnk-text-sm);
      color: var(--dash-muted);
      margin-bottom: 2px;
    }
    .group__head strong {
      color: var(--dash-text);
    }
    .seg {
      display: inline-flex;
      border: 1px solid var(--dash-rule);
      border-radius: 6px;
      overflow: hidden;
      margin-bottom: var(--xnk-space-3);
    }
    .seg button {
      border: 0;
      background: var(--dash-card);
      padding: 4px 12px;
      font: inherit;
      font-size: var(--xnk-text-sm);
      color: var(--dash-text);
      cursor: pointer;
    }
    .seg button + button {
      border-left: 1px solid var(--dash-rule);
    }
    .seg button[aria-pressed='true'] {
      background: var(--dash-accent);
      color: #fff;
    }
    .note {
      margin: var(--xnk-space-3) 0 0;
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    .state {
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
      padding: var(--xnk-space-4) 0;
    }
    .state--error {
      color: var(--dash-red);
    }
    .skeleton {
      display: grid;
      gap: 14px;
      padding: 6px 0;
    }
    .skeleton i {
      display: block;
      height: 10px;
      border-radius: 5px;
      background: linear-gradient(90deg, var(--dash-track), var(--dash-hover), var(--dash-track));
      background-size: 200% 100%;
      animation: shimmer 1.4s linear infinite;
    }
    @keyframes shimmer {
      to {
        background-position: -200% 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .skeleton i,
      .bar__fill {
        animation: none;
      }
    }
    @media (max-width: 520px) {
      .bar,
      .bar--wide {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      .bar__track {
        grid-column: 1 / -1;
        order: 3;
      }
    }
  `,
  template: `
    <div class="grid">
      @for (w of widgets(); track w.key) {
        <section
          class="panel"
          [attr.aria-labelledby]="'chart-' + w.key"
          [attr.aria-busy]="slotState(w.key) === 'loading'"
        >
          <div class="panel__head">
            <h2 class="panel__title" [id]="'chart-' + w.key">{{ i18n.t(w.title) }}</h2>
            <a class="link" [routerLink]="w.route">{{ i18n.t('Xem tất cả') }}</a>
          </div>

          @switch (slotState(w.key)) {
            @case ('loading') {
              <div class="skeleton" role="status" [attr.aria-label]="i18n.t('Đang tải số liệu…')">
                <i style="width: 88%"></i><i style="width: 62%"></i><i style="width: 74%"></i
                ><i style="width: 40%"></i>
              </div>
            }
            @case ('error') {
              <p class="state state--error" role="alert">
                {{ i18n.t('Không tải được số liệu.') }}
                <button type="button" nz-button nzType="default" (click)="reload(w.key)">
                  {{ i18n.t('Thử lại') }}
                </button>
              </p>
            }
            @default {
              @if (viewOf(w.key); as v) {
                @if (v.kind === 'bars') {
                  @if (v.total === 0 && w.key !== 'jobs-health') {
                    <p class="state">{{ i18n.t('Chưa có dữ liệu trong phạm vi của bạn.') }}</p>
                  } @else {
                    @switch (visualOf(w.key)) {
                      @case ('columns') {
                        <xnk-columns-chart [bars]="v.bars" />
                      }
                      @case ('donut') {
                        <xnk-donut-chart [bars]="v.bars" [centerLabel]="i18n.t('Tổng')" />
                      }
                      @case ('stacked') {
                        <xnk-stacked-bar-chart [bars]="v.bars" />
                      }
                      @case ('pipeline') {
                        <xnk-pipeline-chart [bars]="v.bars" />
                      }
                      @case ('gauge') {
                        <xnk-gauge-chart [bars]="v.bars" [caption]="i18n.t('Ổn định')" />
                      }
                    }
                  }
                  @if (v.note) {
                    <p class="note">{{ v.note }}</p>
                  }
                } @else {
                  <div class="seg" role="group" [attr.aria-label]="i18n.t('Loại công nợ')">
                    @for (k of dueKinds; track k) {
                      <button
                        nz-button
                        nzType="default"
                        type="button"
                        [attr.aria-pressed]="dueKind() === k"
                        (click)="dueKind.set(k)"
                      >
                        {{ kindLabel(k) }}
                      </button>
                    }
                  </div>
                  @if (debtOf(v); as groups) {
                    @if (groups.length === 0) {
                      <p class="state">
                        {{ i18n.t('Không có công nợ còn số dư trong phạm vi của bạn.') }}
                      </p>
                    }
                    @for (g of groups; track g.currency) {
                      <div class="group">
                        <div class="group__head">
                          <span>{{ g.currency }}</span>
                          <span
                            >{{ i18n.t('Tổng') }}
                            <strong class="xnk-num">{{ g.totalText }}</strong></span
                          >
                        </div>
                        <ul class="bars" role="list">
                          @for (b of g.bars; track b.key) {
                            <li>
                              <a
                                class="bar bar--wide"
                                [routerLink]="b.link?.route"
                                [queryParams]="b.link?.query"
                                [attr.aria-label]="b.aria"
                              >
                                <span class="bar__label">{{ b.label }}</span>
                                <span class="bar__track" aria-hidden="true"
                                  ><span
                                    class="bar__fill"
                                    [class]="'bar__fill tone--' + b.tone"
                                    [style.width.%]="b.percent"
                                  ></span
                                ></span>
                                <span class="bar__value xnk-num">{{ b.valueText }}</span>
                              </a>
                            </li>
                          }
                        </ul>
                      </div>
                    }
                  }
                  @if (v.withoutDueDate > 0) {
                    <p class="note">
                      {{
                        i18n.t(
                          '{count} khoản chưa có hạn thanh toán nên chưa được tính vào các nhóm trên.',
                          { count: v.withoutDueDate }
                        )
                      }}
                    </p>
                  }
                  <p class="note">
                    {{ i18n.t('Tính đến ngày {date}.', { date: dateText(v.asOf) }) }}
                  </p>
                }
              }
            }
          }
        </section>
      }
    </div>
  `,
})
export class DashboardChartsComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly access = inject(AccessContextStore);
  private readonly data = inject(DASHBOARD_DATA_API);
  private readonly jobs = inject(JOBS_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly dueKinds: readonly DueKind[] = ['AR', 'AP'];
  readonly dueKind = signal<DueKind>('AR');

  readonly widgets = computed<ChartWidgetDef[]>(() => {
    const user = this.access.user();
    return user ? chartWidgetsFor(user.roles ?? [], user.permissions ?? []) : [];
  });

  private readonly slots = signal<Partial<Record<ChartWidgetKey, Slot<View>>>>({});
  private readonly started = new Set<ChartWidgetKey>();

  constructor() {
    // Hồ sơ người dùng có thể nạp sau khi trang mở: bắt đầu tải khi biết widget, mỗi widget một lần.
    effect(() => {
      const keys = this.widgets().map((w) => w.key);
      untracked(() => {
        for (const key of keys) {
          if (!this.started.has(key)) {
            this.started.add(key);
            this.load(key);
          }
        }
      });
    });
  }

  slotState(key: ChartWidgetKey): 'loading' | 'error' | 'ready' {
    return this.slots()[key]?.state ?? 'loading';
  }

  viewOf(key: ChartWidgetKey): View | null {
    const slot = this.slots()[key];
    return slot?.state === 'ready' ? slot.data : null;
  }

  visualOf(key: ChartWidgetKey): (typeof CHART_VISUAL)[ChartWidgetKey] {
    return CHART_VISUAL[key];
  }

  debtOf(v: DebtView): DebtGroup[] {
    return hasDebt(v.items, this.dueKind()) ? debtGroups(v.items, this.dueKind()) : [];
  }

  kindLabel(kind: DueKind): string {
    return dueKindLabel(kind);
  }

  dateText(value: string): string {
    return formatDate(value);
  }

  reload(key: ChartWidgetKey): void {
    if (key === 'orders-by-status' || key === 'contracts-by-status') {
      // Hai biểu đồ chung một phản hồi: tải lại cả hai bằng một lần gọi mới.
      this.ordersShared = null;
      this.load('orders-by-status');
      if (this.widgets().some((w) => w.key === 'contracts-by-status'))
        this.load('contracts-by-status');
      return;
    }
    this.load(key);
  }

  private load(key: ChartWidgetKey): void {
    this.set(key, { state: 'loading' });
    const source = this.sourceOf(key);
    if (!source) return;
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (view) => this.set(key, { state: 'ready', data: view }),
      error: () => this.set(key, { state: 'error' }),
    });
  }

  /** Đơn hàng và hợp đồng cùng một phản hồi: hai biểu đồ dùng chung một lần gọi, tải lại thì gọi mới. */
  private ordersShared: Observable<OrdersByStatusData> | null = null;

  private ordersOnce(): Observable<OrdersByStatusData> {
    this.ordersShared ??= this.data.ordersByStatus().pipe(shareReplay(1));
    return this.ordersShared;
  }

  private set(key: ChartWidgetKey, slot: Slot<View>): void {
    this.slots.update((s) => ({ ...s, [key]: slot }));
  }

  private sourceOf(key: ChartWidgetKey): Observable<View> | null {
    switch (key) {
      case 'orders-by-status':
        return view(this.ordersOnce(), (r): View => {
          const bars = orderBars(r.items);
          return { kind: 'bars', bars, total: r.total, note: null };
        });
      case 'contracts-by-status':
        return view(this.ordersOnce(), (r): View => {
          const bars = contractBars(r.contracts);
          return { kind: 'bars', bars, total: sumOf(r.contracts), note: null };
        });
      case 'documents-by-status':
        return view(this.data.documentsByStatus(), (r): View => ({
          kind: 'bars',
          bars: documentBars(r.items),
          total: r.total,
          note: null,
        }));
      case 'shipments-in-flight':
        return view(this.data.shipmentsInFlight(), (r): View => {
          return { kind: 'bars', bars: shipmentBars(r.items), total: r.total, note: null };
        });
      case 'receivables-due':
        return view(this.data.receivablesDue(), (r): View => ({
          kind: 'debt',
          items: r.items,
          withoutDueDate: r.withoutDueDate,
          asOf: r.asOf,
        }));
      case 'jobs-health':
        return view(this.jobs.listJobs(), (r): View => {
          const unavailable = r.unavailableServices.map((s) => serviceLabel(s)).join(', ');
          return {
            kind: 'bars',
            bars: jobHealthBars(r.jobs),
            total: r.jobs.length,
            note: unavailable
              ? xnkT('Không kết nối được: {services}.', { services: unavailable })
              : null,
          };
        });
      default:
        return null;
    }
  }
}

function view<A>(source: Observable<A>, project: (a: A) => View): Observable<View> {
  return source.pipe(map(project));
}
