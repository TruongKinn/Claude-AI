import { SimpleChange, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NzModalService } from 'ng-zorro-antd/modal';
import { of, throwError } from 'rxjs';
import { AccessContextStore, ApiProblemError } from 'shared-ui';
import { describe, expect, it, vi } from 'vitest';
import { PLATFORM_API } from '../../platform/platform.api';
import type { DocumentItem } from '../logistics.models';
import { DocumentAiCheckComponent } from './document-ai-check.component';

const DOC: DocumentItem = {
  id: 'd1', no: 'CT-1', type: 'COMMERCIAL_INVOICE', orderId: 'o1', status: 'SUBMITTED', currentVersion: 1,
  files: [{ id: 'f1', version: 1, scanStatus: 'CLEAN' }],
};

function setup(options: { enabled?: boolean; doc?: DocumentItem; run?: () => unknown } = {}) {
  const api = {
    getDocumentCheckStatus: vi.fn(() => of({ enabled: options.enabled ?? true })),
    listDocumentChecks: vi.fn(() => of([{ id: 'old' }])),
    runDocumentCheck: vi.fn(options.run ?? (() => of({ id: 'new' }))),
  };
  const confirm = vi.fn((_options: { nzContent: string; nzOnOk: () => void }) => undefined);
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_API, useValue: api },
      { provide: NzModalService, useValue: { confirm } },
      { provide: AccessContextStore, useValue: { user: () => ({ permissions: ['document:download'] }) } },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new DocumentAiCheckComponent());
  const doc = options.doc ?? DOC;
  Object.assign(component, { document: signal(doc) });
  const change = () => component.ngOnChanges({ document: new SimpleChange(undefined, doc, true) });
  change();
  return { component, api, confirm, change };
}

describe('DocumentAiCheckComponent', () => {
  it('tính năng tắt thì ẩn khối và không tải lịch sử', () => {
    const { component, api } = setup({ enabled: false });
    expect(component.enabled()).toBe(false);
    expect(api.listDocumentChecks).not.toHaveBeenCalled();
  });

  it('loại chứng từ khác thì không hỏi trạng thái', () => {
    expect(setup({ doc: { ...DOC, type: 'BILL_OF_LADING' } }).api.getDocumentCheckStatus).not.toHaveBeenCalled();
  });

  it('chỉ gửi tệp sau khi người dùng xác nhận chia sẻ ra ngoài', () => {
    const { component, api, confirm } = setup();
    component.confirmRun();
    expect(api.runDocumentCheck).not.toHaveBeenCalled();
    expect(confirm.mock.calls[0]![0].nzContent).toContain('bên ngoài');
    confirm.mock.calls[0]![0].nzOnOk();
    expect(api.runDocumentCheck).toHaveBeenCalledWith('d1');
    expect(component.selected()?.id).toBe('new');
    expect(component.checks().map((c) => c.id)).toEqual(['new', 'old']);
  });

  it('lỗi 503 thì báo và giữ kết quả cũ', () => {
    const { component } = setup({ run: () => throwError(() => new ApiProblemError({ code: 'X' }, 503)) });
    component.run();
    expect(component.running()).toBe(false);
    expect(component.error()).toContain('Dịch vụ AI');
    expect(component.selected()?.id).toBe('old');
  });

  it('trang cha tải lại cùng chứng từ thì không hỏi lại', () => {
    const { api, change } = setup();
    change();
    expect(api.getDocumentCheckStatus).toHaveBeenCalledOnce();
  });
});
