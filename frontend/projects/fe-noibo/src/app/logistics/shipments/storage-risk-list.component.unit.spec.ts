import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { WorkingBranchStore } from '../../branch/working-branch.store';
import { LOGISTICS_API } from '../logistics.api';
import { RISK_LIMIT, StorageRiskListComponent } from './storage-risk-list.component';

function setup(listStorageRisks: ReturnType<typeof vi.fn>) {
  const selectedId = signal<string | null>('b1');
  TestBed.configureTestingModule({
    providers: [
      { provide: LOGISTICS_API, useValue: { listStorageRisks } },
      { provide: WorkingBranchStore, useValue: { selectedId } },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new StorageRiskListComponent());
  component.ngOnInit();
  return { component, selectedId };
}

describe('StorageRiskListComponent', () => {
  it('tải theo chi nhánh đang làm việc và tải lại khi đổi chi nhánh', () => {
    const list = vi.fn(() => of([]));
    const { selectedId } = setup(list);
    expect(list).toHaveBeenLastCalledWith({ branchId: 'b1', limit: RISK_LIMIT });
    TestBed.tick();
    selectedId.set(null);
    TestBed.tick();
    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenLastCalledWith({ branchId: undefined, limit: RISK_LIMIT });
  });

  it('lỗi tải thì báo lỗi, không giữ dòng cũ', () => {
    const { component } = setup(vi.fn(() => throwError(() => new Error('x'))));
    expect(component.error()).toBe(true);
    expect(component.rows()).toEqual([]);
    expect(component.loading()).toBe(false);
  });
});
