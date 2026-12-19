import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';

import { xnkT } from '../i18n/xnk-i18n';
export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

/** Chọn số dòng mỗi trang cho danh sách. Phát sizeChange; trang cha tải lại từ trang đầu. */
@Component({
  selector: 'xnk-page-size',
  imports: [FormsModule, NzSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
    }
    nz-select {
      width: 112px;
    }
  `,
  template: `
    <nz-select
      [ngModel]="size()"
      (ngModelChange)="sizeChange.emit($event)"
      nzSize="small"
      [attr.aria-label]="ariaLabel()"
    >
      @for (option of options; track option) {
        <nz-option [nzValue]="option" [nzLabel]="option + ' / trang'" />
      }
    </nz-select>
  `,
})
export class XnkPageSizeComponent {
  readonly size = input<number>(20);
  readonly ariaLabel = input<string>(xnkT('Số dòng mỗi trang'));
  readonly sizeChange = output<number>();
  protected readonly options = PAGE_SIZE_OPTIONS;
}
