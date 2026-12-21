import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AccessContextStore } from '../access/access-context.store';
import { AVATAR_URL, AccountAvatarService, validateAvatarFile } from './account-avatar.service';

const user = {
  id: '7f2c0c1e-1111-4a2b-9c3d-000000000001',
  realm: 'INTERNAL',
  roles: ['SALES'],
  permissions: [],
  scopes: { branchIds: [], partnerIds: [], currencies: [] },
  avatarUpdatedAt: '2026-12-21T08:00:00Z',
};

describe('validateAvatarFile', () => {
  it('nhận JPEG, PNG, WebP tối đa 20 MB', () => {
    expect(validateAvatarFile({ type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(validateAvatarFile({ type: 'image/png', size: 20 * 1024 * 1024 })).toBeNull();
    expect(validateAvatarFile({ type: 'image/webp', size: 10 })).toBeNull();
  });

  it('từ chối kiểu tệp khác', () => {
    expect(validateAvatarFile({ type: 'image/gif', size: 10 })).toBe('type');
    expect(validateAvatarFile({ type: 'application/pdf', size: 10 })).toBe('type');
  });

  it('từ chối ảnh vượt quá 20 MB', () => {
    expect(validateAvatarFile({ type: 'image/png', size: 20 * 1024 * 1024 + 1 })).toBe('size');
  });
});

describe('AccountAvatarService', () => {
  let service: AccountAvatarService;
  let store: AccessContextStore;
  let mock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AccountAvatarService);
    store = TestBed.inject(AccessContextStore);
    mock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => mock.verify());

  it('không có ảnh thì không gọi API và không có URL', () => {
    service.sync({ ...user, avatarUpdatedAt: null });
    expect(service.url()).toBeNull();
    mock.expectNone(AVATAR_URL);
  });

  it('có ảnh thì tải blob và đổi thành object URL', async () => {
    URL.createObjectURL = () => 'blob:xnk-avatar';
    URL.revokeObjectURL = () => undefined;
    service.sync(user);
    const req = mock.expectOne(AVATAR_URL);
    expect(req.request.method).toBe('GET');
    req.flush(new Blob(['x'], { type: 'image/png' }));
    await Promise.resolve();
    expect(service.url()).toBe('blob:xnk-avatar');
  });

  it('tải lên bằng PUT multipart và cập nhật người dùng trong store', async () => {
    const file = new File(['x'], 'me.png', { type: 'image/png' });
    const p = service.upload(file);
    const req = mock.expectOne(AVATAR_URL);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body instanceof FormData).toBe(true);
    req.flush({ ...user, avatarUpdatedAt: null });
    await p;
    expect(store.user()?.avatarUpdatedAt).toBeNull();
  });

  it('xóa bằng DELETE', async () => {
    const p = service.remove();
    const req = mock.expectOne(AVATAR_URL);
    expect(req.request.method).toBe('DELETE');
    req.flush({ ...user, avatarUpdatedAt: null });
    await p;
  });
});
