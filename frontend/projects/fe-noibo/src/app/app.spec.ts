import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_CONFIG } from 'shared-ui';
import { App } from './app';
import { buildNoiboAuthConfig } from './auth/noibo-auth.config';
import { FixtureMasterDataApi } from './master-data/fixture-master-data.api';
import { MASTER_DATA_API } from './master-data/master-data.api';

describe('App', () => {
  it('should create the app', async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AUTH_CONFIG, useValue: buildNoiboAuthConfig(document, window.location.origin) },
        { provide: MASTER_DATA_API, useClass: FixtureMasterDataApi },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
