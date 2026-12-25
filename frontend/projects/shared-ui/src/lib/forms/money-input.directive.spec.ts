import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import {
  XnkMoneyInputDirective,
  formatMoneyText,
  groupThousands,
  parseMoneyText,
  formatMoneyForScale,
  limitDecimals,
  parseMoneyForScale,
  sanitizeMoneyInput,
} from './money-input.directive';

@Component({
  imports: [ReactiveFormsModule, XnkMoneyInputDirective],
  template: `<input id="amt" xnkMoney [formControl]="control" />`,
})
class HostComponent {
  readonly control = new FormControl<string>('', { nonNullable: true });
}

@Component({
  imports: [ReactiveFormsModule, XnkMoneyInputDirective],
  template: `<input id="vnd" xnkMoney [xnkMoneyScale]="0" [formControl]="control" />`,
})
class VndHostComponent {
  readonly control = new FormControl<string>('', { nonNullable: true });
}

describe('money-input helpers', () => {
  it('nhóm hàng nghìn bằng dấu phẩy', () => {
    expect(groupThousands('1234567')).toBe('1,234,567');
    expect(groupThousands('999')).toBe('999');
  });

  it('chuyển chuỗi nhập sang chuỗi số chuẩn ("," nghìn, "." thập phân)', () => {
    expect(parseMoneyText('1,234,567.50')).toBe('1234567.50');
    expect(parseMoneyText('100,000.2')).toBe('100000.2');
    expect(parseMoneyText('1234.5')).toBe('1234.5');
    expect(parseMoneyText(' 1 000 ')).toBe('1000');
  });

  it('giới hạn số lẻ theo scale của đồng tiền', () => {
    expect(limitDecimals('1000.5', 0)).toBe('1000');
    expect(limitDecimals('-1000.99', 0)).toBe('-1000');
    expect(limitDecimals('1000', 0)).toBe('1000');
    expect(limitDecimals('10.1234', 2)).toBe('10.12');
    expect(limitDecimals('10.1', 2)).toBe('10.1');
    expect(limitDecimals('10.1234', null)).toBe('10.1234');
    expect(limitDecimals('abc', 0)).toBe('abc');
  });

  it('VND hiển thị 100,000,000 và đồng tiền khác 1,234,567.50', () => {
    expect(formatMoneyForScale('100000000', false, 0)).toBe('100,000,000');
    expect(formatMoneyForScale('1000.7', true, 0)).toBe('1,000');
    expect(formatMoneyForScale('100000.2', true, 2)).toBe('100,000.2');
    expect(formatMoneyForScale('1234567.50', true, 2)).toBe('1,234,567.5');
    expect(formatMoneyForScale('', true, 0)).toBe('');
  });

  it('VND: gõ hoặc dán với dấu nghìn bất kỳ đều ra số nguyên', () => {
    expect(parseMoneyForScale('1,000,000', 0)).toBe('1000000');
    expect(parseMoneyForScale('1.000.000', 0)).toBe('1000000');
    expect(parseMoneyForScale('100000000', 0)).toBe('100000000');
    expect(parseMoneyForScale('1,0000.256', 2)).toBe('10000.25');
  });

  it('loại nhập số lẻ khi scale = 0 (VND)', () => {
    expect(limitDecimals(parseMoneyText('1,000.5'), 0)).toBe('1000');
  });

  it('loại chữ cái và ký tự lạ khi gõ hoặc dán', () => {
    expect(sanitizeMoneyInput('12abc3')).toBe('123');
    expect(sanitizeMoneyInput('1,0000')).toBe('1,0000');
    expect(sanitizeMoneyInput('-12')).toBe('-12');
    expect(sanitizeMoneyInput('1-2')).toBe('12');
    expect(sanitizeMoneyInput('€ 10$')).toBe(' 10');
  });

  it('định dạng hiển thị và bỏ số 0 thừa khi cần', () => {
    expect(formatMoneyText('1234567.50', true)).toBe('1,234,567.5');
    expect(formatMoneyText('1234567.50', false)).toBe('1,234,567.50');
    expect(formatMoneyText('100000.2', true)).toBe('100,000.2');
    expect(formatMoneyText('1000.', false)).toBe('1,000.');
    expect(formatMoneyText('.5', true)).toBe('0.5');
    expect(formatMoneyText('1000.00', true)).toBe('1,000');
    expect(formatMoneyText('80000.0000', true)).toBe('80,000');
    expect(formatMoneyText('0.00', true)).toBe('0');
    expect(formatMoneyText('.0', true)).toBe('0');
    expect(formatMoneyText('', true)).toBe('');
    expect(formatMoneyText('abc', true)).toBe('abc');
  });
});

describe('XnkMoneyInputDirective', () => {
  it('hiển thị có nhóm nghìn nhưng giữ giá trị chuẩn trong form', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.control.setValue('1234567.50');
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('#amt') as HTMLInputElement;
    expect(input.value).toBe('1,234,567.5');

    input.value = '2,000.25';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.control.value).toBe('2000.25');
    expect(input.value).toBe('2,000.25');

    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('2,000.25');
  });

  it('chưa chọn đồng tiền: gõ liên tục 21111 ra 21,111, gõ 100000.2 ra 100,000.2', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#amt') as HTMLInputElement;

    for (const ch of '21111') {
      input.value = input.value + ch;
      input.dispatchEvent(new Event('input'));
    }
    expect(input.value).toBe('21,111');
    expect(fixture.componentInstance.control.value).toBe('21111');

    input.value = '';
    input.dispatchEvent(new Event('input'));
    for (const ch of '100000.2') {
      input.value = input.value + ch;
      input.dispatchEvent(new Event('input'));
    }
    expect(input.value).toBe('100,000.2');
    expect(fixture.componentInstance.control.value).toBe('100000.2');
  });

  it('VND gõ dấu chấm hoặc phẩy đều ra 1,000,000', () => {
    TestBed.configureTestingModule({ imports: [VndHostComponent] });
    const fixture = TestBed.createComponent(VndHostComponent);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#vnd') as HTMLInputElement;

    for (const ch of '1.000.000'.split('')) {
      input.value = input.value + ch;
      input.dispatchEvent(new Event('input'));
    }
    expect(input.value).toBe('1,000,000');
    expect(fixture.componentInstance.control.value).toBe('1000000');
  });

  it('VND gõ dấu phẩy: 100,000,000', () => {
    TestBed.configureTestingModule({ imports: [VndHostComponent] });
    const fixture = TestBed.createComponent(VndHostComponent);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#vnd') as HTMLInputElement;

    for (const ch of '100,000,000'.split('')) {
      input.value = input.value + ch;
      input.dispatchEvent(new Event('input'));
    }
    expect(input.value).toBe('100,000,000');
    expect(fixture.componentInstance.control.value).toBe('100000000');
  });

  it('không cho chữ cái vào giá trị form', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('#amt') as HTMLInputElement;
    input.value = 'abc12';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.control.value).toBe('12');
    expect(input.value).toBe('12');
  });
});
