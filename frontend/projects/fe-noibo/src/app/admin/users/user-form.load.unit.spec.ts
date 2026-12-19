import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AccessContextStore, AUTH_CONFIG } from 'shared-ui';
import { buildNoiboAuthConfig } from '../../auth/noibo-auth.config';
import { FixtureMasterDataApi } from '../../master-data/fixture-master-data.api';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { UserFormComponent } from './user-form.component';

describe('UserFormComponent loadUser (edit path)', () => {
  it('patches roles from the user and exposes them as role options', async () => {
    await TestBed.configureTestingModule({
      imports: [UserFormComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AUTH_CONFIG, useValue: buildNoiboAuthConfig(document, window.location.origin) },
        { provide: MASTER_DATA_API, useClass: FixtureMasterDataApi },
        { provide: AccessContextStore, useValue: { hasPermission: () => true } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(UserFormComponent);
    const cmp = fixture.componentInstance as unknown as {
      loadReferenceData: () => Promise<void>;
      loadUser: (id: string) => Promise<void>;
    };
    await cmp.loadReferenceData();
    await cmp.loadUser('20000000-0000-4000-8000-000000000001');

    const c = fixture.componentInstance;
    // Khi ô Khu vực render, ng-zorro có thể phát lại cùng giá trị realm; roles không được bị xóa.
    c.form.controls.realm.setValue('INTERNAL');
    expect(c.form.controls.roles.value).toEqual(['NV_KINH_DOANH']);
    expect(c.form.controls.realm.value).toBe('INTERNAL');
    expect(c.roleOptions().map((o) => o.value)).toContain('NV_KINH_DOANH');
  });
});
