import '@angular/localize/init';
import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import { describe, expect, it, vi } from 'vitest';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { FINANCE_API } from '../finance.api';
import { OrderFinancePanelComponent } from './order-finance-panel.component';

const fail = (status: number) => throwError(() => new ApiProblemError({ code: `HTTP_${status}` }, status));

function setup() {
  const createOrderCost = vi.fn((_id: string, _body: unknown, _key: string): Observable<unknown> => of({ id: 'c1' }));
  TestBed.configureTestingModule({
    providers: [
      {
        provide: FINANCE_API,
        useValue: { createOrderCost, listOrderCosts: () => of([]), getOrderLandedCost: () => fail(404) },
      },
      { provide: MASTER_DATA_API, useValue: {} },
      { provide: AccessContextStore, useValue: { hasPermission: () => true } },
      { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new OrderFinancePanelComponent());
  // Vitest chạy JIT nên không đặt được input() qua fixture; thay thẳng bằng hàm trả giá trị.
  Object.assign(component, { orderId: () => 'o1', direction: () => 'IMPORT', currency: () => 'USD' });
  component.openAdd();
  component.form.controls.amount.setValue('100');
  return { component, createOrderCost, keys: () => createOrderCost.mock.calls.map((c) => c[2]) };
}

describe('OrderFinancePanelComponent: Idempotency-Key khi ghi chi phí', () => {
  it('sau 422, gửi lại nội dung đã sửa bằng khóa mới', () => {
    const { component, createOrderCost, keys } = setup();
    createOrderCost.mockReturnValueOnce(fail(422));
    component.add();
    component.form.controls.amount.setValue('200');
    component.add();
    expect(createOrderCost).toHaveBeenCalledTimes(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  it('sau 422, gửi lại nguyên nội dung cũng dùng khóa mới (ví dụ vừa bổ sung tỷ giá)', () => {
    const { component, createOrderCost, keys } = setup();
    createOrderCost.mockReturnValueOnce(fail(422));
    component.add();
    component.add();
    expect(createOrderCost).toHaveBeenCalledTimes(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  it.each([0, 503])('sau lỗi %i, gửi lại nguyên nội dung bằng cùng khóa, kể cả khi đóng rồi mở lại form', (status) => {
    const { component, createOrderCost, keys } = setup();
    createOrderCost.mockReturnValueOnce(fail(status));
    component.add();
    component.openAdd();
    component.form.controls.amount.setValue('100');
    component.add();
    expect(createOrderCost).toHaveBeenCalledTimes(2);
    expect(keys()[1]).toBe(keys()[0]);
  });

  it('ghi xong thì khoản giống hệt tiếp theo là khoản mới', () => {
    const { component, createOrderCost, keys } = setup();
    component.add();
    component.openAdd();
    component.form.controls.amount.setValue('100');
    component.add();
    expect(createOrderCost).toHaveBeenCalledTimes(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });
});
