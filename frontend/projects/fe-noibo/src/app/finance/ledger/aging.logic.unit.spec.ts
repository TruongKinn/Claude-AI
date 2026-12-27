import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import type { AgingRowItem } from '../finance.models';
import { agingBucketOf, agingGroups } from './aging.logic';
import { dueWaitingText, installmentText } from './due-date.logic';

const row = (partnerId: string, currency: string, total: string, over: Partial<AgingRowItem> = {}): AgingRowItem => ({
  partnerId, currency, kind: 'AR', notDue: total, days1To30: '0', days31To60: '0', days61To90: '0', daysOver90: '0', noDueDate: '0', total, ...over,
});

describe('aging.logic', () => {
  it('không cộng gộp khác đồng tiền và cộng không sai số thực', () => {
    const groups = agingGroups([row('a', 'USD', '0.1'), row('b', 'USD', '0.2'), row('a', 'EUR', '5')], 'AR');
    expect(groups.map((g) => [g.currency, g.totals.total])).toEqual([['EUR', '5.0000'], ['USD', '0.3000']]);
    expect(groups[1]!.rows.map((r) => r.partnerId)).toEqual(['b', 'a']);
  });

  it('chỉ lấy đúng loại; số sai định dạng thì không hiện tổng thiếu', () => {
    expect(agingGroups([row('a', 'USD', '1', { kind: 'AP' })], 'AR')).toEqual([]);
    expect(agingGroups([row('a', 'USD', 'x'), row('b', 'USD', '1')], 'AR')[0]!.totals.total).toBeNull();
  });

  it('chia nhóm tại các biên', () => {
    expect([null, 0, 1, 30, 31, 60, 61, 90, 91].map(agingBucketOf)).toEqual([
      'noDueDate', 'notDue', 'days1To30', 'days1To30', 'days31To60', 'days31To60', 'days61To90', 'days61To90', 'daysOver90',
    ]);
  });
});

describe('due-date.logic', () => {
  it('chỉ hiện số đợt khi khoản được chia đợt', () => {
    expect(installmentText({ installmentNo: 1, installmentCount: 2 })).toBe('Đợt 1/2');
    expect(installmentText({ installmentNo: 1, installmentCount: 1 })).toBe('');
    expect(installmentText({})).toBe('');
  });

  it('nói rõ khoản chưa có hạn đang chờ mốc nào', () => {
    const open = { status: 'OPEN' as const, dueDate: null };
    expect(dueWaitingText({ ...open, dueTrigger: 'BL_DATE', dueDays: 30 })).toBe('Chờ ngày vận đơn, cộng 30 ngày');
    expect(dueWaitingText({ ...open, dueTrigger: 'ARRIVAL_DATE', dueDays: 0 })).toBe('Chờ ngày hàng đến');
    expect(dueWaitingText(open)).toBe('Chưa có điều khoản thanh toán');
    expect(dueWaitingText({ ...open, dueDate: '2027-01-01', dueTrigger: 'BL_DATE' })).toBe('');
    expect(dueWaitingText({ status: 'SETTLED', dueDate: null })).toBe('');
  });
});
