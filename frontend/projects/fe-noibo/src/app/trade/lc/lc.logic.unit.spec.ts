import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import type { LcStatus } from '../models';
import {
  LC_STATUSES,
  addDays,
  canEditLc,
  canTransitionLc,
  daysBetween,
  daysLeftText,
  lcDateProblem,
  lcDeadlineState,
  lcNoteRequired,
  nextLcDeadline,
  presentationDeadline,
  toLcWriteBody,
  type LcFormValue,
} from './lc.logic';

const base = {
  status: 'ISSUED' as LcStatus,
  expiryDate: '2027-01-31',
  latestShipmentDate: '2027-01-10',
  presentationDays: 21,
  shippedDate: null as string | null,
};

describe('lc.logic: trạng thái', () => {
  it('chỉ cho đúng các bước của máy trạng thái', () => {
    const allowed = LC_STATUSES.flatMap((from) => LC_STATUSES.filter((to) => canTransitionLc(from, to)).map((to) => `${from}>${to}`));
    expect(allowed.sort()).toEqual(
      [
        'DRAFT>ISSUED', 'DRAFT>CANCELLED', 'ISSUED>PRESENTED', 'ISSUED>CANCELLED', 'PRESENTED>ACCEPTED',
        'PRESENTED>DISCREPANT', 'DISCREPANT>PRESENTED', 'ACCEPTED>PAID',
      ].sort(),
    );
  });

  it('bắt buộc lý do khi sai biệt hoặc hủy; chỉ sửa được nháp và đã phát hành', () => {
    expect(LC_STATUSES.filter(lcNoteRequired)).toEqual(['DISCREPANT', 'CANCELLED']);
    expect(LC_STATUSES.filter(canEditLc)).toEqual(['DRAFT', 'ISSUED']);
  });
});

describe('lc.logic: hạn', () => {
  it('phân loại hạn tại các biên', () => {
    const state = (daysLeft: number | null) => lcDeadlineState({ nextDeadline: '2027-01-01', daysLeft });
    expect([8, 7, 0, -1].map(state)).toEqual(['ok', 'near', 'near', 'overdue']);
    expect(state(null)).toBe('none');
    expect(lcDeadlineState({ nextDeadline: null, daysLeft: 3 })).toBe('none');
    expect([5, 0, -3].map(daysLeftText)).toEqual(['Còn 5 ngày', 'Đến hạn hôm nay', 'Quá hạn 3 ngày']);
  });

  it('cộng và trừ ngày qua tháng, qua năm nhuận', () => {
    expect(addDays('2026-12-20', 21)).toBe('2027-01-10');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-26', '2027-01-02')).toBe(7);
  });

  it('hạn xuất trình là ngày sớm hơn, trống khi chưa giao', () => {
    expect(presentationDeadline(base)).toBeNull();
    expect(presentationDeadline({ ...base, shippedDate: '2027-01-01' })).toBe('2027-01-22');
    expect(presentationDeadline({ ...base, shippedDate: '2027-01-20' })).toBe('2027-01-31');
  });

  it('hạn gần nhất theo trạng thái và việc đã giao hàng', () => {
    expect(nextLcDeadline(base)).toEqual({ type: 'LATEST_SHIPMENT', date: '2027-01-10' });
    expect(nextLcDeadline({ ...base, shippedDate: '2027-01-01' })).toEqual({ type: 'PRESENTATION', date: '2027-01-22' });
    expect(nextLcDeadline({ ...base, status: 'DISCREPANT' })).toEqual({ type: 'EXPIRY', date: '2027-01-31' });
    expect(nextLcDeadline({ ...base, status: 'PAID' })).toBeNull();
  });
});

describe('lc.logic: form', () => {
  it('kiểm tra thứ tự ngày', () => {
    const dates = (issueDate: string, latestShipmentDate: string, expiryDate: string) =>
      lcDateProblem({ issueDate, latestShipmentDate, expiryDate });
    expect(dates('2026-12-01', '2026-12-20', '2026-12-20')).toBeNull();
    expect(dates('2026-12-01', '2026-12-21', '2026-12-20')).toBe('SHIPMENT_AFTER_EXPIRY');
    expect(dates('2026-12-21', '2026-12-10', '2026-12-20')).toBe('EXPIRY_BEFORE_ISSUE');
    expect(dates('', '', '')).toBeNull();
  });

  it('gửi null cho trường để trống để PUT xóa được giá trị cũ', () => {
    const value: LcFormValue = {
      lcNo: ' LC1 ', contractId: 'c', orderId: '', issuingBank: 'A', advisingBank: ' ', amount: '10.5', tolerancePercent: '',
      issueDate: '2026-12-01', expiryDate: '2026-12-31', latestShipmentDate: '2026-12-20', presentationDays: '21', shippedDate: '', note: '',
    };
    expect(toLcWriteBody(value)).toMatchObject({
      lcNo: 'LC1', orderId: null, advisingBank: null, tolerancePercent: null, shippedDate: null, note: null, presentationDays: 21, amount: '10.5',
    });
  });
});
