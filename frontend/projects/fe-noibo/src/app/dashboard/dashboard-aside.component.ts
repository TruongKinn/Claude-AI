import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AccessContextStore, AccountAvatarService, XnkI18n } from 'shared-ui';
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
    /* Hai thẻ cùng nhịp: padding 20px, bo 12px, viền và tiêu đề cùng độ đậm */
    .card {
      background: var(--dash-card);
      border: 1px solid var(--dash-rule);
      border-radius: 12px;
      padding: 20px;
      min-width: 0;
    }
    .profile {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding-block: 24px;
      text-align: center;
      background: linear-gradient(180deg, var(--dash-card-hi), var(--dash-card));
    }
    .avatar--img {
      object-fit: cover;
      padding: 0;
    }
    .avatar {
      width: 76px;
      height: 76px;
      margin-bottom: var(--xnk-space-3);
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-size: 24px;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: var(--dash-text);
      background: var(--dash-track);
      box-shadow:
        0 0 0 3px var(--dash-card),
        0 0 0 4px var(--dash-accent);
    }
    .name {
      margin: 0;
      max-width: 100%;
      font-size: var(--xnk-text-md);
      font-weight: 600;
      line-height: 1.3;
      overflow-wrap: anywhere;
    }
    /* Vai trò dạng viên thuốc nhỏ, tách khỏi tên mà không cần thêm màu cứng */
    .role {
      margin: 4px 0 0;
      padding: 2px 12px;
      border-radius: 999px;
      background: var(--dash-track);
      color: var(--dash-muted);
      font-size: var(--xnk-text-xs);
      font-weight: 500;
      letter-spacing: 0.04em;
    }
    .title {
      margin: 0 0 var(--xnk-space-4);
      font-size: var(--xnk-text-md);
      font-weight: 600;
      line-height: 1.3;
    }
    .donut-wrap {
      display: grid;
      place-items: center;
      margin: 0 0 20px;
    }
    .donut {
      position: relative;
      width: 176px;
      height: 176px;
      border-radius: 50%;
    }
    .donut::after {
      content: '';
      position: absolute;
      inset: 24px;
      border-radius: 50%;
      background: var(--dash-card);
    }
    /* Số ở tâm vòng: flex giữa theo cả hai chiều. Class .xnk-num mặc định căn phải nên phải đặt text-align: center. */
    .donut__center {
      position: absolute;
      inset: 0;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      text-align: center;
    }
    .donut__value {
      font-size: 32px;
      font-weight: 600;
      line-height: 1;
      text-align: center;
    }
    .donut__label {
      color: var(--dash-muted);
      font-size: var(--xnk-text-xs);
      text-align: center;
    }
    .legend {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 14px;
    }
    /* Ba cột thẳng hàng: tên trạng thái | số đơn | phần trăm (cùng độ rộng nên cột số liệu không lệch) */
    .legend__head {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto 3.5rem;
      align-items: baseline;
      column-gap: var(--xnk-space-2);
      margin-bottom: 6px;
      font-size: var(--xnk-text-sm);
      color: var(--dash-text);
    }
    .legend__count {
      font-weight: 600;
    }
    .legend__pct {
      color: var(--dash-muted);
    }
    .legend__track {
      height: 6px;
      border-radius: 999px;
      background: var(--dash-track);
      overflow: hidden;
    }
    .legend__fill {
      display: block;
      height: 100%;
      border-radius: 999px;
      transition: width 500ms cubic-bezier(0.4, 0, 0.2, 1);
    }
    @media (prefers-reduced-motion: reduce) {
      .legend__fill {
        transition: none;
      }
    }
    .state {
      margin: 0;
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <section class="card profile" [attr.aria-label]="i18n.t('Hồ sơ người dùng')">
      @if (avatar.url(); as url) {
        <img class="avatar avatar--img" [src]="url" alt="" />
      } @else {
        <div class="avatar" aria-hidden="true">{{ initials() }}</div>
      }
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
                  <span class="xnk-num legend__count">{{ s.count }}</span>
                  <span class="xnk-num legend__pct">{{ s.percent }}%</span>
                </div>
                <div class="legend__track" aria-hidden="true">
                  <span
                    class="legend__fill"
                    [style.width.%]="s.percent"
                    [style.background]="s.color"
                  ></span>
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
  protected readonly avatar = inject(AccountAvatarService);
  private readonly access = inject(AccessContextStore);
  private readonly api = inject(DASHBOARD_DATA_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly user = computed(() => this.access.user());
  readonly roleText = computed(() => this.access.user()?.roles?.[0] ?? '');
  readonly initials = computed(() => {
    const name = this.access.user()?.fullName?.trim() ?? '';
    const parts = name.split(/\s+/).filter(Boolean);
    return parts.length
      ? (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
      : '•';
  });

  readonly canSeeOrders = computed(() =>
    (this.access.user()?.permissions ?? []).includes('order:read'),
  );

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
