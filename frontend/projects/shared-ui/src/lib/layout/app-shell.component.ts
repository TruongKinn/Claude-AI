import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { OverlayModule, type ConnectedPosition } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import { XnkMetisMenuDirective } from './metismenu.directive';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { filter, map } from 'rxjs';
import { AccessContextStore } from '../access/access-context.store';
import { AuthService } from '../auth/auth.service';
import { XnkHelpGuideComponent } from '../help/help-guide.component';
import { AccountAvatarService } from '../account/account-avatar.service';
import { AccountAvatarDialogComponent } from '../account/account-avatar-dialog.component';
import { XnkI18n, xnkT } from '../i18n/xnk-i18n';
import { SidebarStateService } from './sidebar-state.service';
import { ThemeService } from './theme.service';
import { LiquidGlassService } from '../liquid/liquid-glass.service';
import { XnkIconComponent } from './xnk-icon.component';

export interface NavItem {
  label: string;
  route: string;
  /** Mục chỉ hiện khi người dùng có đủ mọi permission này. Bỏ trống thì luôn hiện. */
  permissions?: readonly string[];
  /** Nhóm: các mục cùng nhóm nằm dưới một tiêu đề thu gọn được, theo thứ tự xuất hiện đầu tiên. */
  group?: string;
  /** Tên icon của xnk-icon. Mặc định 'doc'. */
  icon?: string;
  /** Icon của nhóm cha (đặt ở một mục bất kỳ trong nhóm). Mặc định lấy icon của mục đầu tiên. */
  groupIcon?: string;
  /** Số đếm hiển thị bên phải (ví dụ số chứng từ chờ duyệt). */
  count?: number;
  /** Nhãn nhỏ màu đỏ bên phải, ví dụ 'MỚI'. */
  badge?: string;
}

export interface ShellBranch {
  code: string;
  label: string;
}

interface NavGroup {
  title: string;
  icon: string;
  items: NavItem[];
}

const OPEN_GROUPS_STORAGE_KEY = 'xnk.shell.open-groups';
const BRANCHES_KEY = '__branches';
const SHORTCUT_HINT = 'Ctrl+\\';

function readOpenGroups(): Set<string> {
  try {
    const raw = globalThis.localStorage?.getItem(OPEN_GROUPS_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(
      Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [],
    );
  } catch {
    return new Set();
  }
}

function pathOf(url: string): string {
  return url.split(/[?#]/)[0] || '/';
}

/** Đường dẫn hiện tại thuộc mục này (kể cả trang chi tiết con). Trang gốc '/' chỉ khớp đúng '/'. */
function routeMatches(route: string, path: string): boolean {
  if (route === '/') {
    return path === '/';
  }
  return path === route || path.startsWith(route + '/');
}

/**
 * Khung ứng dụng: thanh bên sáng (chi nhánh, menu theo nhóm, tài khoản, trợ giúp, ngôn ngữ), vùng nội dung xám.
 * - Nút thu gọn cạnh tên ứng dụng (Ctrl+\ cũng bật/tắt). Thu gọn: thanh còn dải icon 64px, mỗi mục có tooltip theo tên;
 *   trạng thái được nhớ trong localStorage. Vùng nội dung tự giãn ra.
 * - Menu chia nhóm thu gọn được. Nhóm chứa trang đang xem tự mở; trạng thái mở/đóng được nhớ trong localStorage.
 * - [xnkSidebarTools]: công cụ cạnh tên ứng dụng (ví dụ chuông thông báo).
 * - [xnkSidebarBranch]: chọn chi nhánh làm việc, đặt ngay dưới tên ứng dụng.
 * - Chân thanh bên: tài khoản, nút trợ giúp và chọn ngôn ngữ VI | EN (nhớ lựa chọn qua XnkI18n).
 * - Dưới 900px: thanh bên thu thành một thanh trên cùng; menu, chi nhánh và tài khoản ẩn sau nút ☰.
 * Mục đang mở được tô nền xám nhạt và đánh dấu aria-current="page".
 */
@Component({
  selector: 'xnk-app-shell',
  imports: [
    NgbTooltip,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    NzDrawerModule,
    OverlayModule,
    NgTemplateOutlet,
    XnkMetisMenuDirective,
    XnkHelpGuideComponent,
    XnkIconComponent,
    AccountAvatarDialogComponent,
  ],
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    <div class="xnk-shell" [class.is-menu-open]="menuOpen()" [class.is-collapsed]="compact()">
      <aside class="xnk-shell__rail">
        <div class="xnk-shell__top">
          <span class="xnk-shell__mark" aria-hidden="true">X</span>
          <span class="xnk-shell__name" [ngbTooltip]="t(title())">{{ t(title()) }}</span>
          <div class="xnk-shell__tools">
            <button
              type="button"
              class="xnk-shell__icon-btn"
              data-xnk-action="search"
              [attr.aria-label]="i18n.t('Tìm kiếm')"
              [ngbTooltip]="i18n.t('Tìm kiếm')"
            >
              <xnk-icon name="search" />
            </button>
            <ng-content select="[xnkSidebarTools]" />
            <button
              type="button"
              class="xnk-shell__icon-btn xnk-shell__menu-btn"
              aria-controls="xnk-shell-menu"
              [attr.aria-expanded]="menuOpen()"
              [attr.aria-label]="menuOpen() ? i18n.t('Đóng menu') : i18n.t('Mở menu')"
              [ngbTooltip]="menuOpen() ? i18n.t('Đóng menu') : i18n.t('Mở menu')"
              (click)="toggleMenu()"
            >
              @if (menuOpen()) {
                <xnk-icon name="close" />
              } @else {
                <svg
                  class="xnk-shell__hamburger"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              }
            </button>
          </div>
        </div>

        <div class="xnk-shell__slot">
          <ng-content select="[xnkSidebarBranch]" />
        </div>

        <div id="xnk-shell-menu" class="xnk-shell__menu">
          <nav class="xnk-shell__nav" [attr.aria-label]="i18n.t('Điều hướng chính')">
            @if (compact()) {
              @for (group of groups(); track group.title) {
                @if (group.title) {
                  <button
                    type="button"
                    class="xnk-shell__link xnk-shell__flyout-btn"
                    [class.is-current]="activeGroup() === group.title"
                    [attr.aria-expanded]="flyoutGroup() === group.title"
                    aria-haspopup="menu"
                    [attr.aria-label]="t(group.title)"
                    [ngbTooltip]="t(group.title)"
                    (click)="openFlyout(group.title, $event)"
                    (mouseenter)="openFlyout(group.title, $event)"
                    (mouseleave)="scheduleFlyoutClose()"
                  >
                    <xnk-icon class="xnk-shell__link-icon" [name]="group.icon" />
                  </button>
                } @else {
                  @for (item of group.items; track item.route) {
                    <ng-container
                      *ngTemplateOutlet="linkTpl; context: { $implicit: item, group: group }"
                    />
                  }
                }
              }
            } @else {
              <ul class="xnk-shell__metis metismenu" xnkMetisMenu [xnkMetisMenuKey]="menuKey()">
                @for (group of groups(); track group.title) {
                  @if (group.title) {
                    <li [class.mm-active]="activeGroup() === group.title">
                      <a href="#" class="has-arrow xnk-shell__group-toggle">
                        <xnk-icon class="xnk-shell__link-icon" [name]="group.icon" />
                        <span class="xnk-shell__group-title">{{ t(group.title) }}</span>
                      </a>
                      <ul class="mm-collapse xnk-shell__items">
                        @for (item of group.items; track item.route) {
                          <li>
                            <ng-container
                              *ngTemplateOutlet="
                                linkTpl;
                                context: { $implicit: item, group: group }
                              "
                            />
                          </li>
                        }
                      </ul>
                    </li>
                  } @else {
                    @for (item of group.items; track item.route) {
                      <li>
                        <ng-container
                          *ngTemplateOutlet="linkTpl; context: { $implicit: item, group: group }"
                        />
                      </li>
                    }
                  }
                }
              </ul>
            }
          </nav>

          <ng-template #linkTpl let-item let-group="group">
            <a
              class="xnk-shell__link"
              [routerLink]="item.route"
              routerLinkActive="is-current"
              [routerLinkActiveOptions]="{ exact: item.route === '/' }"
              #rla="routerLinkActive"
              [attr.aria-current]="rla.isActive ? 'page' : null"
              [attr.aria-label]="compact() ? t(item.label) : null"
              [ngbTooltip]="
                compact() ? (group.title ? t(group.title) + ' · ' : '') + t(item.label) : null
              "
            >
              <xnk-icon class="xnk-shell__link-icon" [name]="item.icon ?? 'doc'" />
              <span class="xnk-shell__label">{{ t(item.label) }}</span>
              @if (item.badge) {
                <span class="xnk-shell__badge">{{ item.badge }}</span>
              }
              @if (item.count !== undefined) {
                <span class="xnk-shell__count">{{ item.count }}</span>
              }
            </a>
          </ng-template>

          <ng-template
            cdkConnectedOverlay
            [cdkConnectedOverlayOrigin]="flyoutAnchor()!"
            [cdkConnectedOverlayOpen]="
              compact() && flyoutGroup() !== null && flyoutAnchor() !== null
            "
            [cdkConnectedOverlayPositions]="flyoutPositions"
            (overlayOutsideClick)="closeFlyout()"
            (detach)="closeFlyout()"
          >
            <div
              class="xnk-shell__flyout"
              role="menu"
              [attr.aria-label]="flyoutGroup() ?? ''"
              (keydown.escape)="closeFlyout()"
              (mouseenter)="keepFlyout()"
              (mouseleave)="scheduleFlyoutClose()"
            >
              <div class="xnk-shell__flyout-title">{{ t(flyoutGroup() ?? '') }}</div>
              @for (item of flyoutItems(); track item.route) {
                <a
                  class="xnk-shell__flyout-link"
                  role="menuitem"
                  [routerLink]="item.route"
                  routerLinkActive="is-current"
                  [routerLinkActiveOptions]="{ exact: item.route === '/' }"
                  (click)="closeFlyout()"
                >
                  <xnk-icon class="xnk-shell__link-icon" [name]="item.icon ?? 'doc'" />
                  <span>{{ t(item.label) }}</span>
                </a>
              }
            </div>
          </ng-template>

          @if (branches().length && !compact()) {
            <section class="xnk-shell__branches">
              <button
                type="button"
                class="xnk-shell__group-toggle"
                [attr.aria-expanded]="isOpen(BRANCHES_KEY)"
                (click)="toggleGroup(BRANCHES_KEY)"
              >
                <span class="xnk-shell__group-title">{{ i18n.t('Chi nhánh') }}</span>
                <xnk-icon class="xnk-shell__chevron" name="chevron-down" />
              </button>
              @if (isOpen(BRANCHES_KEY)) {
                <ul class="xnk-shell__branch-list">
                  @for (branch of branches(); track branch.code) {
                    <li class="xnk-shell__branch">
                      <span class="xnk-shell__code">{{ branch.code }}</span>
                      <span class="xnk-shell__branch-label">{{ branch.label }}</span>
                    </li>
                  }
                </ul>
              }
            </section>
          }

          <div class="xnk-shell__foot">
            @if (signedIn()) {
              @if (compact()) {
                <button
                  type="button"
                  class="xnk-shell__avatar-btn"
                  [attr.aria-label]="
                    i18n.t('Mở rộng thanh bên') + ' · ' + (fullName() || i18n.t('Tài khoản'))
                  "
                  [ngbTooltip]="fullName() || i18n.t('Tài khoản')"
                  (click)="sidebar.set(false)"
                >
                  @if (avatar.url(); as src) {
                    <img class="xnk-shell__avatar xnk-shell__avatar--img" [src]="src" alt="" />
                  } @else {
                    <span class="xnk-shell__avatar" aria-hidden="true">{{ initials() }}</span>
                  }
                </button>
              } @else {
                <div class="xnk-shell__account">
                  <button
                    type="button"
                    class="xnk-shell__avatar-btn"
                    [attr.aria-label]="i18n.t('Ảnh đại diện')"
                    [ngbTooltip]="i18n.t('Ảnh đại diện')"
                    (click)="avatarOpen.set(true)"
                  >
                    @if (avatar.url(); as src) {
                      <img class="xnk-shell__avatar xnk-shell__avatar--img" [src]="src" alt="" />
                    } @else {
                      <span class="xnk-shell__avatar" aria-hidden="true">{{ initials() }}</span>
                    }
                  </button>
                  <span
                    class="xnk-shell__who"
                    [ngbTooltip]="fullName() + (roleLabel() ? ' · ' + roleLabel() : '')"
                  >
                    <span class="xnk-shell__who-name">{{ fullName() || i18n.t('Tài khoản') }}</span>
                    @if (roleLabel()) {
                      <span class="xnk-shell__who-role">{{ roleLabel() }}</span>
                    }
                  </span>
                  <button
                    type="button"
                    class="xnk-shell__icon-btn"
                    [attr.aria-label]="i18n.t('Đăng xuất')"
                    [ngbTooltip]="i18n.t('Đăng xuất')"
                    (click)="logout()"
                  >
                    <xnk-icon name="logout" />
                  </button>
                </div>
              }
            }

            @if (compact()) {
              <div class="xnk-shell__foot-row">
                <button
                  type="button"
                  class="xnk-shell__icon-btn"
                  [attr.aria-label]="i18n.t('Trợ giúp')"
                  [ngbTooltip]="i18n.t('Hướng dẫn sử dụng')"
                  (click)="helpOpen.set(true)"
                >
                  <xnk-icon name="help" />
                </button>
                <button
                  type="button"
                  class="xnk-shell__lang-btn"
                  [attr.aria-label]="i18n.t('Đổi ngôn ngữ')"
                  [ngbTooltip]="
                    i18n.t('Ngôn ngữ') + ': ' + (i18n.locale() === 'vi' ? 'Tiếng Việt' : 'English')
                  "
                  (click)="toggleLocale()"
                >
                  {{ i18n.locale() === 'vi' ? 'VI' : 'EN' }}
                </button>
                <button
                  type="button"
                  class="xnk-shell__lang-btn"
                  [attr.aria-label]="i18n.t('Đổi giao diện sáng/tối')"
                  [ngbTooltip]="i18n.t('Đổi giao diện sáng/tối')"
                  (click)="theme.toggle()"
                >
                  {{ theme.theme() === 'dark' ? '☀' : '☾' }}
                </button>
                <button
                  type="button"
                  class="xnk-shell__lang-btn"
                  [attr.aria-label]="i18n.t('Hiệu ứng kính lỏng')"
                  [attr.aria-pressed]="liquidGlass.enabled()"
                  [ngbTooltip]="i18n.t('Hiệu ứng kính lỏng')"
                  (click)="liquidGlass.toggle()"
                >
                  {{ liquidGlass.enabled() ? '◉' : '○' }}
                </button>
              </div>
            } @else {
              <div class="xnk-shell__foot-row">
                <div class="xnk-shell__seg" role="group" [attr.aria-label]="i18n.t('Ngôn ngữ')">
                  <button
                    type="button"
                    class="xnk-shell__seg-btn"
                    [class.is-active]="i18n.locale() === 'vi'"
                    [attr.aria-pressed]="i18n.locale() === 'vi'"
                    [attr.lang]="'vi'"
                    (click)="i18n.setLocale('vi')"
                  >
                    VI
                  </button>
                  <button
                    type="button"
                    class="xnk-shell__seg-btn"
                    [class.is-active]="i18n.locale() === 'en'"
                    [attr.aria-pressed]="i18n.locale() === 'en'"
                    [attr.lang]="'en'"
                    (click)="i18n.setLocale('en')"
                  >
                    EN
                  </button>
                </div>
                <button
                  type="button"
                  class="xnk-shell__icon-btn"
                  [attr.aria-label]="i18n.t('Trợ giúp')"
                  [ngbTooltip]="i18n.t('Hướng dẫn sử dụng')"
                  (click)="helpOpen.set(true)"
                >
                  <xnk-icon name="help" />
                </button>
                <button
                  type="button"
                  class="xnk-shell__icon-btn xnk-shell__theme-btn"
                  [attr.aria-label]="i18n.t('Đổi giao diện sáng/tối')"
                  [ngbTooltip]="i18n.t('Đổi giao diện sáng/tối')"
                  (click)="theme.toggle()"
                >
                  <span aria-hidden="true">{{ theme.theme() === 'dark' ? '☀' : '☾' }}</span>
                </button>
                <button
                  type="button"
                  class="xnk-shell__icon-btn"
                  [attr.aria-label]="i18n.t('Hiệu ứng kính lỏng')"
                  [attr.aria-pressed]="liquidGlass.enabled()"
                  [ngbTooltip]="i18n.t('Hiệu ứng kính lỏng')"
                  (click)="liquidGlass.toggle()"
                >
                  <span aria-hidden="true">{{ liquidGlass.enabled() ? '◉' : '○' }}</span>
                </button>
              </div>
            }
          </div>
        </div>
        <button
          type="button"
          class="xnk-shell__collapse"
          aria-controls="xnk-shell-menu"
          [attr.aria-expanded]="!compact()"
          [attr.aria-label]="compact() ? i18n.t('Mở rộng thanh bên') : i18n.t('Thu gọn thanh bên')"
          [ngbTooltip]="
            (compact() ? i18n.t('Mở rộng thanh bên') : i18n.t('Thu gọn thanh bên')) +
            ' (' +
            shortcutHint +
            ')'
          "
          (click)="sidebar.toggle()"
        >
          <svg
            class="xnk-shell__collapse-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M11 17l-5-5 5-5M18 17l-5-5 5-5" />
          </svg>
          @if (!compact()) {
            <span class="xnk-shell__collapse-label">{{ i18n.t('Thu gọn thanh bên') }}</span>
          }
        </button>
      </aside>

      <main class="xnk-shell__content">
        <router-outlet />
      </main>
    </div>

    <nz-drawer
      [nzVisible]="helpOpen()"
      nzPlacement="right"
      [nzWidth]="'min(1560px, 97vw)'"
      [nzTitle]="i18n.t('Hướng dẫn sử dụng hệ thống')"
      (nzOnClose)="helpOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <xnk-help-guide [audience]="store.isPartner() ? 'partner' : 'internal'" />
      </ng-container>
    </nz-drawer>

    <xnk-account-avatar-dialog [visible]="avatarOpen()" (closed)="avatarOpen.set(false)" />
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
    }

    .xnk-shell {
      display: grid;
      grid-template-columns: var(--xnk-shell-width, 240px) minmax(0, 1fr);
      min-height: 100vh;
      transition: grid-template-columns 200ms ease;
    }

    /* Dải icon khi thu gọn (chỉ đến khi màn hình đủ rộng; class này không được gắn dưới 900px) */
    .xnk-shell.is-collapsed {
      grid-template-columns: 64px minmax(0, 1fr);
    }

    /* Thanh bên sáng, cố định khi cuộn. Cột: tên, chi nhánh, menu (cuộn nếu thật sự thiếu chỗ). */
    .xnk-shell__rail {
      position: sticky;
      top: 0;
      align-self: start;
      height: 100vh;
      display: flex;
      flex-direction: column;
      background: var(--xnk-paper);
      border-right: 1px solid var(--xnk-rule);
      padding: 12px 10px;
      box-sizing: border-box;
      min-height: 0;
      min-width: 0;
    }

    .xnk-shell__top {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 2px 10px;
      min-width: 0;
    }

    .xnk-shell__mark {
      display: grid;
      place-items: center;
      flex: none;
      width: 26px;
      height: 26px;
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
      padding-left: 2px;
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
      flex: none;
      width: 30px;
      height: 30px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--xnk-text-muted);
      cursor: pointer;
      transition:
        background-color 150ms ease,
        color 150ms ease;

      &:hover {
        background: var(--xnk-hover);
        color: var(--xnk-text);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: 1px;
      }
    }

    /* Nút thu gọn: chỉ trên màn hình rộng (dưới 900px dùng nút ☰) */
    /* Thu gọn: một dòng ở đáy thanh bên, chỉ hiện trên màn hình rộng */
    .xnk-shell__collapse {
      display: none;
      align-items: center;
      gap: 8px;
      width: 100%;
      height: 32px;
      margin-top: 6px;
      padding: 0 10px;
      box-sizing: border-box;
      border: 0;
      border-top: 1px solid var(--xnk-rule);
      border-radius: 0;
      background: transparent;
      color: var(--xnk-text-muted);
      font: inherit;
      font-size: var(--xnk-text-sm);
      cursor: pointer;
      transition: color 150ms ease;

      &:hover {
        color: var(--xnk-text);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: -2px;
      }
    }

    .xnk-shell__collapse-icon {
      flex: none;
      width: 18px;
      height: 18px;
      transition: transform 200ms ease;
    }

    .xnk-shell.is-collapsed .xnk-shell__collapse {
      justify-content: center;
      padding: 0;
    }

    .xnk-shell.is-collapsed .xnk-shell__collapse-icon {
      transform: rotate(180deg);
    }

    /* Nút menu chỉ hiện dưới 900px (thanh bên thu gọn) */
    .xnk-shell__menu-btn {
      display: none;
    }

    .xnk-shell__hamburger {
      width: 18px;
      height: 18px;
    }

    /* Chi nhánh: cả hàng, không bị cắt chữ */
    .xnk-shell__slot {
      min-width: 0;

      > * {
        display: block;
        width: 100%;
        margin-bottom: 10px;
      }
    }

    .xnk-shell__menu {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      /* Giữ sẵn chỗ cho thanh cuộn: bật/tắt thanh cuộn khi thu gọn không làm menu nhảy */
      scrollbar-gutter: stable;
      scrollbar-width: thin;
      overscroll-behavior: contain;
      /* Chỗ cho bóng và viền khi rê/chọn mục, không bị cắt sát mép */
      padding: 0 2px;
      margin: 0 -2px;
    }

    .xnk-shell__nav {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .xnk-shell__group {
      display: flex;
      flex-direction: column;
    }

    .xnk-shell__group-toggle {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
      margin: 6px 0 0;
      padding: 6px 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--xnk-text-muted);
      font: inherit;
      font-size: var(--xnk-text-xs);
      font-weight: 600;
      letter-spacing: 0.02em;
      text-align: left;
      cursor: pointer;
      transition:
        background-color 150ms ease,
        color 150ms ease;

      &:hover {
        background: var(--xnk-hover);
        color: var(--xnk-text);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: -2px;
      }
    }

    .xnk-shell__group-title {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xnk-shell__group-dot {
      flex: none;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--xnk-ink);
    }

    .xnk-shell__chevron {
      flex: none;
      width: 14px;
      height: 14px;
      transition: transform 150ms ease;
    }

    .xnk-shell__group:not(.is-open) .xnk-shell__chevron {
      transform: rotate(-90deg);
    }

    .xnk-shell__items {
      display: flex;
      flex-direction: column;
      gap: 1px;
      padding: 2px 0 4px;
    }

    .xnk-shell__link {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 10px;
      border-radius: 8px;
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

    /* MetisMenu (accordion) ở chế độ mở rộng */
    .xnk-shell__metis {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .xnk-shell__metis li {
      list-style: none;
    }

    /* Animation của MetisMenu: mm-collapsing giữ chiều cao trong lúc trượt (350ms), không ẩn ngay */
    .xnk-shell__metis .mm-collapse {
      display: none;
    }

    .xnk-shell__metis .mm-collapse.mm-show {
      display: block;
    }

    /* Thụt cấp đặt trên class .xnk-shell__items (luôn có) thay vì .mm-collapse: MetisMenu gỡ
       mm-collapse trong lúc trượt nên padding đặt ở đó sẽ nhảy ngang làm giật. */
    .xnk-shell__metis .xnk-shell__items {
      margin: 2px 0 4px 17px;
      padding: 0 0 0 8px;
      border-left: 1px solid var(--xnk-rule);
      box-sizing: border-box;
    }

    .xnk-shell__metis .mm-collapsing {
      position: relative;
      height: 0;
      overflow: hidden;
      transition: height 280ms cubic-bezier(0.4, 0, 0.2, 1);
      will-change: height;
    }

    .xnk-shell__metis .mm-collapse > li + li {
      margin-top: 2px;
    }

    /* Mục con nhỏ và nhẹ hơn nhóm cha để thấy rõ cấp bậc */
    .xnk-shell__metis .xnk-shell__items .xnk-shell__link {
      padding: 5px 8px;
      font-size: var(--xnk-text-sm, 0.8125rem);
      color: var(--xnk-text-muted);
    }

    .xnk-shell__metis .xnk-shell__items .xnk-shell__link.is-current {
      color: var(--xnk-text);
    }

    @media (prefers-reduced-motion: reduce) {
      .xnk-shell__metis .mm-collapsing {
        transition: none;
      }
    }

    .xnk-shell__metis .xnk-shell__group-toggle {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 32px;
      padding: 0 10px;
      border-radius: 8px;
      color: var(--xnk-text);
      font-size: var(--xnk-text-base);
      font-weight: 700;
      text-decoration: none;
      margin-top: 6px;

      &:hover {
        background: var(--xnk-hover);
      }

      &:hover {
        color: var(--xnk-text);
      }
    }

    .xnk-shell__metis .has-arrow::after {
      content: '';
      margin-left: auto;
      width: 6px;
      height: 6px;
      border-right: 1.5px solid currentColor;
      border-bottom: 1.5px solid currentColor;
      transform: rotate(45deg);
      transition: transform 280ms cubic-bezier(0.4, 0, 0.2, 1);
    }

    .xnk-shell__metis li.mm-active > .has-arrow::after {
      transform: rotate(-135deg);
    }

    /* Thu gọn: icon nhóm mở bảng liệt kê mục con */
    .xnk-shell__flyout-btn {
      border: 0;
      background: transparent;
      font: inherit;
      cursor: pointer;
    }

    .xnk-shell__flyout {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 200px;
      padding: 8px;
      box-sizing: border-box;
      border: 1px solid var(--xnk-rule);
      border-radius: 12px;
      background: var(--xnk-paper);
      box-shadow: 0 12px 32px rgb(0 0 0 / 0.28);
    }

    .xnk-shell__flyout-title {
      padding: 4px 10px 8px;
      font-size: var(--xnk-text-xs);
      font-weight: 700;
      letter-spacing: 0.04em;
      color: var(--xnk-text-muted);
    }

    .xnk-shell__flyout-link {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 36px;
      padding: 0 10px;
      border-radius: 8px;
      color: var(--xnk-text);
      text-decoration: none;
      font-size: var(--xnk-text-sm);
      white-space: nowrap;

      &:hover {
        background: var(--xnk-hover);
      }

      &.is-current {
        background: var(--xnk-hover);
        font-weight: 600;
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: -2px;
      }
    }

    .xnk-shell__link-icon {
      flex: none;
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
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--xnk-rule);
    }

    .xnk-shell__branch-list {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      padding: 2px 0 4px;
      list-style: none;
    }

    .xnk-shell__branch {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 8px;
      font-size: var(--xnk-text-sm);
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

    /* Chân: tài khoản, rồi hàng trợ giúp và ngôn ngữ */
    .xnk-shell__foot {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: auto;
      padding-top: 10px;
      border-top: 1px solid var(--xnk-rule);
    }

    .xnk-shell__account {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .xnk-shell__avatar {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--xnk-harbor, #0f5c57);
      color: #fff;
      font-size: 12px;
      font-weight: 600;
    }

    .xnk-shell__avatar--img {
      object-fit: cover;
      padding: 0;
    }

    .xnk-shell__avatar-btn {
      display: inline-grid;
      place-items: center;
      width: 32px;
      height: 32px;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      cursor: pointer;

      &:hover .xnk-shell__avatar {
        box-shadow: 0 0 0 2px var(--xnk-rule);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: 2px;
      }
    }

    .xnk-shell__who {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1 1 auto;
      line-height: 1.25;
    }

    .xnk-shell__who-name {
      font-size: var(--xnk-text-sm);
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xnk-shell__who-role {
      font-size: 11px;
      color: var(--xnk-text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xnk-shell__foot-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    /* Chọn ngôn ngữ: hai nút VI | EN trong một khối */
    .xnk-shell__seg {
      display: grid;
      grid-template-columns: 1fr 1fr;
      flex: 0 0 auto;
      width: 96px;
      min-width: 0;
      height: 30px;
      padding: 2px;
      box-sizing: border-box;
      border-radius: 999px;
      background: var(--xnk-hover);
    }

    .xnk-shell__seg-btn {
      margin: 0;
      padding: 0 8px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--xnk-text-muted);
      font: inherit;
      font-size: var(--xnk-text-xs);
      font-weight: 600;
      letter-spacing: 0.04em;
      cursor: pointer;
      transition:
        background-color 150ms ease,
        color 150ms ease;

      &:hover {
        color: var(--xnk-text);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: 1px;
      }

      &.is-active {
        background: var(--xnk-paper);
        color: var(--xnk-text);
        box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
      }
    }

    /* Nút trợ giúp: tròn, viền mảnh, đồng bộ với khối ngôn ngữ */
    .xnk-shell__foot-row > .xnk-shell__icon-btn {
      width: 32px;
      height: 32px;
      border: 1px solid var(--xnk-rule);
      border-radius: 999px;
    }

    /* Thu gọn: nút ngôn ngữ dạng biểu tượng (mã ngắn), bấm để đổi */
    .xnk-shell__lang-btn {
      display: inline-grid;
      place-items: center;
      width: 36px;
      height: 28px;
      margin: 0;
      padding: 0;
      border: 1px solid var(--xnk-rule);
      border-radius: 6px;
      background: var(--xnk-paper);
      color: var(--xnk-text);
      font: inherit;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: background-color 150ms ease;

      &:hover {
        background: var(--xnk-hover);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: 1px;
      }
    }

    /* Thu gọn: khối chân xếp dọc, căn giữa, chỉ còn avatar, trợ giúp và ngôn ngữ */
    .xnk-shell.is-collapsed .xnk-shell__foot {
      align-items: center;
    }

    .xnk-shell.is-collapsed .xnk-shell__foot-row {
      flex-direction: column;
      gap: 6px;
    }

    .xnk-shell__content {
      min-width: 0;
      padding: 24px;
      background: var(--xnk-mist);
    }

    /* Dải icon: ẩn chữ, căn giữa; mỗi nhóm cách nhau bằng vạch kẻ */
    .xnk-shell.is-collapsed .xnk-shell__top {
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: 0 0 10px;
    }

    .xnk-shell.is-collapsed .xnk-shell__name,
    .xnk-shell.is-collapsed .xnk-shell__label,
    .xnk-shell.is-collapsed .xnk-shell__count,
    .xnk-shell.is-collapsed .xnk-shell__badge,
    .xnk-shell.is-collapsed .xnk-shell__group-toggle,
    .xnk-shell.is-collapsed .xnk-shell__branches {
      display: none;
    }

    .xnk-shell.is-collapsed .xnk-shell__tools {
      flex-direction: column;
      gap: 4px;
    }

    .xnk-shell.is-collapsed .xnk-shell__slot > * {
      margin-bottom: 12px;
    }

    .xnk-shell.is-collapsed .xnk-shell__nav,
    .xnk-shell.is-collapsed .xnk-shell__items,
    .xnk-shell.is-collapsed .xnk-shell__foot {
      align-items: center;
    }

    .xnk-shell.is-collapsed .xnk-shell__group + .xnk-shell__group {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--xnk-rule);
    }

    .xnk-shell.is-collapsed .xnk-shell__items {
      padding: 0;
    }

    .xnk-shell.is-collapsed .xnk-shell__link {
      justify-content: center;
      width: 40px;
      height: 36px;
      padding: 0;
      box-sizing: border-box;
      gap: 0;
    }

    .xnk-shell.is-collapsed .xnk-shell__link:focus-visible {
      outline-offset: 1px;
    }

    .xnk-shell.is-collapsed .xnk-shell__menu {
      padding: 0;
      margin: 0;
      align-items: center;
      /* Bỏ dải cuộn dự trữ bên phải để icon nằm giữa rail */
      scrollbar-gutter: auto;
    }

    /* Dưới 900px: thanh bên thu thành một thanh trên cùng; menu mở bằng nút menu, mặc định đóng */
    @media (max-width: 900px) {
      .xnk-shell {
        grid-template-columns: minmax(0, 1fr);
      }

      .xnk-shell__rail {
        position: static;
        height: auto;
        padding: 10px 12px;
        border-right: 0;
        border-bottom: 1px solid var(--xnk-rule);
      }

      .xnk-shell__top {
        padding: 0 0 6px;
      }

      .xnk-shell__menu-btn {
        display: inline-grid;
      }

      .xnk-shell__menu {
        display: none;
        flex: none;
        overflow: visible;
        padding: 8px 0 0;
        margin: 0;
      }

      .xnk-shell.is-menu-open .xnk-shell__menu {
        display: flex;
      }

      .xnk-shell__foot {
        margin-top: 0;
      }

      .xnk-shell__content {
        padding: 16px;
      }
    }

    /* Nút thu gọn chỉ có trên màn hình rộng */
    @media (min-width: 901px) {
      .xnk-shell__collapse {
        display: flex;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .xnk-shell,
      .xnk-shell__link,
      .xnk-shell__icon-btn,
      .xnk-shell__chevron,
      .xnk-shell__seg-btn,
      .xnk-shell__lang-btn,
      .xnk-shell__group-toggle {
        transition: none;
      }
    }
  `,
})
export class AppShellComponent {
  protected readonly store = inject(AccessContextStore);
  protected readonly i18n = inject(XnkI18n);
  protected readonly sidebar = inject(SidebarStateService);
  protected readonly theme = inject(ThemeService);
  protected readonly liquidGlass = inject(LiquidGlassService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly avatar = inject(AccountAvatarService);
  /** Đồng bộ ảnh đại diện theo người dùng hiện tại (tải khi đăng nhập, thu hồi khi đăng xuất). */
  private readonly avatarSync = effect(() => this.avatar.sync(this.store.user()));

  protected readonly helpOpen = signal(false);
  protected readonly avatarOpen = signal(false);

  /** Khoá thay đổi cấu trúc menu: MetisMenu khởi tạo lại khi nhóm hoặc số mục đổi. */
  protected readonly menuKey = computed(() =>
    this.groups()
      .map((g) => g.title + ':' + g.items.length)
      .join('|'),
  );

  /* Thu gọn: bấm icon nhóm để mở bảng liệt kê các mục của nhóm */
  protected readonly flyoutGroup = signal<string | null>(null);
  protected readonly flyoutAnchor = signal<HTMLElement | null>(null);
  protected readonly flyoutItems = computed<NavItem[]>(
    () => this.groups().find((g) => g.title === this.flyoutGroup())?.items ?? [],
  );
  protected readonly flyoutPositions: ConnectedPosition[] = [
    { originX: 'end', originY: 'top', overlayX: 'start', overlayY: 'top', offsetX: 10 },
    { originX: 'end', originY: 'bottom', overlayX: 'start', overlayY: 'bottom', offsetX: 10 },
  ];

  private flyoutCloseTimer: ReturnType<typeof setTimeout> | undefined;

  /** Rê chuột vào icon nhóm hoặc bấm: mở bảng (không đóng khi đã mở). */
  protected openFlyout(group: string, event: Event): void {
    this.keepFlyout();
    if (this.flyoutGroup() === group) {
      return;
    }
    this.flyoutAnchor.set(event.currentTarget as HTMLElement);
    this.flyoutGroup.set(group);
  }

  /** Rời chuột khỏi icon hoặc bảng: đóng sau một khoảng ngắn để kịp rê sang bảng. */
  protected scheduleFlyoutClose(): void {
    this.keepFlyout();
    this.flyoutCloseTimer = setTimeout(() => this.closeFlyout(), 180);
  }

  protected keepFlyout(): void {
    clearTimeout(this.flyoutCloseTimer);
  }

  protected closeFlyout(): void {
    this.keepFlyout();
    this.flyoutGroup.set(null);
    this.flyoutAnchor.set(null);
  }
  /** Chỉ dùng dưới 900px: menu thu gọn mặc định, đóng lại sau mỗi lần chuyển trang. */
  protected readonly menuOpen = signal(false);
  protected readonly BRANCHES_KEY = BRANCHES_KEY;
  protected readonly shortcutHint = SHORTCUT_HINT;
  /** Thanh bên đang ở dạng dải icon (thu gọn và màn hình rộng). */
  protected readonly compact = this.sidebar.iconRail;
  /** Các nhóm đang mở (theo tên nhóm); nhóm chứa trang đang xem luôn được mở tự động. */
  private readonly openKeys = signal<ReadonlySet<string>>(readOpenGroups());

  protected readonly signedIn = computed(() => this.store.user() !== null);
  protected readonly fullName = computed(() => this.store.user()?.fullName?.trim() ?? '');
  protected readonly initials = computed(() => {
    const name = this.fullName();
    const parts = name.split(/\s+/).filter(Boolean);
    if (!parts.length) {
      return '?';
    }
    return (
      parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]
    ).toUpperCase();
  });
  protected readonly roleLabel = computed(() => this.store.user()?.roles?.[0] ?? '');

  readonly title = input(xnkT('XNK Nội bộ'));
  readonly navItems = input<readonly NavItem[]>([]);
  readonly branches = input<readonly ShellBranch[]>([]);

  readonly visibleItems = computed(() =>
    this.navItems().filter(
      (item) => !item.permissions || this.store.hasAllPermissions(item.permissions),
    ),
  );

  /** Gom mục theo nhóm, giữ thứ tự nhóm xuất hiện đầu tiên. Mục không có nhóm có tiêu đề rỗng (luôn hiện). */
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
    return [...byGroup].map(([title, items]) => ({
      title,
      icon: items.find((item) => item.groupIcon)?.groupIcon ?? items[0].icon ?? 'doc',
      items,
    }));
  });

  private readonly currentPath = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => pathOf(event.urlAfterRedirects)),
    ),
    { initialValue: pathOf(this.router.url) },
  );

  /** Nhóm chứa mục đang xem; '' nếu mục không thuộc nhóm nào, null nếu không khớp mục nào. */
  protected readonly activeGroup = computed<string | null>(() => {
    const path = this.currentPath();
    const hit = this.visibleItems().find((item) => routeMatches(item.route, path));
    return hit ? (hit.group ?? '') : null;
  });

  constructor() {
    // Trang đổi sang nhóm khác thì mở nhóm đó (không ép đóng nhóm người dùng đã mở).
    effect(() => {
      const group = this.activeGroup();
      if (group) {
        untracked(() => this.setOpen(group, true));
      }
    });

    // Chuyển trang thì đóng menu thu gọn trên màn hình hẹp.
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuOpen.set(false));
  }

  protected t(text: string): string {
    return this.i18n.t(text);
  }

  protected isOpen(key: string): boolean {
    return this.openKeys().has(key);
  }

  protected toggleGroup(key: string): void {
    this.setOpen(key, !this.isOpen(key));
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  protected toggleLocale(): void {
    this.i18n.setLocale(this.i18n.locale() === 'vi' ? 'en' : 'vi');
  }

  /** Ctrl+\ (Cmd+\ trên Mac): thu gọn/mở thanh bên; dưới 900px thì mở/đóng menu. */
  protected onKeydown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key !== '\\') {
      return;
    }
    event.preventDefault();
    if (this.sidebar.narrow()) {
      this.toggleMenu();
    } else {
      this.sidebar.toggle();
    }
  }

  protected logout(): void {
    void this.auth.logout();
  }

  private setOpen(key: string, open: boolean): void {
    if (this.openKeys().has(key) === open) {
      return;
    }
    const next = new Set(this.openKeys());
    if (open) {
      next.add(key);
    } else {
      next.delete(key);
    }
    this.openKeys.set(next);
    try {
      globalThis.localStorage?.setItem(OPEN_GROUPS_STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      // Không lưu được thì trạng thái chỉ giữ trong phiên này.
    }
  }
}
