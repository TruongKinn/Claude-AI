import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { PLATFORM_API, type DashboardSummary } from '../platform/platform.api';
import { DashboardChartsComponent } from './dashboard-charts.component';
import { chartWidgetsFor } from './dashboard-charts.logic';
import { dashboardWidgetsFor, widgetValue, type DashboardWidget } from './role-widgets.logic';

/**
 * Bảng điều khiển theo vai trò: mỗi vai trò thấy bộ widget khác nhau, lọc thêm theo quyền.
 * Số liệu đến từ GET /dashboards/summary (backend đã thu hẹp theo phạm vi); trang không tự tính gì ngoài cộng counter.
 */
@Component({
  selector: 'xnk-role-dashboard',
  imports: [RouterLink, DashboardChartsComponent],
  styles: `
    :host {
      display: block;
      margin-bottom: var(--xnk-space-6);
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: var(--xnk-space-3);
    }
    .title {
      margin: 0;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .role {
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: var(--xnk-space-4);
    }
    .card {
      display: block;
      background: var(--dash-card);
      border: 1px solid var(--dash-rule);
      border-radius: 12px;
      padding: var(--xnk-space-4) var(--xnk-space-6);
      color: var(--dash-text);
      text-decoration: none;
      transition: background-color 0.15s ease;
    }
    .card:hover {
      background: var(--dash-hover);
    }
    .card:focus-visible {
      outline: 2px solid var(--dash-accent);
      outline-offset: 2px;
    }
    .card__label {
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    .card__value {
      margin-top: var(--xnk-space-1);
      font-size: 32px;
      font-weight: 500;
      line-height: 1.2;
    }
    /* Mục cần xử lý: viền tím sáng, nổi bật giữa các thẻ */
    .card--attention {
      border-color: var(--dash-accent);
      background: linear-gradient(135deg, var(--dash-card-hi), var(--dash-card));
      box-shadow: 0 0 0 1px var(--dash-accent-glow), 0 8px 24px -12px var(--dash-accent-glow);
    }
    .charts {
      margin-top: var(--xnk-space-4);
    }
    .charts__placeholder {
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    .note {
      color: var(--dash-red);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    @if (shownWidgets().length || charts().length) {
      <div class="head">
        <h2 class="title" i18n>{{ i18n.t('Theo dõi hôm nay') }}</h2>
        <span class="role">{{ roleText() }}</span>
      </div>
      @if (error()) {
        <p class="note" role="alert" i18n>{{ i18n.t('Không tải được số liệu bảng điều khiển.') }}</p>
      }
      @if (shownWidgets().length) {
        <div class="grid">
          @for (w of shownWidgets(); track w.id) {
            <a class="card" [class.card--attention]="attention(w)" [routerLink]="w.route">
              <div class="card__label">{{ i18n.t(w.title) }}</div>
              <div class="card__value xnk-num">{{ valueText(w) }}</div>
            </a>
          }
        </div>
      }
      @if (charts().length) {
        <div class="charts">
          <!-- Biểu đồ tải lười: không tính vào gói chính của trang Tổng quan. -->
          @defer {
            <xnk-dashboard-charts />
          } @placeholder {
            <div class="charts__placeholder" role="status">{{ i18n.t('Đang tải số liệu…') }}</div>
          }
        </div>
      }
    }
  `,
})
export class RoleDashboardComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PLATFORM_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly summary = signal<DashboardSummary | null>(null);
  readonly error = signal(false);

  /** Widget theo vai trò và quyền hiện tại. Không có vai trò phù hợp thì không hiện khối này. */
  readonly widgets = computed(() => {
    const user = this.access.user();
    if (!user) return [];
    return dashboardWidgetsFor(user.roles ?? [], user.permissions ?? []);
  });

  /** Thẻ số chỉ hiện khi backend có số liệu cho thẻ đó (không hiện dấu gạch thay cho dữ liệu thiếu). */
  readonly shownWidgets = computed(() => {
    const s = this.summary();
    return s ? this.widgets().filter((w) => widgetValue(w, s) !== null) : [];
  });

  /** Biểu đồ theo vai trò và quyền hiện tại (tải lười; mỗi biểu đồ tự gọi service sở hữu dữ liệu). */
  readonly charts = computed(() => {
    const user = this.access.user();
    return user ? chartWidgetsFor(user.roles ?? [], user.permissions ?? []) : [];
  });

  readonly roleText = computed(() => this.access.user()?.roles?.[0] ?? '');

  private started = false;

  constructor() {
    // /me có thể chưa nạp khi Tổng quan mở: tải khi đã biết widget, một lần. Counter chỉ dùng cho thẻ số.
    effect(() => {
      if (this.started || this.widgets().length === 0) return;
      this.started = true;
      untracked(() => this.loadSummary());
    });
  }

  private loadSummary(): void {
    this.api
      .getDashboardSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => this.summary.set(s),
        error: () => this.error.set(true),
      });
  }

  valueText(w: DashboardWidget): string {
    const s = this.summary();
    if (!s) return '—';
    const value = widgetValue(w, s);
    return value === null ? '—' : String(value);
  }

  /** Mục cần xử lý ngay được tô màu hổ phách (cờ attention trong danh mục widget). */
  attention(w: DashboardWidget): boolean {
    return w.attention === true;
  }
}
