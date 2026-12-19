import { Component, computed, inject } from '@angular/core';
import { AccessContextStore, TopbarComponent, XnkI18n } from 'shared-ui';
import { ApprovalInboxComponent } from '../dashboard/approval-inbox.component';
import { DashboardAsideComponent } from '../dashboard/dashboard-aside.component';
import { RoleDashboardComponent } from '../dashboard/role-dashboard.component';

/**
 * Tổng quan: số liệu thật theo vai trò (thẻ số và biểu đồ ở RoleDashboardComponent, tải lười), hàng chờ duyệt,
 * và cột phải (hồ sơ + thống kê đơn hàng). Mọi con số đến từ backend và đã thu hẹp theo phạm vi của người dùng.
 *
 * Bảng màu tối của vùng này nằm ở đây dưới dạng biến --dash-*; các thành phần con chỉ dùng biến, không tự đặt màu.
 * Chế độ sáng (prefers-color-scheme: light) dùng bảng sáng cùng biến.
 */
@Component({
  selector: 'xnk-overview-page',
  imports: [TopbarComponent, ApprovalInboxComponent, RoleDashboardComponent, DashboardAsideComponent],
  styles: `
    :host {
      display: block;
    }
    .dash {
      --dash-bg: #0d0d14;
      --dash-card: #15151f;
      --dash-card-hi: #1b1a2b;
      --dash-rule: #26263a;
      --dash-text: #f4f4f8;
      --dash-muted: #8b8ca3;
      --dash-accent: #8b5cf6;
      --dash-accent-glow: rgba(139, 92, 246, 0.45);
      --dash-green: #4ade80;
      --dash-amber: #f59e0b;
      --dash-red: #f87171;
      --dash-gray: #6b7280;
      --dash-track: #22223a;
      --dash-hover: #1f1e33;

      display: grid;
      grid-template-columns: minmax(0, 1fr) 320px;
      gap: var(--xnk-space-6);
      padding: var(--xnk-space-6);
      border-radius: 14px;
      background: var(--dash-bg);
      color: var(--dash-text);
    }
    @media (prefers-color-scheme: light) {
      .dash {
        --dash-bg: #f5f6f8;
        --dash-card: #ffffff;
        --dash-card-hi: #f3f0ff;
        --dash-rule: #e5e7eb;
        --dash-text: #1d2329;
        --dash-muted: #6b7280;
        --dash-accent: #6d4aff;
        --dash-accent-glow: rgba(109, 74, 255, 0.25);
        --dash-green: #15803d;
        --dash-amber: #b45309;
        --dash-red: #b42318;
        --dash-gray: #6b7280;
        --dash-track: #eceef1;
        --dash-hover: #f3f4f6;
      }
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
    <xnk-topbar [breadcrumb]="[i18n.t('Tổng quan')]" />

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
