import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { PLATFORM_API, type DashboardSummary } from '../platform/platform.api';
import { dashboardWidgetsFor, widgetValue, type DashboardWidget } from './role-widgets.logic';

/**
 * Bảng điều khiển theo vai trò: mỗi vai trò thấy bộ widget khác nhau, lọc thêm theo quyền.
 * Số liệu đến từ GET /dashboards/summary (backend đã thu hẹp theo phạm vi); trang không tự tính gì ngoài cộng counter.
 */
@Component({
  selector: 'xnk-role-dashboard',
  imports: [RouterLink],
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
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: var(--xnk-space-4);
    }
    .card {
      display: block;
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: var(--xnk-space-4);
      color: var(--xnk-text);
      text-decoration: none;
    }
    .card:hover {
      background: var(--xnk-hover);
    }
    .card:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: 2px;
    }
    .card__label {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .card__value {
      margin-top: var(--xnk-space-1);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .card--attention .card__value {
      color: var(--xnk-status-pending-fg);
    }
    .note {
      color: var(--xnk-status-rejected-fg);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    @if (widgets().length) {
      <div class="head">
        <h2 class="title" i18n>{{ i18n.t('Theo dõi hôm nay') }}</h2>
        <span class="role">{{ roleText() }}</span>
      </div>
      @if (error()) {
        <p class="note" role="alert" i18n>{{ i18n.t('Không tải được số liệu bảng điều khiển.') }}</p>
      }
      <div class="grid">
        @for (w of widgets(); track w.id) {
          <a class="card" [class.card--attention]="attention(w)" [routerLink]="w.route">
            <div class="card__label">{{ i18n.t(w.title) }}</div>
            <div class="card__value xnk-num">{{ valueText(w) }}</div>
          </a>
        }
      </div>
    }
  `,
})
export class RoleDashboardComponent implements OnInit {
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

  readonly roleText = computed(() => this.access.user()?.roles?.[0] ?? '');

  ngOnInit(): void {
    if (!this.widgets().length) return;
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
