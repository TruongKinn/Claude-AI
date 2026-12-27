import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { NzModalService } from 'ng-zorro-antd/modal';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { PartnerDirectory } from '../../shared/partner-directory';
import { LOGISTICS_API } from '../logistics.api';
import { DocumentListComponent, toDocumentQuery } from './document-list.component';

function setup(queryParams: Record<string, string> = {}) {
  const listDocuments = vi.fn((_query: Record<string, unknown>) =>
    of({ items: [], nextCursor: null }),
  );
  TestBed.configureTestingModule({
    providers: [
      { provide: LOGISTICS_API, useValue: { listDocuments } },
      { provide: MASTER_DATA_API, useValue: { listBranches: () => of({ items: [], nextCursor: null }) } },
      { provide: PartnerDirectory, useValue: { load: vi.fn(), name: () => '' } },
      { provide: NzModalService, useValue: { create: vi.fn() } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
      },
    ],
  });
  const component = TestBed.runInInjectionContext(() => new DocumentListComponent());
  component.ngOnInit();
  const lastQuery = () => listDocuments.mock.calls.at(-1)![0];
  return { component, listDocuments, lastQuery };
}

describe('DocumentListComponent', () => {
  it('mặc định không lọc', () => {
    const { lastQuery } = setup();
    expect(lastQuery()['status']).toBeUndefined();
    expect(lastQuery()['type']).toBeUndefined();
  });

  it('đổi bộ lọc thì tải lại với trạng thái và loại đã chọn', () => {
    const { component, listDocuments, lastQuery } = setup();
    const before = listDocuments.mock.calls.length;
    component.onFilters({ status: 'SUBMITTED', type: 'PACKING_LIST' });
    expect(listDocuments.mock.calls.length).toBe(before + 1);
    expect(lastQuery()['status']).toBe('SUBMITTED');
    expect(lastQuery()['type']).toBe('PACKING_LIST');
  });

  it('bỏ chọn loại và trạng thái thì hết lọc', () => {
    const { component, lastQuery } = setup({ status: 'DRAFT' });
    component.onFilters({});
    expect(lastQuery()['status']).toBeUndefined();
    expect(lastQuery()['type']).toBeUndefined();
  });

  it('trạng thái trên đường dẫn được chọn sẵn', () => {
    expect(setup({ status: 'SUBMITTED' }).lastQuery()['status']).toBe('SUBMITTED');
  });

  it('giá trị lạ trên đường dẫn bị bỏ', () => {
    expect(setup({ status: 'XYZ' }).lastQuery()['status']).toBeUndefined();
  });

  it('toDocumentQuery bỏ giá trị không thuộc danh sách', () => {
    expect(toDocumentQuery({ status: 'NOPE', type: 'NOPE' })).toEqual({
      status: undefined,
      type: undefined,
    });
  });
});
