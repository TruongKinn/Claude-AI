import { NgClass } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { XnkI18n } from '../i18n/xnk-i18n';
import { XnkLensDirective } from '../liquid/xnk-lens.directive';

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
 * Dính trên cùng, cùng nền với vùng nội dung, có vạch kẻ mảnh phía dưới. Tab dùng role="tab"; tab đang chọn có vạch mực 2px.
 * Hành động đặt trong phần tử có thuộc tính xnkActions.
 */
@Component({
  selector: 'xnk-topbar',
  imports: [NgClass, XnkLensDirective],
  template: `
    <header class="xnk-topbar" data-liquid-ignore>
      <div class="xnk-lens" xnkLens aria-hidden="true"></div>
      @if (breadcrumb().length) {
        <nav class="xnk-topbar__crumbs" [attr.aria-label]="i18n.t('Đường dẫn')">
          <ol>
            @for (crumb of breadcrumb(); track $index; let last = $last) {
              <li [class.is-last]="last" [attr.aria-current]="last ? 'page' : null">
                <span>{{ i18n.t(crumb) }}</span>
                @if (!last) {
                  <svg class="xnk-topbar__sep" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6" /></svg>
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
      min-height: 48px;
      padding: 6px 0;
      /* Cùng nền với vùng nội dung (không còn thẻ trắng riêng), chỉ có vạch kẻ mảnh phía dưới */
      background: var(--xnk-mist);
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
        gap: 4px;
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: var(--xnk-text-sm, 0.8125rem);
        color: var(--xnk-text-muted);
      }

      li {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
      }

      li > span:first-child {
        padding: 4px 10px;
        border-radius: 999px;
      }

      /* Mục hiện tại: viên thuốc cùng màu với mục đang chọn ở thanh bên */
      .is-last > span:first-child {
        background: var(--xnk-selected);
        color: var(--xnk-text);
        font-weight: 600;
      }
    }

    .xnk-topbar__sep {
      flex: none;
      color: var(--xnk-text-muted);
      opacity: 0.7;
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
