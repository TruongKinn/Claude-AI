import '@angular/localize/init';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AccessContextStore } from 'shared-ui';
import { describe, expect, it, vi } from 'vitest';
import { WorkingBranchStore } from '../../branch/working-branch.store';
import { PartnerDirectory } from '../../shared/partner-directory';
import { FINANCE_API } from '../finance.api';
import { OrderProfitListComponent } from './order-profit-list.component';

function setup() {
  const listOrderProfits = vi.fn((_query: Record<string, unknown>) => of({ items: [], nextCursor: 'c1' as string | null }));
  TestBed.configureTestingModule({
    providers: [
      { provide: FINANCE_API, useValue: { listOrderProfits } },
      { provide: PartnerDirectory, useValue: { load: vi.fn(), name: () => '' } },
      { provide: AccessContextStore, useValue: { hasPermission: () => true } },
      { provide: WorkingBranchStore, useValue: { selectedId: () => 'b1' } },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new OrderProfitListComponent());
  component.ngOnInit();
  return { component, listOrderProfits, lastQuery: () => listOrderProfits.mock.calls.at(-1)![0] };
}

describe('OrderProfitListComponent', () => {
  it('gửi khoảng ngày dạng yyyy-MM-dd khi bấm lọc và quay về trang đầu', () => {
    const { component, lastQuery } = setup();
    component.next();
    expect(lastQuery()).toMatchObject({ cursor: 'c1', branchId: 'b1' });
    component.from.set('2026-12-01');
    component.to.set('2026-12-31');
    component.apply();
    expect(lastQuery()).toMatchObject({ from: '2026-12-01', to: '2026-12-31', cursor: undefined });
  });

  it('khoảng ngày ngược thì báo lỗi, không gọi API', () => {
    const { component, listOrderProfits } = setup();
    component.from.set('2026-12-31');
    component.to.set('2026-12-01');
    component.apply();
    expect(component.rangeError()).toBe(true);
    expect(listOrderProfits).toHaveBeenCalledTimes(1);
  });

  it('lỗi tải thì xóa bảng và bật trạng thái lỗi', () => {
    const { component, listOrderProfits } = setup();
    listOrderProfits.mockReturnValueOnce(throwError(() => new Error('x')) as never);
    component.clear();
    expect(component.error()).toBe(true);
    expect(component.nextCursor()).toBeNull();
  });
});
