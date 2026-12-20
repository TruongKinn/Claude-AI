import { Directive, ElementRef, Input, Renderer2, forwardRef, inject } from '@angular/core';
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

/** Nhóm hàng nghìn: mặc định "." (vi-VN), "1234567" → "1.234.567". Truyền "," để ra "1,234,567". */
export function groupThousands(digits: string, separator = '.'): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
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
 * Bỏ mọi ký tự không hợp lệ khi gõ hoặc dán: chỉ giữ chữ số, dấu "." / ",", khoảng trắng,
 * và dấu "-" ở đầu chuỗi. Chữ cái và ký tự khác bị loại ngay, không đi vào giá trị form.
 */
export function sanitizeMoneyInput(text: string): string {
  return text.replace(/[^\d.,\s-]/g, '').replace(/(?!^)-/g, '');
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
 * Giới hạn số chữ số thập phân theo scale của đồng tiền. scale = 0 (VND) bỏ hết phần thập phân;
 * scale = null (chưa biết đồng tiền) giữ nguyên. Phần thừa bị cắt bớt, không làm tròn.
 */
export function limitDecimals(canonical: string, scale: number | null): string {
  const parts = splitCanonical(canonical);
  if (scale === null || !parts || parts.dec === undefined) {
    return canonical;
  }
  if (scale === 0) {
    return parts.sign + parts.int;
  }
  return parts.dec.length <= scale
    ? canonical
    : `${parts.sign}${parts.int}.${parts.dec.slice(0, scale)}`;
}

/** Gõ/dán → chuỗi số chuẩn, theo scale của đồng tiền. VND: mọi "." và "," là phân cách nghìn. */
export function parseMoneyForScale(text: string, scale: number | null): string {
  if (scale === 0) {
    return sanitizeMoneyInput(text).replace(/[.,\s]/g, '');
  }
  return limitDecimals(parseMoneyText(sanitizeMoneyInput(text)), scale);
}

/**
 * Chuỗi số chuẩn → chuỗi hiển thị theo scale: VND "100,000,000", đồng tiền khác "1.234.567,50".
 */
export function formatMoneyForScale(
  canonical: string,
  trimZeros: boolean,
  scale: number | null,
  thousandsSeparator = ',',
): string {
  if (scale !== 0) {
    return formatMoneyText(limitDecimals(canonical, scale), trimZeros);
  }
  const parts = splitCanonical(limitDecimals(canonical, 0));
  if (!parts) {
    return canonical;
  }
  return parts.sign + (parts.int ? groupThousands(parts.int, thousandsSeparator) : '');
}

/**
 * Ô nhập số tiền: hiển thị có dấu phân cách hàng nghìn (1.234.567,50) nhưng giá trị của form
 * vẫn là chuỗi số chuẩn (1234567.50) nên payload API không đổi.
 *
 * Dùng: `<input nz-input formControlName="amount" xnkMoney [xnkMoneyScale]="scale" />`.
 * Khi `xnkMoneyScale` là 0 (VND) ô hiển thị 100,000,000 và không nhận phần thập phân.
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

  /** Số chữ số thập phân của đồng tiền (0 cho VND). null = không giới hạn. */
  // @Input cổ điển: input() trên directive không được nhận khi chạy test (NG0303), @Input chạy được cả hai nơi.
  @Input('xnkMoneyScale') scale: number | null = null;

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  /** Dấu phân cách nghìn người dùng gõ gần nhất (VND). Mặc định ",". */
  private thousandsSeparator = ',';

  writeValue(value: unknown): void {
    const canonical = value === null || value === undefined ? '' : String(value);
    this.el.nativeElement.value = formatMoneyForScale(
      canonical,
      true,
      this.scale,
      this.thousandsSeparator,
    );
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

    const typedSeparators = input.value.match(/[.,]/g);
    if (typedSeparators) {
      this.thousandsSeparator = typedSeparators[typedSeparators.length - 1];
    }

    const canonical = parseMoneyForScale(input.value, this.scale);
    this.onChange(canonical);

    let display = formatMoneyForScale(canonical, false, this.scale, this.thousandsSeparator);
    // VND: giữ dấu phân cách vừa gõ ở cuối ("1.") để người dùng gõ tiếp các nhóm nghìn.
    if (this.scale === 0 && display !== '' && /[.,]$/.test(sanitizeMoneyInput(input.value))) {
      display += this.thousandsSeparator;
    }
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
    const canonical = parseMoneyForScale(input.value, this.scale);
    input.value = formatMoneyForScale(canonical, true, this.scale, this.thousandsSeparator);
    this.onTouched();
  }
}
