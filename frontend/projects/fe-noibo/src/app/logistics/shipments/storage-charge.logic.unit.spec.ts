import { describe, expect, it } from 'vitest';
import type { ShipmentItem, StorageChargeItem } from '../logistics.models';
import {
  chargeStateLabel,
  chargeStateTone,
  chargesOfShipment,
  containersLosingMilestones,
  daysLeftText,
  instantDateText,
  milestonesReversed,
  needsGateOutDate,
  toFreeTimeBody,
  toFreeTimeForm,
  toMilestonesBody,
  vietnamDay,
} from './storage-charge.logic';

describe('hiển thị tình trạng phí lưu', () => {
  it('sắp hết hạn và đã quá có màu và chữ khác nhau', () => {
    expect([chargeStateTone('EXPIRING'), chargeStateLabel('EXPIRING')]).toEqual(['pending', 'Sắp hết hạn miễn phí']);
    expect([chargeStateTone('EXCEEDED'), chargeStateLabel('EXCEEDED')]).toEqual(['rejected', 'Đã quá hạn miễn phí']);
    expect(chargeStateTone('RUNNING')).toBe('approved');
    expect(chargeStateTone('STOPPED')).toBe('cancelled');
  });

  it('số ngày còn lại, hôm nay, đã quá; không đếm khi chưa bắt đầu hoặc đã dừng', () => {
    const text = (state: StorageChargeItem['state'], daysLeft: number | null) => daysLeftText({ state, daysLeft });
    expect(text('RUNNING', 5)).toBe('Còn 5 ngày');
    expect(text('EXPIRING', 0)).toBe('Hết hạn hôm nay');
    expect(text('EXCEEDED', -2)).toBe('Quá 2 ngày');
    expect(text('STOPPED', -2)).toBe('—');
    expect(text('NOT_STARTED', null)).toBe('—');
  });
});

describe('toFreeTimeBody', () => {
  const form = toFreeTimeForm({ demurrageFreeDays: 0, demurrageDailyRate: '25.5000', currency: 'USD' });

  it('giữ 0 ngày, giữ nguyên chuỗi thập phân, ô trống thành null', () => {
    expect(form.demurrageFreeDays).toBe('0');
    expect(toFreeTimeBody(form)).toEqual({
      body: { demurrageFreeDays: 0, detentionFreeDays: null, demurrageDailyRate: '25.5000', detentionDailyRate: null, currency: 'USD' },
    });
  });

  it('chặn số ngày ngoài 0 đến 90, đơn giá sai dạng, đơn giá thiếu đồng tiền', () => {
    expect(toFreeTimeBody({ ...form, detentionFreeDays: '91' })).toEqual({ error: 'DAYS' });
    expect(toFreeTimeBody({ ...form, detentionFreeDays: '-1' })).toEqual({ error: 'DAYS' });
    expect(toFreeTimeBody({ ...form, demurrageDailyRate: '1.23456' })).toEqual({ error: 'RATE' });
    expect(toFreeTimeBody({ ...form, demurrageDailyRate: '-1' })).toEqual({ error: 'RATE' });
    expect(toFreeTimeBody({ ...form, currency: '' })).toEqual({ error: 'CURRENCY' });
    expect('body' in toFreeTimeBody({ ...form, demurrageDailyRate: '', currency: '' })).toBe(true);
  });
});

describe('mốc container', () => {
  it('ô trống thành null, giữ nguyên chuỗi ngày', () => {
    expect(toMilestonesBody('2026-12-20', '')).toEqual({ gateOutDate: '2026-12-20', emptyReturnedDate: null });
  });

  it('chỉ báo ngược khi ngày trả vỏ trước ngày lấy', () => {
    expect(milestonesReversed(toMilestonesBody('2026-12-20', '2026-12-19'))).toBe(true);
    expect(milestonesReversed(toMilestonesBody('2026-12-20', '2026-12-20'))).toBe(false);
  });

  it('tìm container sẽ mất mốc khi xóa hoặc đổi số, không phân biệt hoa thường', () => {
    const before = [{ containerNo: 'A1', gateOutDate: '2026-12-20' }, { containerNo: 'B2' }];
    expect(containersLosingMilestones(before, [{ containerNo: ' a1 ' }])).toEqual([]);
    expect(containersLosingMilestones(before, [{ containerNo: 'A9' }, { containerNo: 'B2' }])).toEqual(['A1']);
  });
});

describe('instantDateText', () => {
  it('thời điểm hiện theo ngày Việt Nam, đổi ngày từ 17:00 UTC', () => {
    expect(instantDateText('2026-12-10T18:00:00Z')).toBe('11/12/2026');
    expect(instantDateText('2026-12-10T16:59:59Z')).toBe('10/12/2026');
    // Form tạo lô hàng gửi 00:00 UTC cho ngày đã chọn.
    expect(instantDateText('2026-12-26T00:00:00Z')).toBe('26/12/2026');
  });

  it('chuỗi chỉ có ngày không bị dịch; trống thì gạch ngang', () => {
    expect(instantDateText('2026-12-10')).toBe('10/12/2026');
    expect(instantDateText(null)).toBe('—');
    expect(instantDateText(undefined)).toBe('—');
  });
});

describe('needsGateOutDate', () => {
  const stopped = { kind: 'DEMURRAGE', state: 'STOPPED', containerId: 'c' } as const;
  const noDate = [{ id: 'c', containerNo: 'A1', gateOutDate: null }];

  it('phí lưu bãi đã dừng mà container chưa có ngày lấy thì nhắc nhập ngày', () => {
    expect(needsGateOutDate(stopped, noDate)).toBe(true);
  });

  it('đã có ngày lấy, loại phí khác hoặc còn đang tính thì không nhắc', () => {
    expect(needsGateOutDate(stopped, [{ id: 'c', containerNo: 'A1', gateOutDate: '2026-12-20' }])).toBe(false);
    expect(needsGateOutDate({ ...stopped, kind: 'DETENTION' }, noDate)).toBe(false);
    expect(needsGateOutDate({ ...stopped, state: 'EXCEEDED' }, noDate)).toBe(false);
    expect(needsGateOutDate(stopped, undefined)).toBe(false);
  });
});

describe('chargesOfShipment (dữ liệu mẫu)', () => {
  const shipment = (over: Partial<ShipmentItem> = {}): ShipmentItem => ({
    id: 's', no: 'LH', orderId: 'o', mode: 'SEA', status: 'ARRIVED', ata: '2026-12-15T20:00:00Z',
    containers: [{ id: 'c', containerNo: 'A1' }],
    freeTime: { demurrageFreeDays: 5, detentionFreeDays: 3, demurrageDailyRate: '25.1', currency: 'USD' },
    ...over,
  });

  it('ngày đến tính theo giờ Việt Nam', () => {
    expect(vietnamDay(new Date('2026-12-15T20:00:00Z'))).toBe('2026-12-16');
  });

  it('ngày miễn phí cuối là ngày đến + số ngày − 1; ngày kế tiếp bắt đầu tính phí', () => {
    const dem = (today: string) => chargesOfShipment(shipment(), today)[0]!;
    expect(dem('2026-12-16')).toMatchObject({ state: 'RUNNING', lastFreeDate: '2026-12-20', daysLeft: 4 });
    expect(dem('2026-12-20')).toMatchObject({ state: 'EXPIRING', daysLeft: 0, chargeableDays: 0 });
    expect(dem('2026-12-23')).toMatchObject({ state: 'EXCEEDED', daysLeft: -3, chargeableDays: 3, estimatedAmount: '75.3000' });
  });

  it('lô đã giao mà chưa có ngày lấy: dừng, 0 ngày, không có số tiền', () => {
    expect(chargesOfShipment(shipment({ status: 'DELIVERED' }), '2026-12-30')[0]).toMatchObject({
      state: 'STOPPED', daysLeft: null, chargeableDays: 0, estimatedAmount: null,
    });
  });

  it('dừng khi lấy container, lúc đó bắt đầu tính phí lưu vỏ; đường hàng không không có phí', () => {
    const rows = chargesOfShipment(shipment({ containers: [{ id: 'c', containerNo: 'A1', gateOutDate: '2026-12-21' }] }), '2026-12-22');
    expect(rows.map((r) => r.state)).toEqual(['STOPPED', 'EXPIRING']);
    expect(rows[0]!.chargeableDays).toBe(1);
    expect(rows[1]!.estimatedAmount).toBeNull();
    expect(chargesOfShipment(shipment({ mode: 'AIR' }), '2026-12-22')).toEqual([]);
  });
});
