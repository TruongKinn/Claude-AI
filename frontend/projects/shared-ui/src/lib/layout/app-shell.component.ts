import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { filter, map } from 'rxjs';
import { AccessContextStore } from '../access/access-context.store';
import { IconComponent, XnkIconName } from '../icon/icon.component';

export interface NavItem {
  label: string;
  route: string;
  /** Mục chỉ hiện khi người dùng có đủ mọi permission này. Bỏ trống thì luôn hiện. */
  permissions?: readonly string[];
  /** Biểu tượng bên trái nhãn. */
  icon?: XnkIconName;
  /** Ký hiệu ngắn trong ô vuông thay cho biểu tượng, ví dụ HP cho chi nhánh Hải Phòng. */
  mark?: string;
  /** Số đếm nhỏ bên phải, ví dụ số chứng từ chờ duyệt. */
  count?: number | string;
  /** Nhãn chữ hoa nhỏ bên cạnh, ví dụ MỚI. */
  badge?: string;
  /** Mục con, chỉ hiện khi đang ở trong route của mục cha. */
  children?: readonly NavItem[];
}

/** Nhóm điều hướng có tiêu đề, gập mở được (ví dụ Chi nhánh, Danh mục). */
export interface NavSection {
  label: string;
  items: readonly NavItem[];
}

export type UiLocale = 'vi' | 'en';

export interface AppShellTexts {
  mainNav: string;
  openMenu: string;
  closeMenu: string;
  language: string;
}

const DEFAULT_TEXTS: AppShellTexts = {
  mainNav: 'Điều hướng chính',
  openMenu: 'Mở menu',
  closeMenu: 'Đóng menu',
  language: 'Ngôn ngữ',
};

/** Lọc theo quyền, giữ lại mục con được phép. Mục không đủ quyền thì bỏ cả nhánh. */
export function filterNavItems(
  items: readonly NavItem[],
  allowed: (permissions: readonly string[]) => boolean,
): NavItem[] {
  return items
    .filter((item) => !item.permissions || allowed(item.permissions))
    .map((item) =>
      item.children ? { ...item, children: filterNavItems(item.children, allowed) } : item,
    );
}

/** Route hiện tại có nằm trong route của mục không (so theo đoạn đường dẫn, bỏ query và fragment). */
export function isWithinRoute(url: string, route: string): boolean {
  const path = url.split(/[?#]/)[0];
  const base = route.endsWith('/') && route !== '/' ? route.slice(0, -1) : route;
  if (base === '/' || base === '') return path === '/' || path === '';
  return path === base || path.startsWith(base + '/');
}

/**
 * Khung ứng dụng XNK: thanh bên nền xám nhạt và vùng nội dung là một mặt trắng bo góc.
 * - [xnkWorkspace]: đầu thanh bên, nơi đặt xnk-branch-switcher hoặc tên đơn vị. Bỏ trống thì hiện title.
 * - [xnkSidebarTools] (hoặc [xnkNotifications]): nút tìm kiếm, chuông thông báo cạnh tên đơn vị.
 * - [xnkSidebarFooter]: nút trợ giúp, tài khoản ở chân thanh bên, cạnh ô chọn ngôn ngữ.
 * Thanh trên của từng trang (đường dẫn, tab, nút hành động) do xnk-page-header vẽ.
 * Màn hình hẹp hơn 900px: thanh bên ẩn, mở bằng nút menu.
 */
@Component({
  selector: 'xnk-app-shell',
  imports: [
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    NzSelectModule,
    IconComponent,
  ],
  template: `
    <div class="xnk-shell" [class.is-nav-open]="navOpen()">
      <div class="xnk-shell__mobilebar">
        <button
          type="button"
          class="xnk-shell__iconbtn"
          [attr.aria-label]="t().openMenu"
          (click)="navOpen.set(true)"
        >
          <xnk-icon name="menu" [size]="18" />
        </button>
        <span class="xnk-shell__mobiletitle">{{ title() }}</span>
      </div>

      <div class="xnk-shell__scrim" (click)="navOpen.set(false)" aria-hidden="true"></div>

      <aside class="xnk-shell__rail">
        <div class="xnk-shell__top">
          <div class="xnk-shell__workspace">
            <ng-content select="[xnkWorkspace]">
              <span class="xnk-shell__brand">
                <span class="xnk-shell__logo" aria-hidden="true">{{ title().charAt(0) }}</span>
                {{ title() }}
              </span>
            </ng-content>
          </div>
          <ng-content select="[xnkSidebarTools],[xnkNotifications]" />
          <button
            type="button"
            class="xnk-shell__iconbtn xnk-shell__close"
            [attr.aria-label]="t().closeMenu"
            (click)="navOpen.set(false)"
          >
            <xnk-icon name="close" [size]="18" />
          </button>
        </div>

        <nav class="xnk-shell__nav" [attr.aria-label]="t().mainNav">
          <div class="xnk-shell__group">
            @for (item of visibleItems(); track item.route) {
              <ng-container *ngTemplateOutlet="link; context: { $implicit: item, depth: 0 }" />
            }
          </div>

          @for (section of visibleSections(); track section.label) {
            <div class="xnk-shell__group">
              <button
                type="button"
                class="xnk-shell__sectionhead"
                [attr.aria-expanded]="!isCollapsed(section.label)"
                (click)="toggleSection(section.label)"
              >
                {{ section.label }}
                <xnk-icon
                  [name]="isCollapsed(section.label) ? 'chevronRight' : 'chevronDown'"
                  [size]="12"
                  [stroke]="2"
                />
              </button>
              @if (!isCollapsed(section.label)) {
                @for (item of section.items; track item.route) {
                  <ng-container *ngTemplateOutlet="link; context: { $implicit: item, depth: 0 }" />
                }
              }
            </div>
          }
        </nav>

        <div class="xnk-shell__footer">
          <ng-content select="[xnkSidebarFooter]" />
          <span class="xnk-shell__spacer"></span>
          <nz-select
            class="xnk-shell__locale"
            nzBorderless
            nzSize="small"
            [ngModel]="locale()"
            (ngModelChange)="localeChange.emit($event)"
            [nzOptions]="localeOptions"
            [attr.aria-label]="t().language"
          />
        </div>
      </aside>

      <main class="xnk-shell__main">
        <router-outlet />
      </main>
    </div>

    <ng-template #link let-item let-depth="depth">
      <a
        class="xnk-shell__link"
        [class.is-child]="depth > 0"
        [class.is-within]="!!item.children?.length && isOpen(item)"
        [routerLink]="item.route"
        routerLinkActive="is-current"
        [routerLinkActiveOptions]="{ exact: matchExactly(item) }"
        #rla="routerLinkActive"
        [attr.aria-current]="rla.isActive ? 'page' : null"
        (click)="navOpen.set(false)"
      >
        @if (item.mark) {
          <span class="xnk-shell__mark" aria-hidden="true">{{ item.mark }}</span>
        } @else if (item.icon) {
          <xnk-icon [name]="item.icon" />
        }
        <span class="xnk-shell__label">{{ item.label }}</span>
        @if (item.badge) {
          <span class="xnk-shell__badge">{{ item.badge }}</span>
        }
        @if (item.count !== undefined) {
          <span class="xnk-shell__count">{{ item.count }}</span>
        }
      </a>
      @if (item.children?.length && isOpen(item)) {
        @for (child of item.children; track child.route) {
          <ng-container *ngTemplateOutlet="link; context: { $implicit: child, depth: depth + 1 }" />
        }
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--xnk-mist);
    }

    .xnk-shell {
      display: grid;
      grid-template-columns: 248px minmax(0, 1fr);
      min-height: 100vh;
      padding: 10px 10px 10px 0;
      box-sizing: border-box;
    }

    .xnk-shell__rail {
      display: flex;
      flex-direction: column;
      gap: 18px;
      padding: 8px 10px 8px 10px;
      position: sticky;
      top: 10px;
      height: calc(100vh - 20px);
      overflow-y: auto;
      box-sizing: border-box;
    }

    .xnk-shell__top {
      display: flex;
      align-items: center;
      gap: 2px;
    }

    .xnk-shell__workspace {
      flex: 1;
      min-width: 0;
    }

    .xnk-shell__brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 0 8px;
      font-size: var(--xnk-text-base);
      font-weight: 600;
      white-space: nowrap;
    }

    .xnk-shell__logo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 5px;
      background: var(--xnk-ink);
      color: #ffffff;
      font-size: 11px;
    }

    .xnk-shell__nav {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .xnk-shell__group {
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    .xnk-shell__sectionhead {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      align-self: flex-start;
      padding: 2px 10px 6px;
      border: 0;
      background: transparent;
      font: inherit;
      font-size: 12.5px;
      color: var(--xnk-text-subtle);
      cursor: pointer;

      &:hover {
        color: var(--xnk-text);
      }
    }

    .xnk-shell__link {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 34px;
      padding: 0 10px;
      border-radius: var(--xnk-radius-sm);
      color: #3a3a37;
      font-size: 13.5px;
      text-decoration: none;
      transition: background-color 120ms ease;

      &:hover {
        background: var(--xnk-hover);
        color: var(--xnk-text);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-ink);
        outline-offset: -2px;
      }

      &.is-child {
        padding-left: 38px;
      }

      &.is-within {
        color: var(--xnk-text);
        font-weight: 600;
      }

      &.is-current {
        background: var(--xnk-selected);
        color: var(--xnk-text);
        font-weight: 600;
      }
    }

    .xnk-shell__label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xnk-shell__mark {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
      min-width: 26px;
      height: 18px;
      padding: 0 2px;
      box-sizing: border-box;
      border-radius: 4px;
      background: var(--xnk-paper);
      border: 1px solid #d8d8d3;
      font-size: 9.5px;
      font-weight: 600;
      color: var(--xnk-text);
    }

    .xnk-shell__badge {
      text-transform: uppercase;
      font-family: var(--xnk-font-mono);
      font-size: 10px;
      font-weight: 500;
      letter-spacing: 0.04em;
      color: var(--xnk-new);
    }

    .xnk-shell__count {
      font-size: var(--xnk-text-xs);
      color: var(--xnk-text-subtle);
      font-variant-numeric: tabular-nums;
    }

    .xnk-shell__footer {
      margin-top: auto;
      display: flex;
      align-items: center;
      gap: 2px;
    }

    .xnk-shell__spacer {
      flex: 1;
    }

    .xnk-shell__locale {
      width: 118px;
    }

    .xnk-shell__iconbtn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      border: 0;
      border-radius: var(--xnk-radius-sm);
      background: transparent;
      color: var(--xnk-text-muted);
      cursor: pointer;

      &:hover {
        background: var(--xnk-hover);
        color: var(--xnk-text);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-ink);
        outline-offset: -2px;
      }
    }

    .xnk-shell__main {
      min-width: 0;
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius-lg);
      display: flex;
      flex-direction: column;
    }

    .xnk-shell__mobilebar,
    .xnk-shell__scrim,
    .xnk-shell__close {
      display: none;
    }

    @media (max-width: 900px) {
      .xnk-shell {
        grid-template-columns: minmax(0, 1fr);
        padding: 0 8px 8px;
      }

      .xnk-shell__mobilebar {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 52px;
      }

      .xnk-shell__mobiletitle {
        font-weight: 600;
      }

      .xnk-shell__rail {
        position: fixed;
        z-index: 1001;
        top: 0;
        left: 0;
        bottom: 0;
        width: min(300px, 86vw);
        height: auto;
        background: var(--xnk-mist);
        transform: translateX(-100%);
        transition: transform 180ms ease;
        visibility: hidden;
      }

      .xnk-shell__close {
        display: inline-flex;
      }

      .is-nav-open .xnk-shell__rail {
        transform: none;
        visibility: visible;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.16);
      }

      .is-nav-open .xnk-shell__scrim {
        display: block;
        position: fixed;
        inset: 0;
        z-index: 1000;
        background: rgba(28, 28, 26, 0.32);
      }
    }
  `,
})
export class AppShellComponent {
  private readonly store = inject(AccessContextStore);
  private readonly router = inject(Router);

  readonly title = input('XNK');
  readonly navItems = input<readonly NavItem[]>([]);
  readonly navSections = input<readonly NavSection[]>([]);
  readonly locale = input<UiLocale>('vi');
  readonly texts = input<Partial<AppShellTexts>>({});
  readonly localeChange = output<UiLocale>();

  readonly navOpen = signal(false);
  private readonly collapsed = signal<ReadonlySet<string>>(new Set());

  readonly localeOptions = [
    { label: 'Tiếng Việt', value: 'vi' },
    { label: 'English', value: 'en' },
  ];

  readonly t = computed<AppShellTexts>(() => ({ ...DEFAULT_TEXTS, ...this.texts() }));

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  private readonly allowed = (permissions: readonly string[]) =>
    this.store.hasAllPermissions(permissions);

  readonly visibleItems = computed(() => filterNavItems(this.navItems(), this.allowed));

  readonly visibleSections = computed(() =>
    this.navSections()
      .map((s) => ({ ...s, items: filterNavItems(s.items, this.allowed) }))
      .filter((s) => s.items.length > 0),
  );

  /**
   * Mục thường sáng khi đang ở route con (Lô hàng sáng ở /lo-hang/LH-1).
   * Trang gốc và mục có mục con chỉ sáng khi khớp chính xác, để mục con được đánh dấu thay.
   */
  matchExactly(item: NavItem): boolean {
    return item.route === '/' || !!item.children?.length;
  }

  isOpen(item: NavItem): boolean {
    return isWithinRoute(this.url(), item.route);
  }

  isCollapsed(label: string): boolean {
    return this.collapsed().has(label);
  }

  toggleSection(label: string): void {
    const next = new Set(this.collapsed());
    if (next.has(label)) next.delete(label);
    else next.add(label);
    this.collapsed.set(next);
  }
}
