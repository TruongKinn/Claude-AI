import { Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { AccessContextStore } from '../access/access-context.store';

export interface NavItem {
  label: string;
  route: string;
  /** Mục chỉ hiện khi người dùng có đủ mọi permission này. Bỏ trống thì luôn hiện. */
  permissions?: readonly string[];
}

export type UiLocale = 'vi' | 'en';

/**
 * Khung ứng dụng: thanh điều hướng lọc theo quyền, chuyển ngôn ngữ, và các vùng chèn nội dung.
 * - [xnkHeaderStart]: nơi đặt xnk-branch-switcher.
 * - [xnkNotifications]: nơi đặt chuông thông báo (chưa có ở bước này).
 * Mục đang mở được đánh dấu bằng một vạch vàng phao đèn bên trái, và chữ đậm hơn.
 * Chuyển ngôn ngữ phát sự kiện localeChange; ứng dụng tự chuyển sang bản dịch tương ứng.
 */
@Component({
  selector: 'xnk-app-shell',
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet, NzSelectModule],
  template: `
    <div class="xnk-shell">
      <aside class="xnk-shell__rail">
        <div class="xnk-shell__brand">{{ title() }}</div>
        <nav class="xnk-shell__nav" aria-label="Điều hướng chính">
          @for (item of visibleItems(); track item.route) {
            <a
              class="xnk-shell__link"
              [routerLink]="item.route"
              routerLinkActive="is-current"
              #rla="routerLinkActive"
              [attr.aria-current]="rla.isActive ? 'page' : null"
              >{{ item.label }}</a
            >
          }
        </nav>
      </aside>

      <div class="xnk-shell__main">
        <header class="xnk-shell__header">
          <ng-content select="[xnkHeaderStart]" />
          <span class="xnk-shell__spacer"></span>
          <ng-content select="[xnkNotifications]" />
          <nz-select
            class="xnk-shell__locale"
            [ngModel]="locale()"
            (ngModelChange)="localeChange.emit($event)"
            [nzOptions]="localeOptions"
            aria-label="Ngôn ngữ"
          />
        </header>
        <main class="xnk-shell__content">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
    }

    .xnk-shell {
      display: grid;
      grid-template-columns: 232px minmax(0, 1fr);
      min-height: 100vh;
    }

    .xnk-shell__rail {
      background: var(--xnk-ink);
      color: #e7eeec;
      display: flex;
      flex-direction: column;
      padding: 20px 0;
    }

    .xnk-shell__brand {
      padding: 0 20px 20px;
      font-size: var(--xnk-text-lg);
      font-weight: 600;
      letter-spacing: 0;
      color: #ffffff;
    }

    .xnk-shell__nav {
      display: flex;
      flex-direction: column;
    }

    .xnk-shell__link {
      position: relative;
      display: block;
      padding: 10px 20px 10px 22px;
      color: #c4d1ce;
      text-decoration: none;
      font-size: var(--xnk-text-base);
      transition: color 150ms ease;

      &:hover {
        color: #ffffff;
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-buoy);
        outline-offset: -2px;
      }

      &.is-current {
        color: #ffffff;
        font-weight: 600;

        &::before {
          content: '';
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          width: 3px;
          background: var(--xnk-buoy);
        }
      }
    }

    .xnk-shell__main {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .xnk-shell__header {
      display: flex;
      align-items: center;
      gap: var(--xnk-space-3);
      height: 56px;
      padding: 0 var(--xnk-space-6);
      background: var(--xnk-paper);
      border-bottom: 1px solid var(--xnk-rule);
    }

    .xnk-shell__spacer {
      flex: 1;
    }

    .xnk-shell__locale {
      width: 128px;
    }

    .xnk-shell__content {
      flex: 1;
      padding: var(--xnk-space-6);
    }

    @media (max-width: 900px) {
      .xnk-shell {
        grid-template-columns: minmax(0, 1fr);
      }

      .xnk-shell__rail {
        flex-direction: row;
        align-items: center;
        overflow-x: auto;
        padding: 0 var(--xnk-space-2);
      }

      .xnk-shell__brand {
        padding: 0 var(--xnk-space-3);
        white-space: nowrap;
      }

      .xnk-shell__link {
        padding: 16px var(--xnk-space-3);
        white-space: nowrap;

        &.is-current::before {
          top: auto;
          left: 0;
          right: 0;
          bottom: 0;
          width: auto;
          height: 3px;
        }
      }

      .xnk-shell__content {
        padding: var(--xnk-space-4);
      }
    }
  `,
})
export class AppShellComponent {
  private readonly store = inject(AccessContextStore);

  readonly title = input('XNK');
  readonly navItems = input<readonly NavItem[]>([]);
  readonly locale = input<UiLocale>('vi');
  readonly localeChange = output<UiLocale>();

  readonly localeOptions = [
    { label: 'Tiếng Việt', value: 'vi' },
    { label: 'English', value: 'en' },
  ];

  readonly visibleItems = computed(() =>
    this.navItems().filter((item) => !item.permissions || this.store.hasAllPermissions(item.permissions)),
  );
}
