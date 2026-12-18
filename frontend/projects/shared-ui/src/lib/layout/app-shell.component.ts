import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { AccessContextStore } from '../access/access-context.store';
import { AuthService } from '../auth/auth.service';
import { XnkHelpGuideComponent } from '../help/help-guide.component';
import { XnkIconComponent } from './xnk-icon.component';

export interface NavItem {
  label: string;
  route: string;
  /** Mục chỉ hiện khi người dùng có đủ mọi permission này. Bỏ trống thì luôn hiện. */
  permissions?: readonly string[];
  /** Nhóm: các mục cùng nhóm nằm dưới một tiêu đề, theo thứ tự xuất hiện đầu tiên. */
  group?: string;
  /** Tên icon của xnk-icon. Mặc định 'doc'. */
  icon?: string;
  /** Số đếm hiển thị bên phải (ví dụ số chứng từ chờ duyệt). */
  count?: number;
  /** Nhãn nhỏ màu đỏ bên phải, ví dụ 'MỚI'. */
  badge?: string;
}

export interface ShellBranch {
  code: string;
  label: string;
}

export type UiLocale = 'vi' | 'en';

interface NavGroup {
  title: string;
  items: NavItem[];
}

/**
 * Khung ứng dụng: thanh bên sáng (điều hướng theo nhóm, chi nhánh, chân trang), vùng nội dung xám.
 * - [xnkSidebarTools]: vùng chèn công cụ ở đầu thanh bên, cạnh tên ứng dụng (ví dụ chuông thông báo).
 * Mục đang mở được tô nền xám nhạt và đánh dấu aria-current="page".
 * Dưới 900px, thanh bên thành thanh trên cùng với mục điều hướng cuộn ngang.
 * Chuyển ngôn ngữ phát sự kiện localeChange; ứng dụng tự chuyển sang bản dịch tương ứng.
 */
@Component({
  selector: 'xnk-app-shell',
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet, NzDrawerModule, NzSelectModule, XnkHelpGuideComponent, XnkIconComponent],
  template: `
    <div class="xnk-shell">
      <aside class="xnk-shell__rail">
        <div class="xnk-shell__top">
          <span class="xnk-shell__mark" aria-hidden="true">X</span>
          <span class="xnk-shell__name">{{ title() }}</span>
          <div class="xnk-shell__tools">
            <button type="button" class="xnk-shell__icon-btn" aria-label="Tìm kiếm" title="Tìm kiếm">
              <xnk-icon name="search" />
            </button>
            <ng-content select="[xnkSidebarTools]" />
          </div>
        </div>

        <nav class="xnk-shell__nav" aria-label="Điều hướng chính">
          @for (group of groups(); track group.title) {
            <div class="xnk-shell__group">
              @if (group.title) {
                <div class="xnk-shell__group-title">{{ group.title }}</div>
              }
              @for (item of group.items; track item.route) {
                <a
                  class="xnk-shell__link"
                  [routerLink]="item.route"
                  routerLinkActive="is-current"
                  #rla="routerLinkActive"
                  [attr.aria-current]="rla.isActive ? 'page' : null"
                >
                  <xnk-icon class="xnk-shell__link-icon" [name]="item.icon ?? 'doc'" />
                  <span class="xnk-shell__label">{{ item.label }}</span>
                  @if (item.badge) {
                    <span class="xnk-shell__badge">{{ item.badge }}</span>
                  }
                  @if (item.count !== undefined) {
                    <span class="xnk-shell__count">{{ item.count }}</span>
                  }
                </a>
              }
            </div>
          }
        </nav>

        @if (branches().length) {
          <section class="xnk-shell__branches" aria-label="Chi nhánh">
            <div class="xnk-shell__group-title">Chi nhánh</div>
            <ul>
              @for (branch of branches(); track branch.code) {
                <li class="xnk-shell__branch">
                  <span class="xnk-shell__code">{{ branch.code }}</span>
                  <span class="xnk-shell__branch-label">{{ branch.label }}</span>
                </li>
              }
            </ul>
          </section>
        }

        <div class="xnk-shell__foot">
          @if (signedIn()) {
            <div class="xnk-shell__account">
              <span class="xnk-shell__avatar" aria-hidden="true">{{ initials() }}</span>
              <span class="xnk-shell__who">
                <span class="xnk-shell__who-name">{{ fullName() || 'Tài khoản' }}</span>
                @if (roleLabel()) {
                  <span class="xnk-shell__who-role">{{ roleLabel() }}</span>
                }
              </span>
              <button type="button" class="xnk-shell__icon-btn" aria-label="Đăng xuất" title="Đăng xuất" (click)="logout()">
                <xnk-icon name="logout" />
              </button>
            </div>
          }
          <div class="xnk-shell__foot-icons">
            <button type="button" class="xnk-shell__icon-btn" aria-label="Trợ giúp" title="Hướng dẫn sử dụng" (click)="helpOpen.set(true)">
              <xnk-icon name="help" />
            </button>
          </div>
          <nz-select
            class="xnk-shell__locale"
            [ngModel]="locale()"
            (ngModelChange)="localeChange.emit($event)"
            [nzOptions]="localeOptions"
            aria-label="Ngôn ngữ"
          />
        </div>
      </aside>

      <main class="xnk-shell__content">
        <router-outlet />
      </main>
    </div>

    <nz-drawer
      [nzVisible]="helpOpen()"
      nzPlacement="right"
      [nzWidth]="'min(1560px, 97vw)'"
      nzTitle="Hướng dẫn sử dụng hệ thống"
      (nzOnClose)="helpOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <xnk-help-guide [audience]="store.isPartner() ? 'partner' : 'internal'" />
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
    }

    .xnk-shell {
      display: grid;
      grid-template-columns: 240px minmax(0, 1fr);
      min-height: 100vh;
    }

    /* Thanh bên sáng, cố định khi cuộn */
    .xnk-shell__rail {
      position: sticky;
      top: 0;
      align-self: start;
      height: 100vh;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      background: var(--xnk-paper);
      border-right: 1px solid var(--xnk-rule);
      padding: 16px 12px;
      box-sizing: border-box;
    }

    .xnk-shell__top {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 4px 16px;
      min-width: 0;
    }

    .xnk-shell__mark {
      display: grid;
      place-items: center;
      flex: none;
      width: 28px;
      height: 28px;
      border-radius: 6px;
      background: var(--xnk-ink);
      color: #ffffff;
      font-size: 14px;
      font-weight: 700;
    }

    .xnk-shell__name {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--xnk-text-md);
      font-weight: 600;
      color: var(--xnk-text);
    }

    .xnk-shell__tools {
      display: flex;
      align-items: center;
      gap: 2px;
      flex: none;
    }

    .xnk-shell__icon-btn {
      display: inline-grid;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--xnk-text-muted);
      cursor: pointer;
      transition: background-color 150ms ease, color 150ms ease;

      &:hover {
        background: var(--xnk-hover);
        color: var(--xnk-text);
      }
    }

    .xnk-shell__group {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin-bottom: 12px;
    }

    .xnk-shell__group-title {
      padding: 8px 10px 4px;
      font-size: var(--xnk-text-xs);
      font-weight: 500;
      letter-spacing: 0.02em;
      color: var(--xnk-text-muted);
    }

    .xnk-shell__link {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 7px 10px;
      border-radius: 6px;
      color: var(--xnk-text);
      text-decoration: none;
      font-size: var(--xnk-text-base);
      line-height: 1.4;
      transition: background-color 150ms ease;

      &:hover {
        background: var(--xnk-hover);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: -2px;
      }

      &.is-current {
        background: var(--xnk-selected);
        color: var(--xnk-text);
        font-weight: 600;
      }
    }

    .xnk-shell__link-icon {
      color: var(--xnk-text-muted);
    }

    .xnk-shell__link.is-current .xnk-shell__link-icon {
      color: var(--xnk-text);
    }

    .xnk-shell__label {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xnk-shell__count {
      flex: none;
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
      font-variant-numeric: tabular-nums;
    }

    .xnk-shell__badge {
      flex: none;
      padding: 0 6px;
      border-radius: 4px;
      background: var(--xnk-badge);
      color: #ffffff;
      font-size: 11px;
      font-weight: 600;
      line-height: 18px;
      letter-spacing: 0.02em;
    }

    .xnk-shell__branches {
      margin-top: 4px;
      padding-top: 12px;
      border-top: 1px solid var(--xnk-rule);

      ul {
        display: flex;
        flex-direction: column;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
      }
    }

    .xnk-shell__branch {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 10px;
      font-size: var(--xnk-text-base);
      color: var(--xnk-text);
    }

    .xnk-shell__code {
      flex: none;
      min-width: 36px;
      padding: 1px 6px;
      border-radius: 4px;
      background: var(--xnk-hover);
      color: var(--xnk-text);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: var(--xnk-text-xs);
      font-weight: 600;
      text-align: center;
    }

    .xnk-shell__branch-label {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xnk-shell__foot {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: auto;
      padding-top: 16px;
      border-top: 1px solid var(--xnk-rule);
    }

    .xnk-shell__account {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 4px 10px;
    }
    .xnk-shell__avatar {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--xnk-accent, #0f5c57);
      color: #fff;
      font-size: 13px;
      font-weight: 600;
    }
    .xnk-shell__who {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
    }
    .xnk-shell__who-name {
      font-size: 13px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .xnk-shell__who-role {
      font-size: 12px;
      color: var(--xnk-text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .xnk-shell__foot-icons {
      display: flex;
      gap: 2px;
    }

    .xnk-shell__locale {
      width: 100%;
    }

    .xnk-shell__content {
      min-width: 0;
      padding: 24px;
      background: var(--xnk-mist);
    }

    /* Dưới 900px: thanh bên thành thanh trên cùng, mục điều hướng cuộn ngang */
    @media (max-width: 900px) {
      .xnk-shell {
        grid-template-columns: minmax(0, 1fr);
      }

      .xnk-shell__rail {
        position: static;
        height: auto;
        overflow: visible;
        flex-direction: row;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 12px;
        padding: 10px 12px;
        border-right: 0;
        border-bottom: 1px solid var(--xnk-rule);
      }

      .xnk-shell__top {
        padding: 0;
        flex: none;
      }

      .xnk-shell__nav {
        order: 3;
        flex: 1 1 100%;
        min-width: 0;
        overflow-x: auto;
      }

      .xnk-shell__nav {
        display: flex;
        flex-direction: row;
        gap: 4px;
      }

      .xnk-shell__group {
        display: contents;
      }

      .xnk-shell__group-title,
      .xnk-shell__branches {
        display: none;
      }

      .xnk-shell__link {
        flex: none;
        white-space: nowrap;
      }

      .xnk-shell__foot {
        flex: 0 0 auto;
        flex-direction: row;
        align-items: center;
        margin-top: 0;
        padding-top: 0;
        border-top: 0;
        margin-left: auto;
      }

      .xnk-shell__locale {
        width: 128px;
      }

      .xnk-shell__content {
        padding: 16px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .xnk-shell__link,
      .xnk-shell__icon-btn {
        transition: none;
      }
    }
  `,
})
export class AppShellComponent {
  protected readonly store = inject(AccessContextStore);
  protected readonly helpOpen = signal(false);
  private readonly auth = inject(AuthService);

  protected readonly signedIn = computed(() => this.store.user() !== null);
  protected readonly fullName = computed(() => this.store.user()?.fullName?.trim() ?? '');
  protected readonly initials = computed(() => {
    const name = this.fullName();
    const parts = name.split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return '?';
    }
    return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  });
  protected readonly roleLabel = computed(() => this.store.user()?.roles?.[0] ?? '');

  protected logout(): void {
    void this.auth.logout();
  }

  readonly title = input('XNK');
  readonly navItems = input<readonly NavItem[]>([]);
  readonly branches = input<readonly ShellBranch[]>([]);
  readonly locale = input<UiLocale>('vi');
  readonly localeChange = output<UiLocale>();

  readonly localeOptions = [
    { label: 'Tiếng Việt', value: 'vi' },
    { label: 'English', value: 'en' },
  ];

  readonly visibleItems = computed(() =>
    this.navItems().filter((item) => !item.permissions || this.store.hasAllPermissions(item.permissions)),
  );

  /** Gom mục theo nhóm, giữ thứ tự nhóm xuất hiện đầu tiên. Mục không có nhóm có tiêu đề rỗng. */
  readonly groups = computed<NavGroup[]>(() => {
    const byGroup = new Map<string, NavItem[]>();
    for (const item of this.visibleItems()) {
      const key = item.group ?? '';
      const list = byGroup.get(key);
      if (list) {
        list.push(item);
      } else {
        byGroup.set(key, [item]);
      }
    }
    return [...byGroup].map(([title, items]) => ({ title, items }));
  });
}
