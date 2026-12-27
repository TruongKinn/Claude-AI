import '@angular/localize/init';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import { describe, expect, it, vi } from 'vitest';
import { TRADE_API } from '../trade.api';
import { LcFormComponent } from './lc-form.component';

async function setup(permitted = true) {
  const api = {
    listContracts: vi.fn((_query: Record<string, unknown>) => of({ items: [{ id: 'c1', no: 'HD-1', currency: 'USD' }], page: 0, size: 100, totalItems: 1 })),
    listOrders: vi.fn(() =>
      of({ items: [{ id: 'o1', no: 'DH-1', status: 'APPROVED' }, { id: 'o2', no: 'DH-2', status: 'CANCELLED' }], nextCursor: null }),
    ),
    createLetterOfCredit: vi.fn((_body: unknown, _key: string): Observable<unknown> => of({ id: 'lc1' })),
  };
  const router = { navigate: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      { provide: TRADE_API, useValue: api },
      { provide: AccessContextStore, useValue: { hasPermission: () => permitted } },
      { provide: Router, useValue: router },
      { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new LcFormComponent());
  await component.ngOnInit();
  return { api, component, router };
}

const VALID = {
  lcNo: 'LC-1', contractId: 'c1', issuingBank: 'A', amount: '100', issueDate: '2026-12-01',
  latestShipmentDate: '2026-12-20', expiryDate: '2026-12-31',
};
const fail = (status: number) => throwError(() => new ApiProblemError({ code: `HTTP_${status}` }, status));

describe('LcFormComponent', () => {
  it('sau 422, gửi lại nội dung đã sửa bằng khóa idempotency mới', async () => {
    const { api, component } = await setup();
    component.form.patchValue(VALID);
    api.createLetterOfCredit.mockReturnValueOnce(fail(422));
    await component.save();
    component.form.controls.lcNo.setValue('LC-2');
    await component.save();
    const keys = api.createLetterOfCredit.mock.calls.map((c) => c[1]);
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it.each([0, 503])('sau lỗi %i, gửi lại nguyên nội dung bằng cùng khóa', async (status) => {
    const { api, component } = await setup();
    component.form.patchValue(VALID);
    api.createLetterOfCredit.mockReturnValueOnce(fail(status));
    await component.save();
    await component.save();
    const keys = api.createLetterOfCredit.mock.calls.map((c) => c[1]);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it('chỉ lấy hợp đồng đã duyệt; chọn hợp đồng thì lấy đồng tiền và các đơn còn hiệu lực', async () => {
    const { api, component } = await setup();
    expect(api.listContracts.mock.calls[0]![0]['status']).toBe('APPROVED');
    component.form.controls.contractId.setValue('c1');
    component.onContract('c1');
    await vi.waitFor(() => expect(component.orderOptions()).toEqual([{ label: 'DH-1', value: 'o1' }]));
    expect(component.currency()).toBe('USD');
  });

  it('không gửi khi thiếu dữ liệu, gửi khi đủ', async () => {
    const { api, component, router } = await setup();
    await component.save();
    expect(api.createLetterOfCredit).not.toHaveBeenCalled();
    component.form.patchValue(VALID);
    await component.save();
    expect(api.createLetterOfCredit.mock.calls[0]![0]).toMatchObject({ lcNo: 'LC-1', amount: '100', presentationDays: 21 });
    expect(router.navigate).toHaveBeenCalledWith(['/letters-of-credit', 'lc1']);
  });

  it('không có quyền lc:manage thì khóa form', async () => {
    const { api, component } = await setup(false);
    expect(component.readOnly()).toBe(true);
    await component.save();
    expect(api.createLetterOfCredit).not.toHaveBeenCalled();
  });
});
