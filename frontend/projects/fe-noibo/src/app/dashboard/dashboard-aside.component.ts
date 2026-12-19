import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { orderStatusLabel, orderStatusTone } from '../trade/trade-labels';
import type { ChartTone } from './dashboard-charts.logic';
import { donutGradient, donutSegments, type DonutSegment } from './dashboard-aside.logic';
import { DASHBOARD_DATA_API, type OrdersByStatusData } from './dashboard-data.api';

/** Màu theo tông trạng thái; dùng biến của vùng Tổng quan để đổi được giữa chế độ tối và sáng. */
const TONE_COLOR: Record<ChartTone, string> = {
  pending: 'var(--dash-amber)',
  approved: 'var(--dash-green)',
  rejected: 'var(--dash-red)',
  cancelled: 'var(--dash-gray)',
};

/**
 * Cột phải của Tổng quan: hồ sơ người dùng và biểu đồ vòng đơn hàng theo trạng thái (kèm thanh tiến độ).
 * Chỉ tải số liệu khi người dùng có quyền xem đơn hàng; nếu không thì không hiện khối thống kê.
 */
@Component({
  selector: 'xnk-dashboard-aside',
  styles: `
    :host {
      display: grid;
      gap: var(--xnk-space-4);
    }
    .card {
      background: var(--dash-card);
      border: 1px solid var(--dash-rule);
      border-radius: 12px;
      padding: var(--xnk-space-4);
      min-width: 0;
    }
    .profile {
      text-align: center;
      background: linear-gradient(180deg, var(--dash-card-hi), var(--dash-card));
    }
    .avatar {
      width: 84px;
      height: 84px;
      margin: 0 auto var(--xnk-space-3);
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-size: 26px;
      font-weight: 600;
      color: var(--dash-text);
      background: var(--dash-track);
      box-shadow: 0 0 0 3px var(--dash-card), 0 0 0 4px var(--dash-accent);
    }
    .name {
      margin: 0;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .role {
      margin: 2px 0 0;
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    .title {
      margin: 0 0 var(--xnk-space-3);
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .donut-wrap {
      display: grid;
      place-items: center;
      margin: var(--xnk-space-2) 0 var(--xnk-space-4);
    }
    .donut {
      position: relative;
      width: 180px;
      height: 180px;
      border-radius: 50%;
    }
    .donut::after {
      content: '';
      position: absolute;
      inset: 26px;
      border-radius: 50%;
      background: var(--dash-card);
    }
    .donut__center {
      position: absolute;
      inset: 0;
      z-index: 1;
      display: grid;
      place-content: center;
      text-align: center;
    }
    .donut__value {
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .donut__label {
      color: var(--dash-muted);
      font-size: var(--xnk-text-xs);
    }
    .legend {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: var(--xnk-space-3);
    }
    .legend__head {
      display: flex;
      justify-content: space-between;
      font-size: var(--xnk-text-sm);
      color: var(--dash-text);
      margin-bottom: 4px;
    }
    .legend__head span:last-child {
      color: var(--dash-muted);
    }
    .legend__track {
      height: 6px;
      border-radius: 3px;
      background: var(--dash-track);
      overflow: hidden;
    }
    .legend__fill {
      display: block;
      height: 100%;
      border-radius: 3px;
    }
    .state {
      margin: 0;
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <section class="card profile" [attr.aria-label]="i18n.t('Hồ sơ người dùng')">
      <div class="avatar" aria-hidden="true">{{ initials() }}</div>
      <p class="name">{{ user()?.fullName || '—' }}</p>
      <p class="role">{{ roleText() }}</p>
    </section>

    @if (canSeeOrders()) {
      <section class="card" [attr.aria-labelledby]="'aside-donut-title'" [attr.aria-busy]="!data()">
        <h2 class="title" id="aside-donut-title">{{ i18n.t('Đơn hàng theo trạng thái') }}</h2>

        @if (error()) {
          <p class="state" role="alert">{{ i18n.t('Không tải được số liệu.') }}</p>
        } @else if (!data()) {
          <p class="state" role="status">{{ i18n.t('Đang tải số liệu…') }}</p>
        } @else if (total() === 0) {
          <p class="state">{{ i18n.t('Chưa có dữ liệu trong phạm vi của bạn.') }}</p>
        } @else {
          <div class="donut-wrap">
            <div class="donut" aria-hidden="true" [style.background]="gradient()">
              <div class="donut__center">
                <span class="donut__value xnk-num">{{ total() }}</span>
                <span class="donut__label">{{ i18n.t('đơn hàng') }}</span>
              </div>
            </div>
          </div>

          <ul class="legend" role="list">
            @for (s of segments(); track s.key) {
              <li>
                <div class="legend__head">
                  <span>{{ s.label }}</span>
                  <span class="xnk-num">{{ s.count }} · {{ s.percent }}%</span>
                </div>
                <div class="legend__track" aria-hidden="true">
                  <span class="legend__fill" [style.width.%]="s.percent" [style.background]="s.color"></span>
                </div>
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
})
export class DashboardAsideComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly access = inject(AccessContextStore);
  private readonly api = inject(DASHBOARD_DATA_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly user = computed(() => this.access.user());
  readonly roleText = computed(() => this.access.user()?.roles?.[0] ?? '');
  readonly initials = computed(() => {
    const name = this.access.user()?.fullName?.trim() ?? '';
    const parts = name.split(/\s+/).filter(Boolean);
    return parts.length ? (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() : '•';
  });

  readonly canSeeOrders = computed(() => (this.access.user()?.permissions ?? []).includes('order:read'));

  readonly data = signal<OrdersByStatusData | null>(null);
  readonly error = signal(false);

  readonly total = computed(() => this.data()?.total ?? 0);

  readonly segments = computed<DonutSegment[]>(() => {
    const d = this.data();
    if (!d) return [];
    return donutSegments(
      d.items,
      (s) => orderStatusLabel(s),
      (s) => TONE_COLOR[orderStatusTone(s)],
    );
  });

  readonly gradient = computed(() => donutGradient(this.segments(), 'var(--dash-track)'));

  private started = false;

  constructor() {
    // Quyền có thể nạp sau khi trang mở: gọi một lần, khi đã biết người dùng có quyền xem đơn hàng.
    effect(() => {
      if (this.started || !this.canSeeOrders()) return;
      this.started = true;
      untracked(() =>
        this.api
          .ordersByStatus()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (d) => this.data.set(d),
            error: () => this.error.set(true),
          }),
      );
    });
  }
}
