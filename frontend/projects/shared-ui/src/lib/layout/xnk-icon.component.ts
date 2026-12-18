import { Component, computed, input } from '@angular/core';

/** Tên icon được hỗ trợ. Tên khác sẽ không hiển thị gì. */
export const XNK_ICON_NAMES = [
  'home',
  'doc',
  'contract',
  'ship',
  'wallet',
  'chart',
  'user',
  'tag',
  'box',
  'hash',
  'rate',
  'help',
  'search',
  'bell',
  'link',
  'send',
  'plus',
  'check',
  'clock',
  'upload',
  'chevron-right',
  'chevron-down',
  'shield',
  'download',
  'globe',
  'more',
  'logout',
  'edit',
  'trash',
  'eye',
  'close',
  'refresh',
  'lock',
] as const;

const KNOWN = new Set<string>(XNK_ICON_NAMES);

/**
 * Icon nét mảnh (SVG nội tuyến, stroke = currentColor, viewBox 24).
 * Mặc định 16px; đổi cỡ bằng CSS trên phần tử xnk-icon. Không dùng innerHTML.
 */
@Component({
  selector: 'xnk-icon',
  template: `
    @if (known()) {
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        @switch (name()) {
          @case ('home') {
            <path d="M3 10.5 12 3l9 7.5V21H3z" />
            <path d="M9 21v-6h6v6" />
          }
          @case ('doc') {
            <path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
            <path d="M14 3v5h5" />
            <path d="M9 14l2 2 4-4" />
          }
          @case ('contract') {
            <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
            <path d="M14 3v5h5" />
            <path d="M9 13h6M9 17h4" />
          }
          @case ('ship') {
            <path d="M2 16h20l-2.5 4.5h-15z" />
            <path d="M5 16V9h14v7" />
            <path d="M9 9V5h6v4" />
          }
          @case ('wallet') {
            <rect x="3" y="6" width="18" height="14" rx="2" />
            <path d="M3 10h18" />
            <circle cx="16.5" cy="14.5" r="1.2" />
          }
          @case ('chart') {
            <path d="M4 20V4" />
            <path d="M4 20h16" />
            <path d="m8 16 4-5 3 3 5-6" />
          }
          @case ('user') {
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
          }
          @case ('tag') {
            <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" />
            <circle cx="8" cy="8" r="1.5" />
          }
          @case ('box') {
            <path d="M3 7l9-4 9 4v10l-9 4-9-4z" />
            <path d="M3 7l9 4 9-4M12 11v10" />
          }
          @case ('hash') {
            <path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" />
          }
          @case ('rate') {
            <path d="M5 19 19 5" />
            <circle cx="7" cy="7" r="2.5" />
            <circle cx="17" cy="17" r="2.5" />
          }
          @case ('help') {
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14" />
            <path d="M12 17.5v.5" />
          }
          @case ('search') {
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          }
          @case ('bell') {
            <path d="M6 8a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9" />
            <path d="M10 21a2 2 0 0 0 4 0" />
          }
          @case ('link') {
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
            <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
          }
          @case ('send') {
            <path d="M21 3 10 14" />
            <path d="M21 3l-7 18-4-7-7-4z" />
          }
          @case ('plus') {
            <path d="M12 5v14M5 12h14" />
          }
          @case ('check') {
            <path d="m5 12 5 5 9-10" />
          }
          @case ('clock') {
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          }
          @case ('upload') {
            <path d="M12 16V4" />
            <path d="m7 9 5-5 5 5" />
            <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
          }
          @case ('chevron-right') {
            <path d="m9 6 6 6-6 6" />
          }
          @case ('chevron-down') {
            <path d="m6 9 6 6 6-6" />
          }
          @case ('shield') {
            <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" />
            <path d="m9 12 2 2 4-4" />
          }
          @case ('download') {
            <path d="M12 4v12" />
            <path d="m7 11 5 5 5-5" />
            <path d="M4 20h16" />
          }
          @case ('globe') {
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18" />
            <path d="M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18" />
          }
          @case ('logout') {
            <path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4" />
            <path d="M16 8l4 4-4 4M20 12H9" />
          }
          @case ('edit') {
            <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z" />
            <path d="m14 7 3 3" />
          }
          @case ('trash') {
            <path d="M4 7h16M9 7V4h6v3" />
            <path d="M6 7l1 13h10l1-13" />
            <path d="M10 11v6M14 11v6" />
          }
          @case ('eye') {
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
          }
          @case ('close') {
            <path d="m6 6 12 12M18 6 6 18" />
          }
          @case ('refresh') {
            <path d="M20 11a8 8 0 0 0-14.5-3.5L4 9" />
            <path d="M4 4v5h5" />
            <path d="M4 13a8 8 0 0 0 14.5 3.5L20 15" />
            <path d="M20 20v-5h-5" />
          }
          @case ('lock') {
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          }
          @case ('more') {
            <circle cx="5" cy="12" r="1" />
            <circle cx="12" cy="12" r="1" />
            <circle cx="19" cy="12" r="1" />
          }
        }
      </svg>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: 16px;
      height: 16px;
      line-height: 0;
      vertical-align: middle;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class XnkIconComponent {
  /** Tên icon, ví dụ 'doc', 'ship', 'chevron-right'. */
  readonly name = input<string>('');

  protected readonly known = computed(() => KNOWN.has(this.name()));
}
