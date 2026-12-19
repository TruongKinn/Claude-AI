import { NgClass } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { XnkI18n } from '../i18n/xnk-i18n';

export type TopbarStatusTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface TopbarStatus {
  label: string;
  tone: TopbarStatusTone;
}

export interface TopbarTab {
  key: string;
  label: string;
}

/**
 * Thanh tiêu đề trang: đường dẫn, nhãn trạng thái, tab (tùy chọn) và vùng hành động bên phải.
 * Dính trên cùng, nền trắng, có vạch dưới. Tab dùng role="tab"; tab đang chọn có vạch mực 2px.
 * Hành động đặt trong phần tử có thuộc tính xnkActions.
 */
@Component({
  selector: 'xnk-topbar',
  imports: [NgClass],
  template: `
    <header class="xnk-topbar">
      @if (breadcrumb().length) {
        <nav class="xnk-topbar__crumbs" [attr.aria-label]="i18n.t('Đường dẫn')">
          <ol>
            @for (crumb of breadcrumb(); track $index; let last = $last) {
              <li [class.is-last]="last" [attr.aria-current]="last ? 'page' : null">
                <span>{{ i18n.t(crumb) }}</span>
                @if (!last) {
                  <span class="xnk-topbar__sep" aria-hidden="true">/</span>
                }
              </li>
            }
          </ol>
        </nav>
      }

      @if (status(); as s) {
        <span class="xnk-status xnk-topbar__status" [ngClass]="'xnk-status--' + s.tone">{{ s.label }}</span>
      }

      @if (tabs().length) {
        <div class="xnk-topbar__tabs" role="tablist">
          @for (tab of tabs(); track tab.key) {
            <button
              type="button"
              role="tab"
              class="xnk-topbar__tab"
              [class.is-active]="tab.key === activeTab()"
              [attr.aria-selected]="tab.key === activeTab()"
              (click)="tabChange.emit(tab.key)"
            >
              {{ i18n.t(tab.label) }}
            </button>
          }
        </div>
      }

      <div class="xnk-topbar__actions">
        <ng-content select="[xnkActions]" />
      </div>
    </header>
  `,
  styles: `
    :host {
      display: block;
    }

    .xnk-topbar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      flex-wrap: wrap;
      align-items: stretch;
      column-gap: 16px;
      row-gap: 8px;
      min-height: 56px;
      padding: 0 24px;
      background: var(--xnk-paper);
      border-bottom: 1px solid var(--xnk-rule);
    }

    .xnk-topbar__crumbs {
      display: flex;
      align-items: center;
      min-width: 0;

      ol {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: var(--xnk-text-base);
        color: var(--xnk-text-muted);
      }

      li {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        white-space: nowrap;
      }

      .is-last {
        color: var(--xnk-text);
        font-weight: 600;
      }
    }

    .xnk-topbar__sep {
      color: var(--xnk-text-muted);
    }

    .xnk-topbar__status {
      align-self: center;
    }

    .xnk-topbar__tabs {
      display: flex;
      align-items: stretch;
      flex: 1 1 auto;
      gap: 24px;
      min-width: 0;
      max-width: 100%;
      overflow-x: auto;
      scrollbar-width: thin;
    }

    .xnk-topbar__tab {
      position: relative;
      display: inline-flex;
      align-items: center;
      flex: none;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-size: var(--xnk-text-base);
      color: var(--xnk-text-muted);
      white-space: nowrap;
      cursor: pointer;
      transition: color 150ms ease;

      &:hover {
        color: var(--xnk-text);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-focus);
        outline-offset: -2px;
        border-radius: 2px;
      }

      &.is-active {
        color: var(--xnk-text);
        font-weight: 600;

        &::after {
          content: '';
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 2px;
          background: var(--xnk-ink);
        }
      }
    }

    .xnk-topbar__actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-left: auto;
      padding: 10px 0;
    }

    @media (max-width: 900px) {
      .xnk-topbar {
        padding: 0 16px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .xnk-topbar__tab {
        transition: none;
      }
    }
  `,
})
export class TopbarComponent {
  protected readonly i18n = inject(XnkI18n);
  readonly breadcrumb = input<string[]>([]);
  readonly status = input<TopbarStatus | null>(null);
  readonly tabs = input<readonly TopbarTab[]>([]);
  readonly activeTab = input<string | null>(null);
  readonly tabChange = output<string>();
}
