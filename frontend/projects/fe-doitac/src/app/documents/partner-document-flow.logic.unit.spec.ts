import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defer, of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { LogisticsService } from 'api-client';
import { ApiProblemError } from 'shared-ui';
import type { PartnerDocument, PartnerDocumentBody, PartnerDocumentFile } from '../partner-api/partner.api';
import { PartnerDocumentFlow } from './partner-document-flow.logic';

const S = LogisticsService.DocumentStatus;
const DRAFT: PartnerDocumentBody = { type: 'PACKING_LIST', orderId: 'o1' };
const file = (name = 'a.pdf') => new File(['nội dung'], name, { type: 'application/pdf' });
const problem = (status: number, code = `HTTP_${status}`) => new ApiProblemError({ code }, status);

/** Backend giả: `failures` là lỗi trả về lần lượt; `lost` nghĩa là đã xử lý xong nhưng trả lời bị mất. */
class FakeBackend {
  docs = new Map<string, PartnerDocument>();
  scanResult = 'CLEAN';
  /** Số lần đọc trước khi tệp quét xong. */
  scansAfterReads = 1;
  private reads = 0;
  failures: Record<'create' | 'upload' | 'submit' | 'get', (unknown | 'lost')[]> = { create: [], upload: [], submit: [], get: [] };
  keys = { create: [] as string[], submit: [] as string[] };
  private readonly replies = new Map<string, PartnerDocument>();

  private reply<T>(name: keyof FakeBackend['failures'], act: () => T): Observable<T> {
    return defer(() => {
      const failure = this.failures[name].shift();
      if (failure !== undefined && failure !== 'lost') {
        return throwError(() => failure);
      }
      const value = act();
      return failure === 'lost' ? throwError(() => problem(0, 'NETWORK_ERROR')) : of(value);
    });
  }

  private once(key: string, act: () => PartnerDocument): PartnerDocument {
    const saved = this.replies.get(key) ?? act();
    this.replies.set(key, saved);
    return saved;
  }

  createDocument = vi.fn((body: PartnerDocumentBody, key: string) => {
    this.keys.create.push(key);
    return this.reply('create', () =>
      this.once(key, () => {
        const id = `d${this.docs.size + 1}`;
        const doc: PartnerDocument = {
          id,
          no: `CT-${id}`,
          type: body.type as LogisticsService.DocumentType,
          orderId: body.orderId,
          status: S.Draft,
          source: 'PARTNER',
          currentVersion: 1,
          files: [],
          version: 0,
        };
        this.docs.set(id, doc);
        return doc;
      }),
    );
  });

  uploadDocumentFile = vi.fn((id: string, upload: File) =>
    this.reply('upload', () => {
      const doc = this.docs.get(id)!;
      const added: PartnerDocumentFile = {
        id: `f${(doc.files ?? []).length + 1}`,
        version: doc.status === S.Rejected ? 2 : 1,
        fileName: upload.name,
        sizeBytes: upload.size,
        scanStatus: 'PENDING',
      };
      this.docs.set(id, { ...doc, files: [...(doc.files ?? []), added] });
      this.reads = 0;
      return added;
    }),
  );

  getDocument = vi.fn((id: string) =>
    this.reply('get', () => {
      let doc = this.docs.get(id)!;
      if (++this.reads >= this.scansAfterReads) {
        doc = { ...doc, files: doc.files?.map((f) => (f.scanStatus === 'PENDING' ? { ...f, scanStatus: this.scanResult } : f)) };
        this.docs.set(id, doc);
      }
      return doc;
    }),
  );

  submitDocument = vi.fn((id: string, version: number, key: string) => {
    this.keys.submit.push(key);
    return this.reply('submit', () =>
      this.once(key, () => {
        const doc = { ...this.docs.get(id)!, status: S.Submitted, version: version + 1 };
        this.docs.set(id, doc);
        return doc;
      }),
    );
  });
}

describe('PartnerDocumentFlow', () => {
  let backend: FakeBackend;
  let flow: PartnerDocumentFlow;
  let waits: number;

  beforeEach(() => {
    backend = new FakeBackend();
    waits = 0;
    let n = 0;
    flow = new PartnerDocumentFlow(backend, {
      newKey: () => `key-${++n}`,
      wait: () => {
        waits++;
        return Promise.resolve();
      },
      maxPolls: 5,
    });
  });

  it('tạo, tải tệp, chờ quét rồi nộp với phiên bản vừa đọc', async () => {
    backend.scansAfterReads = 3;
    await flow.run(DRAFT, file());
    expect(flow.phase()).toBe('done');
    expect(flow.document()?.status).toBe(S.Submitted);
    expect(waits).toBe(2);
    expect(backend.submitDocument).toHaveBeenCalledWith('d1', 0, expect.any(String));
  });

  it('trả lời tạo bị mất: thử lại cùng khóa, không sinh chứng từ thứ hai', async () => {
    backend.failures.create = ['lost'];
    const f = file();
    await flow.run(DRAFT, f);
    expect(flow.phase()).toBe('idle');
    expect(flow.issue()).toMatchObject({ step: 'create', kind: 'network' });

    await flow.run(DRAFT, f);
    expect(flow.phase()).toBe('done');
    expect(backend.keys.create).toEqual(['key-1', 'key-1']);
    expect(backend.docs.size).toBe(1);
  });

  it('tạo bị từ chối 422: sửa rồi gửi lại bằng khóa mới', async () => {
    backend.failures.create = [new ApiProblemError({ code: 'VALIDATION_ERROR', errors: [{ field: 'orderId', message: '' }] }, 422)];
    await flow.run(DRAFT, file());
    expect(flow.issue()).toEqual({ step: 'create', kind: 'invalid', fields: ['orderId'] });
    await flow.run({ ...DRAFT, orderId: 'o2' }, file());
    expect(backend.keys.create).toEqual(['key-1', 'key-2']);
    expect(flow.phase()).toBe('done');
  });

  it('tải tệp lỗi: giữ chứng từ nháp, thử lại chỉ tải tệp', async () => {
    backend.failures.upload = [problem(415)];
    await flow.run(DRAFT, file());
    expect(flow.issue()).toMatchObject({ step: 'upload', kind: 'fileType' });
    expect(flow.document()?.id).toBe('d1');

    await flow.run(DRAFT, file('b.pdf'));
    expect(flow.phase()).toBe('done');
    expect(backend.createDocument).toHaveBeenCalledTimes(1);
  });

  it('trả lời tải tệp bị mất: thấy tệp đã tới thì không tải lần nữa', async () => {
    backend.failures.upload = ['lost'];
    const f = file();
    await flow.run(DRAFT, f);
    await flow.run(DRAFT, f);
    expect(flow.phase()).toBe('done');
    expect(backend.uploadDocumentFile).toHaveBeenCalledTimes(1);
    expect(flow.document()?.files).toHaveLength(1);
  });

  it('mất mạng trước khi tệp tới server: tải lại', async () => {
    backend.failures.upload = [problem(0, 'NETWORK_ERROR')];
    const f = file();
    await flow.run(DRAFT, f);
    await flow.run(DRAFT, f);
    expect(flow.phase()).toBe('done');
    expect(backend.uploadDocumentFile).toHaveBeenCalledTimes(2);
  });

  it('nộp lỗi 503: thử lại chỉ nộp, cùng khóa, không tạo hay tải lại', async () => {
    backend.failures.submit = [problem(503)];
    const f = file();
    await flow.run(DRAFT, f);
    expect(flow.issue()).toMatchObject({ step: 'submit', kind: 'unknown' });
    await flow.run(DRAFT, f);
    expect(flow.phase()).toBe('done');
    expect(backend.createDocument).toHaveBeenCalledTimes(1);
    expect(backend.uploadDocumentFile).toHaveBeenCalledTimes(1);
    expect(new Set(backend.keys.submit).size).toBe(1);
    expect(backend.keys.submit).toHaveLength(2);
  });

  it('trả lời nộp bị mất: đọc lại thấy đã nộp thì coi là xong', async () => {
    backend.failures.submit = ['lost'];
    await flow.run(DRAFT, file());
    expect(flow.phase()).toBe('idle');
    await flow.run(DRAFT, null);
    expect(flow.phase()).toBe('done');
    expect(backend.submitDocument).toHaveBeenCalledTimes(1);
  });

  it('nộp gặp 409: tải lại chứng từ và báo, lần sau dùng khóa mới', async () => {
    backend.failures.submit = [problem(409, 'VERSION_CONFLICT')];
    await flow.run(DRAFT, file());
    expect(flow.issue()).toMatchObject({ step: 'submit', kind: 'conflict' });
    const reads = backend.getDocument.mock.calls.length;
    expect(reads).toBe(2);
    await flow.run(DRAFT, null);
    expect(new Set(backend.keys.submit).size).toBe(2);
  });

  it('tệp nhiễm mã độc: không nộp; làm chứng từ mới thì tạo bằng khóa mới', async () => {
    backend.scanResult = 'INFECTED';
    await flow.run(DRAFT, file());
    expect(flow.issue()).toMatchObject({ step: 'scan', kind: 'blocked' });
    expect(backend.submitDocument).not.toHaveBeenCalled();

    backend.scanResult = 'CLEAN';
    flow.restart();
    await flow.run(DRAFT, file('sach.pdf'));
    expect(flow.phase()).toBe('done');
    expect(new Set(backend.keys.create).size).toBe(2);
  });

  it('quét quá lâu: dừng chờ, chạy lại thì tiếp tục chờ chứ không tải lại tệp', async () => {
    backend.scansAfterReads = 7;
    const f = file();
    await flow.run(DRAFT, f);
    expect(flow.issue()).toMatchObject({ step: 'scan', kind: 'scanSlow' });
    await flow.run(DRAFT, f);
    expect(flow.phase()).toBe('done');
    expect(backend.uploadDocumentFile).toHaveBeenCalledTimes(1);
  });

  it('làm tiếp chứng từ bị từ chối: cần tệp mới, rồi nộp lại', async () => {
    await flow.run(DRAFT, file());
    backend.docs.set('d1', { ...backend.docs.get('d1')!, status: S.Rejected, version: 5 });

    const again = new PartnerDocumentFlow(backend, { wait: () => Promise.resolve() });
    await again.load('d1');
    await again.run(null, null);
    expect(again.issue()).toMatchObject({ kind: 'needsFile' });
    await again.run(null, file('sua.pdf'));
    expect(again.phase()).toBe('done');
    expect(backend.submitDocument).toHaveBeenLastCalledWith('d1', 5, expect.any(String));
  });

  it('đóng màn hình giữa chừng thì không tự nộp', async () => {
    const running = flow.run(DRAFT, file());
    flow.stop();
    await running;
    expect(backend.submitDocument).not.toHaveBeenCalled();
    expect(flow.phase()).toBe('idle');
  });
});
