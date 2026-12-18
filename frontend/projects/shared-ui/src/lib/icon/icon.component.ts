import { Component, computed, input } from '@angular/core';

/**
 * Bộ biểu tượng nét mảnh dùng trong khung và các thẻ.
 * Mỗi biểu tượng là danh sách path vẽ trên lưới 24x24, nét 1.8, theo màu chữ hiện tại.
 * Biểu tượng chỉ để trang trí (aria-hidden); nút chỉ có biểu tượng phải tự đặt aria-label.
 */
export const XNK_ICONS = {
  overview: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M3 14h7v7H3z', 'M14 14h7v7h-7z'],
  document: ['M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z', 'M14 3v6h6'],
  contract: ['M8 3h8l4 4v14H4V3z', 'M8 12h8M8 16h5'],
  shipment: ['M3 17h18l-2 4H5z', 'M5 17V9h6v8M11 13h8v4'],
  finance: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    'M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2s1 1.7 3 2 3 .9 3 2-1.3 2-3 2c-1.4 0-2.6-.6-3-1.6M12 6v2M12 16v2',
  ],
  report: ['M4 20V10M10 20V4M16 20v-7M22 20H2'],
  partner: ['M3 7h18v13H3z', 'M3 7l2-4h14l2 4'],
  product: ['m21 8-9-5-9 5 9 5z', 'M3 8v8l9 5 9-5V8'],
  hash: ['M4 9h16M4 15h16M10 3 8 21M16 3l-2 18'],
  rate: ['M3 12h4l3-8 4 16 3-8h4'],
  warehouse: ['M3 21V8l9-5 9 5v13', 'M7 21v-8h10v8'],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'm20 20-3.5-3.5'],
  bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  help: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01',
  ],
  globe: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    'M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18',
  ],
  user: ['M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6'],
  upload: ['M12 15V3M7 8l5-5 5 5', 'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4'],
  check: ['M9 11l3 3 8-8', 'M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9'],
  shield: ['M12 3 4 7v5c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7z'],
  card: ['M3 6h18v13H3z', 'M3 10h18M7 15h3'],
  send: ['M22 2 11 13', 'M22 2l-7 20-4-9-9-4z'],
  link: [
    'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1',
    'M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  ],
  plus: ['M12 5v14M5 12h14'],
  chevronDown: ['m6 9 6 6 6-6'],
  chevronRight: ['m9 6 6 6-6 6'],
  menu: ['M4 6h16M4 12h16M4 18h16'],
  close: ['M6 6l12 12M18 6 6 18'],
} as const satisfies Record<string, readonly string[]>;

export type XnkIconName = keyof typeof XNK_ICONS;

@Component({
  selector: 'xnk-icon',
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="stroke()"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      @for (d of paths(); track $index) {
        <path [attr.d]="d" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      line-height: 0;
    }
  `,
})
export class IconComponent {
  readonly name = input.required<XnkIconName>();
  readonly size = input(16);
  readonly stroke = input(1.8);

  readonly paths = computed<readonly string[]>(() => XNK_ICONS[this.name()] ?? []);
}
