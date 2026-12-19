import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { XnkIconComponent } from '../layout/xnk-icon.component';

/**
 * Nút chỉ có icon dùng cho cột thao tác trong danh sách. Dùng trên thẻ a hoặc button:
 * `<a xnkIconBtn="edit" label="Sửa" [routerLink]="...">`. Nhãn hiện khi rê chuột và đọc được bằng trình đọc màn hình.
 * tone="danger" cho thao tác xóa hoặc ngừng dùng.
 */
@Component({
  selector: 'a[xnkIconBtn], button[xnkIconBtn]',
  imports: [XnkIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.aria-label]': 'label()',
    '[attr.title]': 'label()',
    '[class.danger]': "tone() === 'danger'",
  },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 30px;
      height: 30px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--xnk-text-muted, #5b6b66);
      cursor: pointer;
      text-decoration: none;
      transition: background 0.12s, color 0.12s;
    }
    :host(:hover) {
      background: #eef3f1;
      color: var(--xnk-ink, #14211d);
    }
    :host(:focus-visible) {
      outline: 2px solid var(--xnk-harbor, #1f6f5c);
      outline-offset: 1px;
    }
    :host(.danger:hover) {
      background: var(--xnk-status-rejected-bg);
      color: #b42318;
    }
    :host([disabled]) {
      opacity: 0.45;
      cursor: default;
      pointer-events: none;
    }
    xnk-icon {
      width: 16px;
      height: 16px;
    }
  `,
  template: `<xnk-icon [name]="xnkIconBtn()" />`,
})
export class XnkIconButtonComponent {
  readonly xnkIconBtn = input.required<string>();
  readonly label = input.required<string>();
  readonly tone = input<'default' | 'danger'>('default');
}
