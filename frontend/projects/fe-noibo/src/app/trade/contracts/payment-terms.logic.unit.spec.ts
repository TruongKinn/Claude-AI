import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import {
  formatHundredths,
  moveTerm,
  newTermDraft,
  paymentTermsProblem,
  paymentTermsSummary,
  percentToHundredths,
  termsTotal,
  toPaymentTerms,
  toTermDrafts,
  type PaymentTermDraft,
} from './payment-terms.logic';

const draft = (percent: string, days = '0', key = 1): PaymentTermDraft => ({ key, percent, trigger: 'ORDER_DATE', days });

describe('payment-terms.logic', () => {
  it('đổi phần trăm sang số nguyên, từ chối định dạng sai', () => {
    expect(percentToHundredths('33.3')).toBe(3330);
    expect(percentToHundredths('0.07')).toBe(7);
    expect(percentToHundredths('33.333')).toBeNull();
    expect(percentToHundredths('33,3')).toBeNull();
    expect(percentToHundredths('')).toBeNull();
    expect(formatHundredths(3330)).toBe('33.3');
    expect(formatHundredths(7)).toBe('0.07');
    expect(formatHundredths(10000)).toBe('100');
  });

  it('cộng đúng 100 với các số mà số thực cộng bị lệch', () => {
    expect(paymentTermsProblem([draft('33.33'), draft('33.33'), draft('33.34')])).toBeNull();
    const ten = Array.from({ length: 8 }, () => draft('12.45'));
    expect(paymentTermsProblem([...ten, draft('0.4')])).toBeNull();
    expect(termsTotal([draft('0.1'), draft('0.2')])).toBe(30);
  });

  it('báo từng loại lỗi; danh sách rỗng là hợp lệ', () => {
    expect(paymentTermsProblem([])).toBeNull();
    expect(paymentTermsProblem([draft('99.99')])).toBe('TOTAL');
    expect(paymentTermsProblem([draft('0'), draft('100')])).toBe('PERCENT');
    expect(paymentTermsProblem([draft('100', '366')])).toBe('DAYS');
    expect(paymentTermsProblem([draft('100', '1.5')])).toBe('DAYS');
    expect(paymentTermsProblem([draft('100', '365')])).toBeNull();
    expect(paymentTermsProblem(Array.from({ length: 11 }, () => draft('9')))).toBe('TOO_MANY');
  });

  it('dòng mới gợi ý phần còn thiếu và có key riêng', () => {
    expect(newTermDraft([])).toMatchObject({ key: 1, percent: '100' });
    expect(newTermDraft([draft('30', '0', 4)])).toMatchObject({ key: 5, percent: '70' });
    expect(newTermDraft([draft('100')]).percent).toBe('');
  });

  it('đổi thứ tự, không ra ngoài danh sách', () => {
    const list = [draft('30', '0', 1), draft('70', '0', 2)];
    expect(moveTerm(list, 0, 1).map((d) => d.key)).toEqual([2, 1]);
    expect(moveTerm(list, 0, -1).map((d) => d.key)).toEqual([1, 2]);
    expect(moveTerm(list, 1, 1).map((d) => d.key)).toEqual([1, 2]);
  });

  it('nạp rồi gửi lại giữ nguyên thứ tự, mốc và số ngày', () => {
    const terms = [
      { percent: '30.00', trigger: 'ORDER_DATE' as const, days: 0 },
      { percent: '70', trigger: 'BL_DATE' as const, days: 30 },
    ];
    expect(toPaymentTerms(toTermDrafts(terms))).toEqual([{ ...terms[0], percent: '30' }, terms[1]]);
    expect(toTermDrafts(undefined)).toEqual([]);
  });

  it('tóm tắt bằng lời', () => {
    expect(
      paymentTermsSummary([
        { percent: '30.00', trigger: 'ORDER_DATE', days: 0 },
        { percent: '70', trigger: 'BL_DATE', days: 30 },
      ]),
    ).toBe('30% ngay ngày đặt hàng; 70% sau 30 ngày kể từ ngày vận đơn');
    expect(paymentTermsSummary([])).toBe('');
  });
});
