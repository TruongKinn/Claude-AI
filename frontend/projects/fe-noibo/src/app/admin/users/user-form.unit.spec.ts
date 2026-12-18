import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { rolesChanged, userSaveErrorMessage } from './user-form.component';
import { toUserQuery } from './user-list.component';

describe('rolesChanged', () => {
  it('ignores the order of roles', () => {
    expect(rolesChanged(['KE_TOAN', 'THU_KHO'], ['THU_KHO', 'KE_TOAN'])).toBe(false);
  });

  it('detects added or removed roles', () => {
    expect(rolesChanged(['KE_TOAN'], ['KE_TOAN', 'THU_KHO'])).toBe(true);
    expect(rolesChanged(['KE_TOAN'], [])).toBe(true);
  });
});

describe('userSaveErrorMessage', () => {
  it('maps the status codes the form has to explain', () => {
    expect(userSaveErrorMessage({ status: 403 })).toContain('quyền');
    expect(userSaveErrorMessage({ status: 409 })).toContain('thay đổi');
    expect(userSaveErrorMessage({ status: 422 })).toContain('chưa hợp lệ');
    expect(userSaveErrorMessage(new Error('boom'))).toBe('Không lưu được. Thử lại sau.');
  });
});

describe('toUserQuery', () => {
  it('passes only known enum values and trims the search text', () => {
    expect(toUserQuery({ realm: 'PARTNER', status: 'DISABLED', q: '  an  ' })).toEqual({
      realm: 'PARTNER',
      status: 'DISABLED',
      q: 'an',
    });
  });

  it('drops unknown values instead of sending them to the API', () => {
    expect(toUserQuery({ realm: 'ALL', status: '', q: '   ' })).toEqual({
      realm: undefined,
      status: undefined,
      q: undefined,
    });
  });
});
