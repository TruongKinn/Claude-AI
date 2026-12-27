import { SimpleChange, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import { describe, expect, it, vi } from 'vitest';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LOGISTICS_API } from '../logistics.api';
import type { ShipmentItem } from '../logistics.models';
import { ShipmentStorageComponent } from './shipment-storage.component';

const SHIPMENT: ShipmentItem = {
  id: 's1', no: 'LH-1', orderId: 'o1', mode: 'SEA', status: 'ARRIVED',
  containers: [{ id: 'c1', containerNo: 'A1', gateOutDate: '2026-12-20', emptyReturnedDate: null }],
  freeTime: { demurrageFreeDays: 7, demurrageDailyRate: '25', currency: 'USD' },
};

function setup(over: Record<string, unknown> = {}) {
  const api = {
    getShipmentStorageCharges: vi.fn(() => of([])),
    setShipmentFreeTime: vi.fn((..._args: unknown[]) => of(SHIPMENT)),
    setContainerMilestones: vi.fn((..._args: unknown[]) => of({})),
    ...over,
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: LOGISTICS_API, useValue: api },
      { provide: MASTER_DATA_API, useValue: { listCurrencies: () => of([{ code: 'USD' }]) } },
      { provide: AccessContextStore, useValue: { user: () => ({ permissions: ['shipment:manage'] }) } },
      { provide: NzMessageService, useValue: { success: vi.fn() } },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new ShipmentStorageComponent());
  const etag = signal<string | null>('3');
  // Input signal không gán được khi không dựng template: thay bằng signal thường.
  Object.assign(component, { shipment: signal(SHIPMENT), etag });
  const changed = vi.fn();
  component.changed.subscribe(changed);
  return { component, api, etag, changed };
}

describe('ShipmentStorageComponent', () => {
  it('gửi ETag lúc mở form, dù trang cha đã tải lại bản mới', () => {
    const { component, api, etag, changed } = setup();
    component.startFreeTime();
    etag.set('4');
    component.freeTimeForm.controls.demurrageFreeDays.setValue('10');
    component.saveFreeTime();
    expect(api.setShipmentFreeTime).toHaveBeenCalledWith('s1', '3', {
      demurrageFreeDays: 10, detentionFreeDays: null, demurrageDailyRate: '25', detentionDailyRate: null, currency: 'USD',
    });
    expect(changed).toHaveBeenCalledOnce();
    expect(component.editing()).toBeNull();
    // Chưa có ETag mới thì chưa cho sửa tiếp.
    expect(component.canEdit()).toBe(false);
    component.ngOnChanges({ shipment: new SimpleChange(SHIPMENT, SHIPMENT, false) });
    expect(component.canEdit()).toBe(true);
  });

  it('lô đã hủy thì không cho sửa ngày miễn phí hay ghi mốc; lô đã đóng vẫn được', () => {
    const { component } = setup();
    Object.assign(component, { shipment: signal({ ...SHIPMENT, status: 'CLOSED' }) });
    expect(component.canEdit()).toBe(true);
    const { component: cancelled } = (TestBed.resetTestingModule(), setup());
    Object.assign(cancelled, { shipment: signal({ ...SHIPMENT, status: 'CANCELLED' }) });
    expect(cancelled.canEdit()).toBe(false);
  });

  it('409: báo lỗi, đóng form và yêu cầu tải lại', () => {
    const conflict = new ApiProblemError({ code: 'VERSION_CONFLICT' }, 409);
    const { component, changed } = setup({ setShipmentFreeTime: vi.fn(() => throwError(() => conflict)) });
    component.startFreeTime();
    component.saveFreeTime();
    expect(component.error()).toContain('đã được người khác thay đổi');
    expect(component.editing()).toBeNull();
    expect(changed).toHaveBeenCalledOnce();
  });

  it('403: báo lỗi và giữ form để không mất dữ liệu đang nhập', () => {
    const denied = new ApiProblemError({ code: 'FORBIDDEN' }, 403);
    const { component, changed } = setup({ setShipmentFreeTime: vi.fn(() => throwError(() => denied)) });
    component.startFreeTime();
    component.saveFreeTime();
    expect(component.error()).toContain('không có quyền');
    expect(component.editing()).toBe('free-time');
    expect(changed).not.toHaveBeenCalled();
  });

  it('ghi mốc gửi ngày nguyên dạng yyyy-MM-dd; ngày trả trước ngày lấy thì không gửi', () => {
    const { component, api } = setup();
    component.startMilestones(SHIPMENT.containers![0]!);
    component.emptyReturned.setValue('2026-12-19');
    component.saveMilestones('c1');
    expect(api.setContainerMilestones).not.toHaveBeenCalled();
    component.gateOut.setValue('');
    component.saveMilestones('c1');
    expect(api.setContainerMilestones).not.toHaveBeenCalled();
    component.gateOut.setValue('2026-12-20');
    component.emptyReturned.setValue('2026-12-25');
    component.saveMilestones('c1');
    expect(api.setContainerMilestones).toHaveBeenCalledWith('s1', 'c1', { gateOutDate: '2026-12-20', emptyReturnedDate: '2026-12-25' });
  });
});
