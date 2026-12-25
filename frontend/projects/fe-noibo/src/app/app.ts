import { Component, computed, effect, inject } from '@angular/core';
import { NzI18nService, en_US, vi_VN } from 'ng-zorro-antd/i18n';
import { AccessContextStore, AppShellComponent, AuthService, BranchSwitcherComponent, XnkI18n } from 'shared-ui';
import { NAV_ITEMS } from './nav';
import { WorkingBranchStore } from './branch/working-branch.store';
import { NotificationBellComponent } from './notifications/notification-bell.component';
import { NotificationService } from './notifications/notification.service';
import { GlobalSearchComponent } from './search/global-search.component';
import { AssistantWidgetComponent } from './assistant/assistant-widget.component';

@Component({
  selector: 'app-root',
  imports: [AppShellComponent, BranchSwitcherComponent, NotificationBellComponent, GlobalSearchComponent, AssistantWidgetComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly access = inject(AccessContextStore);
  readonly working = inject(WorkingBranchStore);
  private readonly notifications = inject(NotificationService);

  private readonly nzI18n = inject(NzI18nService);
  readonly i18n = inject(XnkI18n);
  readonly navItems = NAV_ITEMS;
  readonly branches = computed(() => this.working.allowed().map((b) => ({ code: b.code, label: b.name })));
  /** Có từ hai chi nhánh thì thêm lựa chọn xem tất cả (id rỗng), đứng đầu và là mặc định. */
  readonly branchOptions = computed(() => {
    const own = this.working.allowed().flatMap((b) => (b.id ? [{ id: b.id, name: b.name, code: b.code }] : []));
    return own.length < 2 ? own : [{ id: '', name: this.i18n.t('Tất cả chi nhánh'), code: 'ALL' }, ...own];
  });

  constructor() {
    // Lịch, phân trang, nút xác nhận của ng-zorro đổi theo ngôn ngữ đã chọn trên thanh bên.
    effect(() => this.nzI18n.setLocale(this.i18n.locale() === 'en' ? en_US : vi_VN));

    // Sau đăng nhập: nạp quyền (/me) rồi chi nhánh trong phạm vi. Trang callback chưa có phiên nên không gọi.
    effect(() => {
      if (this.auth.isAuthenticated() && this.access.status() === 'idle') {
        void this.access.load().then(() => this.working.load());
      }
    });

    // Thông báo thời gian thực chỉ chạy khi đã đăng nhập; đăng xuất thì đóng kết nối và bỏ dữ liệu phiên cũ.
    effect(() => {
      if (this.auth.isAuthenticated()) this.notifications.start();
      else this.notifications.stop();
    });
  }
}
