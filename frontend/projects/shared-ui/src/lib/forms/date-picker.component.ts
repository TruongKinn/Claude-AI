import { ChangeDetectionStrategy, Component, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';

import { xnkT } from '../i18n/xnk-i18n';
/** Chuỗi ngày ISO (yyyy-MM-dd) → Date theo giờ địa phương, hoặc null nếu không hợp lệ. */
export function isoToDate(value: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!match) {
    return null;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Date → chuỗi ngày ISO (yyyy-MM-dd) theo giờ địa phương, hoặc chuỗi rỗng. */
export function dateToIso(value: Date | null | undefined): string {
  if (!value || Number.isNaN(value.getTime())) {
    return '';
  }
  const mm = String(value.getMonth() + 1).padStart(2, '0');
  const dd = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${mm}-${dd}`;
}

/**
 * Chọn ngày bằng date picker của Ant Design. Giá trị của form control vẫn là chuỗi `yyyy-MM-dd`
 * (rỗng khi chưa chọn) nên dùng thay cho `<input type="date">` mà không đổi logic form.
 * Enter trong ô ngày chỉ chốt ngày: ng-zorro ghi giá trị lúc nhả phím, còn trình duyệt gửi form ngay lúc nhấn,
 * nên phải chặn việc gửi form ngầm, nếu không form được lưu với ngày cũ.
 */
@Component({
  selector: 'xnk-date-picker',
  imports: [FormsModule, NzDatePickerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => XnkDatePickerComponent), multi: true }],
  styles: [
    `
      :host {
        display: block;
      }
      nz-date-picker {
        width: 100%;
      }
    `,
  ],
  template: `
    <nz-date-picker
      [ngModel]="date()"
      (ngModelChange)="onPick($event)"
      [nzDisabled]="disabled()"
      [nzFormat]="format()"
      [nzPlaceHolder]="placeholder()"
      [attr.aria-label]="ariaLabel() || null"
      (nzOnOpenChange)="onTouched()"
      (keydown.enter)="$event.preventDefault()"
    />
  `,
})
export class XnkDatePickerComponent implements ControlValueAccessor {
  readonly placeholder = input<string>(xnkT('Chọn ngày'));
  readonly format = input<string>('dd/MM/yyyy');
  readonly ariaLabel = input<string>('');

  protected readonly date = signal<Date | null>(null);
  protected readonly disabled = signal(false);

  private onChange: (value: string) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    this.date.set(isoToDate(value));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected onPick(value: Date | null): void {
    this.date.set(value);
    this.onChange(dateToIso(value));
  }
}
