import '@angular/localize/init';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import { describe, expect, it, vi } from 'vitest';
import { WorkingBranchStore } from '../../branch/working-branch.store';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { TRADE_API } from '../trade.api';
import { ContractFormComponent } from './contract-form.component';

const fail = (status: number) => throwError(() => new ApiProblemError({ code: `HTTP_${status}` }, status));

function setup() {
  const createContract = vi.fn((_body: unknown, _key: string): Observable<unknown> => of({ id: 'c1' }));
  TestBed.configureTestingModule({
    providers: [
      { provide: TRADE_API, useValue: { createContract } },
      { provide: MASTER_DATA_API, useValue: {} },
      { provide: AccessContextStore, useValue: { hasPermission: () => true } },
      { provide: WorkingBranchStore, useValue: { selectedId: () => 'b1', allowed: () => [] } },
      { provide: Router, useValue: { navigate: vi.fn() } },
      { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new ContractFormComponent());
  component.form.patchValue({ partnerId: 'p1', currency: 'USD', totalValue: '100', signedDate: '2026-12-01' });
  return { component, createContract, keys: () => createContract.mock.calls.map((c) => c[1]) };
}

describe('ContractFormComponent', () => {
  it('sau 422, gửi lại nội dung đã sửa bằng khóa idempotency mới', async () => {
    const { component, createContract, keys } = setup();
    createContract.mockReturnValueOnce(fail(422));
    await component.save();
    component.form.controls.totalValue.setValue('200');
    await component.save();
    expect(createContract).toHaveBeenCalledTimes(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  it.each([0, 503])('sau lỗi %i, gửi lại nguyên nội dung bằng cùng khóa', async (status) => {
    const { component, createContract, keys } = setup();
    createContract.mockReturnValueOnce(fail(status));
    await component.save();
    await component.save();
    expect(createContract).toHaveBeenCalledTimes(2);
    expect(keys()[1]).toBe(keys()[0]);
  });

  it('gửi điều khoản thanh toán; tổng khác 100 thì không gửi', async () => {
    const { component, createContract } = setup();
    component.terms.set([{ key: 1, percent: '30', trigger: 'BL_DATE', days: '30' }]);
    await component.save();
    expect(createContract).not.toHaveBeenCalled();
    component.terms.update((list) => list.map((t) => ({ ...t, percent: '100' })));
    await component.save();
    expect(createContract.mock.calls[0]![0]).toMatchObject({ paymentTerms: [{ percent: '100', trigger: 'BL_DATE', days: 30 }] });
  });
});
