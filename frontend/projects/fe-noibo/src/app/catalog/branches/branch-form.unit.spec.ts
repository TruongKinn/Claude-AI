import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { branchSaveErrorMessage } from './branch-form.component';
import { toBranchRoute } from './branch-list.component';

describe('branchSaveErrorMessage', () => {
  it('maps the status codes the form has to explain', () => {
    expect(branchSaveErrorMessage({ status: 403 })).toContain('quyền');
    expect(branchSaveErrorMessage({ status: 409 })).toContain('người khác');
    expect(branchSaveErrorMessage({ status: 422 })).toContain('chưa hợp lệ');
    expect(branchSaveErrorMessage(new Error('boom'))).toBe('Không lưu được. Thử lại sau.');
  });
});

describe('toBranchRoute', () => {
  it('builds the edit link from the branch id', () => {
    expect(toBranchRoute('00000000-0000-4000-8000-000000000001')).toEqual([
      '/branches',
      '00000000-0000-4000-8000-000000000001',
    ]);
  });

  it('never builds an empty id segment', () => {
    expect(toBranchRoute(undefined)).toEqual(['/branches']);
  });
});
