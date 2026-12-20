import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AUTH_CONFIG } from './auth.config';
import { AuthService } from './auth.service';

// Khóa của fe-noibo (assistant.logic.ORDER_DRAFT_STORAGE_KEY); shared-ui không import ngược từ ứng dụng.
const ORDER_DRAFT_KEY = 'xnk.order.draft';

describe('AuthService xóa nháp đơn khi hết phiên', () => {
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AUTH_CONFIG,
          useValue: {
            realm: 'xnk-internal',
            clientId: 'fe-noibo',
            issuer: 'http://kc/realms/xnk-internal',
            redirectUri: 'http://app/callback',
            postLogoutRedirectUri: 'http://app/',
            scope: 'openid',
          },
        },
      ],
    });
    auth = TestBed.inject(AuthService);
    sessionStorage.setItem(ORDER_DRAFT_KEY, '{"contractId":"c"}');
  });

  afterEach(() => sessionStorage.removeItem(ORDER_DRAFT_KEY));

  it('logout xóa nháp đơn trong sessionStorage', () => {
    void auth.logout().catch(() => undefined);
    expect(sessionStorage.getItem(ORDER_DRAFT_KEY)).toBeNull();
  });

  it('expireSession xóa nháp đơn trong sessionStorage', () => {
    auth.expireSession();
    expect(sessionStorage.getItem(ORDER_DRAFT_KEY)).toBeNull();
  });
});
