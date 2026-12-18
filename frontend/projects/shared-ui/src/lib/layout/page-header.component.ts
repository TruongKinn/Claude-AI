import { NgClass } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { IconComponent, XnkIconName } from '../icon/icon.component';
import type { StatusTone } from '../table/data-table.component';

export interface Crumb {
  label: string;
  /** Bỏ trống ở mục cuối (trang hiện tại). */
  route?: string;
  icon?: XnkIconName;
}

export interface PageTab {
  label: string;
  route: string;
  /** Mặc định khớp chính xác route, để tab Tổng quan không sáng khi đang ở tab con. */
  exact?: boolean;
}

export interface PageBadge {
  label: string;
  tone: StatusTone;
}

/**
 * Thanh trên của một trang: đường dẫn, nhãn trạng thái, các tab, và nút hành động bên phải.
 * - [xnkPageActions]: nút biểu tượng và nút chính (nz-button nzType="primary") ở bên phải.
 * Đặt ở đầu template của trang, phần nội dung theo sau trong .xnk-page-body.
 */
@Component({
  selector: 'xnk-page-header',
  imports: [NgClass, RouterLink, RouterLinkActive, IconComponent],
  template: `
    <header class="xnk-ph">
      <nav class="xnk-ph__crumbs" [attr.aria-label]="breadcrumbLabel()">
        @for (c of breadcrumbs(); track $index; let last = $last) {
          @if (c.route && !last) {
            <a class="xnk-ph__crumb" [routerLink]="c.route">
              @if (c.icon) {
                <xnk-icon [name]="c.icon" [size]="15" />
              }
              {{ c.label }}
            </a>
            <span class="xnk-ph__sep" aria-hidden="true">/</span>
          } @else {
            <span class="xnk-ph__current" [attr.aria-current]="last ? 'page' : null">
              @if (c.icon) {
                <xnk-icon [name]="c.icon" [size]="15" />
              }
              {{ c.label }}
            </span>
          }
        }
        @if (badge(); as b) {
          <span class="xnk-badge" [ngClass]="'xnk-status--' + b.tone">{{ b.label }}</span>
        }
      </nav>

      @if (tabs().length) {
        <nav class="xnk-ph__tabs" [attr.aria-label]="tabsLabel()">
          @for (tab of tabs(); track tab.route) {
            <a
              class="xnk-ph__tab"
              [routerLink]="tab.route"
              routerLinkActive="is-current"
              [routerLinkActiveOptions]="{ exact: tab.exact ?? true }"
              #rla="routerLinkActive"
              [attr.aria-current]="rla.isActive ? 'page' : null"
              >{{ tab.label }}</a
            >
          }
        </nav>
      }

      <span class="xnk-ph__spacer"></span>
      <div class="xnk-ph__actions">
        <ng-content select="[xnkPageActions]" />
      </div>
    </header>
  `,
  styles: `
    :host {
      display: block;
    }

    .xnk-ph {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 14px;
      min-height: 56px;
      padding: 10px 14px;
      box-sizing: border-box;
      border-bottom: 1px solid var(--xnk-rule-soft);
    }

    .xnk-ph__crumbs {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      font-size: 13.5px;
      color: var(--xnk-text-muted);
    }

    .xnk-ph__crumb,
    .xnk-ph__current {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }

    .xnk-ph__crumb {
      color: var(--xnk-text-muted);
      text-decoration: none;

      &:hover {
        color: var(--xnk-text);
      }
    }

    .xnk-ph__current {
      font-weight: 600;
      color: var(--xnk-text);
    }

    .xnk-ph__sep {
      color: #b0b0aa;
    }

    .xnk-ph__tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
    }

    .xnk-ph__tab {
      display: inline-flex;
      align-items: center;
      height: 30px;
      padding: 0 10px;
      border-radius: var(--xnk-radius-sm);
      font-size: 13.5px;
      color: var(--xnk-text-muted);
      text-decoration: none;
      white-space: nowrap;

      &:hover {
        background: var(--xnk-hover);
        color: var(--xnk-text);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-ink);
        outline-offset: -2px;
      }

      &.is-current {
        background: var(--xnk-selected);
        color: var(--xnk-text);
        font-weight: 500;
      }
    }

    .xnk-ph__spacer {
      flex: 1;
    }

    .xnk-ph__actions {
      display: flex;
      align-items: center;
      gap: 4px;

      &:empty {
        display: none;
      }
    }
  `,
})
export class PageHeaderComponent {
  readonly breadcrumbs = input<readonly Crumb[]>([]);
  readonly badge = input<PageBadge | null>(null);
  readonly tabs = input<readonly PageTab[]>([]);
  readonly breadcrumbLabel = input('Đường dẫn');
  readonly tabsLabel = input('Các mục của trang');
}
