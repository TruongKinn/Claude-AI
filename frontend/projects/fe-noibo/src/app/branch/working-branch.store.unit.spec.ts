import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AccessContextStore } from 'shared-ui';
import { describe, expect, it, vi } from 'vitest';
import { MASTER_DATA_API } from '../master-data/master-data.api';
import { WorkingBranchStore, onWorkingBranchChange } from './working-branch.store';

const BRANCHES = ['hn', 'hcm', 'dn'].map((id) => ({ id, code: id, name: id }));

async function setup(branchIds: string[]) {
  const user = { scopes: { branchIds } };
  TestBed.configureTestingModule({
    providers: [
      { provide: MASTER_DATA_API, useValue: { listBranches: () => of({ items: BRANCHES }) } },
      { provide: AccessContextStore, useValue: { user: () => user } },
    ],
  });
  const store = TestBed.inject(WorkingBranchStore);
  await store.load();
  return { store, user };
}

describe('WorkingBranchStore', () => {
  it('mặc định xem mọi chi nhánh trong phạm vi', async () => {
    const { store } = await setup(['hn', 'hcm']);
    expect(store.allowed().map((b) => b.id)).toEqual(['hn', 'hcm']);
    expect(store.selectedId()).toBeNull();
  });

  it('chỉ chọn được chi nhánh trong phạm vi, chọn null thì về mọi chi nhánh', async () => {
    const { store } = await setup(['hn', 'hcm']);
    store.select('hcm');
    store.select('dn');
    expect(store.selectedId()).toBe('hcm');
    store.select(null);
    expect(store.selectedId()).toBeNull();
  });

  it('chi nhánh đang chọn bị rút khỏi phạm vi thì về mọi chi nhánh', async () => {
    const { store, user } = await setup(['hn', 'hcm']);
    store.select('hcm');
    user.scopes.branchIds = ['hn'];
    await store.load();
    expect(store.selectedId()).toBeNull();
  });

  it('báo màn hình tải lại khi đổi chi nhánh, không báo lúc mới mở', async () => {
    const { store } = await setup(['hn', 'hcm']);
    const reload = vi.fn();
    TestBed.runInInjectionContext(() => onWorkingBranchChange(reload));
    TestBed.tick();
    expect(reload).not.toHaveBeenCalled();
    store.select('hcm');
    TestBed.tick();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
