import { Component, computed, inject } from '@angular/core';
import { AccessContextStore, TopbarComponent, XnkI18n } from 'shared-ui';
import { ApprovalInboxComponent } from '../dashboard/approval-inbox.component';
import { DashboardAsideComponent } from '../dashboard/dashboard-aside.component';
import { RoleDashboardComponent } from '../dashboard/role-dashboard.component';

/**
 * Tổng quan: số liệu thật theo vai trò (thẻ số và biểu đồ ở RoleDashboardComponent, tải lười), hàng chờ duyệt,
 * và cột phải (hồ sơ + thống kê đơn hàng). Mọi con số đến từ backend và đã thu hẹp theo phạm vi của người dùng.
 *
 * Màu lấy từ token chung --xnk-* (có bản tối và sáng ở _theme.scss); vùng này chỉ ánh xạ sang biến --dash-*.
 */
@Component({
  selector: 'xnk-overview-page',
  imports: [TopbarComponent, ApprovalInboxComponent, RoleDashboardComponent, DashboardAsideComponent],
  styles: `
    :host {
      display: block;
    }
    .dash {
      --dash-bg: var(--xnk-mist);
      --dash-card: var(--xnk-paper);
      --dash-card-hi: var(--xnk-hover);
      --dash-rule: var(--xnk-rule);
      --dash-text: var(--xnk-text);
      --dash-muted: var(--xnk-text-muted);
      --dash-accent: var(--xnk-focus);
      --dash-accent-glow: color-mix(in srgb, var(--xnk-focus) 45%, transparent);
      --dash-green: var(--xnk-status-approved-fg);
      --dash-amber: var(--xnk-status-pending-fg);
      --dash-red: var(--xnk-status-rejected-fg);
      --dash-gray: var(--xnk-status-cancelled-fg);
      --dash-track: var(--xnk-selected);
      --dash-hover: var(--xnk-hover);

      display: grid;
      grid-template-columns: minmax(0, 1fr) 320px;
      gap: var(--xnk-space-6);
      padding: var(--xnk-space-6);
      border-radius: 14px;
      background: var(--dash-bg);
      color: var(--dash-text);
    }
    .greeting {
      margin: 0 0 var(--xnk-space-1);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .sub {
      margin: 0 0 var(--xnk-space-6);
      color: var(--dash-muted);
    }
    .main,
    .aside {
      min-width: 0;
    }
    @media (max-width: 1100px) {
      .dash {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Tổng quan')]" />

    <div class="dash">
      <div class="main">
        <h1 class="greeting">{{ i18n.t('Xin chào') }}{{ greetingName() }}</h1>
        <p class="sub">{{ i18n.t('Số liệu dưới đây theo quyền và phạm vi làm việc của bạn.') }}</p>

        <xnk-role-dashboard />

        <xnk-approval-inbox />
      </div>

      <aside class="aside">
        <xnk-dashboard-aside />
      </aside>
    </div>
  `,
})
export class OverviewPageComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly store = inject(AccessContextStore);
  readonly greetingName = computed(() => {
    const name = this.store.user()?.fullName;
    return name ? `, ${name}` : '';
  });
}
