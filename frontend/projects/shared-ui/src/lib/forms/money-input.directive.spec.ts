import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import {
  XnkMoneyInputDirective,
  formatMoneyText,
  groupThousands,
  parseMoneyText,
} from './money-input.directive';

@Component({
  imports: [ReactiveFormsModule, XnkMoneyInputDirective],
  template: `<input id="amt" xnkMoney [formControl]="control" />`,
})
class HostComponent {
  readonly control = new FormControl<string>('', { nonNullable: true });
}

describe('money-input helpers', () => {
  it('nhóm hàng nghìn bằng dấu chấm', () => {
    expect(groupThousands('1234567')).toBe('1.234.567');
    expect(groupThousands('999')).toBe('999');
  });

  it('chuyển chuỗi nhập vi-VN sang chuỗi số chuẩn', () => {
    expect(parseMoneyText('1.234.567,50')).toBe('1234567.50');
    expect(parseMoneyText('1.234')).toBe('1234');
    expect(parseMoneyText('1234,5')).toBe('1234.5');
    expect(parseMoneyText('1234.5')).toBe('1234.5');
    expect(parseMoneyText(' 1 000 ')).toBe('1000');
  });

  it('định dạng hiển thị và bỏ số 0 thừa khi cần', () => {
    expect(formatMoneyText('1234567.50', true)).toBe('1.234.567,5');
    expect(formatMoneyText('1234567.50', false)).toBe('1.234.567,50');
    expect(formatMoneyText('1000.', false)).toBe('1.000,');
    expect(formatMoneyText('.5', true)).toBe('0,5');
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
    expect(input.value).toBe('1.234.567,5');

    input.value = '2.000,25';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.control.value).toBe('2000.25');
    expect(input.value).toBe('2.000,25');

    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('2.000,25');
  });
});
