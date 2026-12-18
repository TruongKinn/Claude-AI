import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AccessContextStore, CURRENT_USER_URL } from './access-context.store';
import { HasPermissionDirective } from './has-permission.directive';

@Component({
  imports: [HasPermissionDirective],
  template: `<button id="approve" *xnkHasPermission="'order:approve'">Duyệt</button>
    <span id="read" *xnkHasPermission="'order:read'">Xem</span>`,
})
class HostComponent {}

describe('HasPermissionDirective', () => {
  let mock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    mock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => mock.verify());

  it('chỉ hiển thị phần tử có quyền', async () => {
    const store = TestBed.inject(AccessContextStore);
    const load = store.load();
    mock.expectOne(CURRENT_USER_URL).flush({
      id: '7f2c0c1e-1111-4a2b-9c3d-000000000001',
      realm: 'INTERNAL',
      roles: [],
      permissions: ['order:read'],
      scopes: { branchIds: [], partnerIds: [], currencies: [] },
    });
    await load;

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('#approve')).toBeNull();
    expect(el.querySelector('#read')).not.toBeNull();
  });
});
