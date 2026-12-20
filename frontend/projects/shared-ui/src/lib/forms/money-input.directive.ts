import { Directive, ElementRef, Renderer2, forwardRef, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * Tách phần nguyên / phần thập phân của chuỗi số đã chuẩn hóa (dấu chấm là dấu thập phân).
 * Ví dụ: "-1234567.50" → { sign: "-", int: "1234567", dec: "50" }.
 */
function splitCanonical(
  canonical: string,
): { sign: string; int: string; dec: string | undefined } | null {
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(canonical);
  if (!match) {
    return null;
  }
  return { sign: match[1], int: match[2], dec: match[3] };
}

/** Nhóm hàng nghìn bằng dấu chấm theo kiểu Việt Nam: "1234567" → "1.234.567". */
export function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Chuỗi người dùng nhập → chuỗi số chuẩn với dấu chấm thập phân (giữ nguyên giá trị gửi API).
 * Quy ước vi-VN: "." là phân cách nghìn, "," là thập phân. Nếu không có dấu phẩy và chuỗi
 * đúng dạng nhóm nghìn ("1.234", "1.234.567") thì coi dấu chấm là phân cách nghìn.
 * Các trường hợp khác (ví dụ "1234.5") giữ nguyên để validator phía form xử lý.
 */
export function parseMoneyText(text: string): string {
  let s = text.replace(/\s/g, '');
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  return s;
}

/**
 * Chuỗi số chuẩn → chuỗi hiển thị "1.234.567,50".
 * - `trimZeros = true` (khi rời ô nhập / nạp giá trị từ API): bỏ số 0 thừa ở cuối phần thập phân.
 * - `trimZeros = false` (khi đang gõ): giữ nguyên phần thập phân để không mất ký tự người dùng đang nhập.
 * Chuỗi không đúng dạng số được trả nguyên để validator báo lỗi.
 */
export function formatMoneyText(canonical: string, trimZeros: boolean): string {
  const parts = splitCanonical(canonical);
  if (!parts) {
    return canonical;
  }
  let dec = parts.dec;
  if (dec !== undefined && trimZeros) {
    dec = dec.replace(/0+$/, '');
  }
  const int = parts.int ? groupThousands(parts.int) : dec !== undefined ? '0' : '';
  return parts.sign + int + (dec !== undefined ? ',' + dec : '');
}

/**
 * Ô nhập số tiền: hiển thị có dấu phân cách hàng nghìn (1.234.567,50) nhưng giá trị của form
 * vẫn là chuỗi số chuẩn (1234567.50) nên payload API không đổi.
 *
 * Dùng: `<input nz-input formControlName="amount" xnkMoney />` (hoặc với `[ngModel]`).
 */
@Directive({
  selector: 'input[xnkMoney]',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => XnkMoneyInputDirective),
      multi: true,
    },
  ],
  host: {
    inputmode: 'decimal',
    '(input)': 'onInput()',
    '(blur)': 'onBlur()',
  },
})
export class XnkMoneyInputDirective implements ControlValueAccessor {
  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: unknown): void {
    const canonical = value === null || value === undefined ? '' : String(value);
    this.el.nativeElement.value = formatMoneyText(canonical, true);
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.renderer.setProperty(this.el.nativeElement, 'disabled', isDisabled);
  }

  /** Gõ: cập nhật giá trị chuẩn, định dạng lại hiển thị và giữ con trỏ sau cùng số chữ số. */
  onInput(): void {
    const input = this.el.nativeElement;
    const caret = input.selectionStart ?? input.value.length;
    const digitsBeforeCaret = (input.value.slice(0, caret).match(/\d/g) ?? []).length;

    const canonical = parseMoneyText(input.value);
    this.onChange(canonical);

    const display = formatMoneyText(canonical, false);
    input.value = display;

    let pos = 0;
    let seen = 0;
    while (pos < display.length && seen < digitsBeforeCaret) {
      if (/\d/.test(display[pos])) {
        seen++;
      }
      pos++;
    }
    input.setSelectionRange(pos, pos);
  }

  /** Rời ô: định dạng đầy đủ (bỏ số 0 thừa ở phần thập phân). */
  onBlur(): void {
    const input = this.el.nativeElement;
    const canonical = parseMoneyText(input.value);
    input.value = formatMoneyText(canonical, true);
    this.onTouched();
  }
}
