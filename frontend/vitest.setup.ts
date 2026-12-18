import '@angular/compiler';
import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { afterEach } from 'vitest';

// Khởi tạo môi trường TestBed một lần cho mọi tệp kiểm thử (Angular 22 không còn platformBrowserDynamicTesting).
getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting(), {
  teardown: { destroyAfterEach: true },
});

// Vitest không bật globals, nên Angular không tự đặt lại TestBed giữa các test.
afterEach(() => getTestBed().resetTestingModule());
