import '@angular/localize/init';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import { describe, expect, it, vi } from 'vitest';
import { PartnerDirectory } from '../../shared/partner-directory';
import { TRADE_API } from '../../trade/trade.api';
import { LOGISTICS_API } from '../logistics.api';
import { DocumentFormComponent } from './document-form.component';

const fail = (status: number) => throwError(() => new ApiProblemError({ code: `HTTP_${status}` }, status));

function setup() {
  const createDocument = vi.fn((_body: unknown, _key: string): Observable<unknown> => of({ id: 'd1' }));
  TestBed.configureTestingModule({
    providers: [
      { provide: LOGISTICS_API, useValue: { createDocument } },
      { provide: TRADE_API, useValue: {} },
      { provide: PartnerDirectory, useValue: { load: vi.fn(), name: () => '' } },
      { provide: AccessContextStore, useValue: { user: () => null } },
      { provide: Router, useValue: { navigate: vi.fn() } },
      { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new DocumentFormComponent());
  component.form.patchValue({ orderId: 'o1', note: 'A' });
  return { component, createDocument, keys: () => createDocument.mock.calls.map((c) => c[1]) };
}

describe('DocumentFormComponent: Idempotency-Key khi tạo', () => {
  it('sau 422, gửi lại nội dung đã sửa bằng khóa mới', () => {
    const { component, createDocument, keys } = setup();
    createDocument.mockReturnValueOnce(fail(422));
    component.save();
    component.form.controls.note.setValue('B');
    component.save();
    expect(createDocument).toHaveBeenCalledTimes(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  it.each([0, 503])('sau lỗi %i, gửi lại nguyên nội dung bằng cùng khóa', (status) => {
    const { component, createDocument, keys } = setup();
    createDocument.mockReturnValueOnce(fail(status));
    component.save();
    component.save();
    expect(createDocument).toHaveBeenCalledTimes(2);
    expect(keys()[1]).toBe(keys()[0]);
  });
});
