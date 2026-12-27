import { computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { IdempotentAction, isUncertain } from 'shared-ui';
import { invalidFields, partnerErrorKind, partnerErrorMessage } from '../partner-api/partner-error.logic';
import type { PartnerErrorKind } from '../partner-api/partner-error.logic';
import type { PartnerDocument, PartnerDocumentBody, PartnerPortalApi } from '../partner-api/partner.api';
import { filesToSubmit, isEditable, submissionState } from './partner-document.logic';

export type FlowPhase = 'idle' | 'creating' | 'uploading' | 'scanning' | 'submitting' | 'done';
export type FlowStep = 'load' | 'create' | 'upload' | 'scan' | 'submit';

export interface FlowIssue {
  step: FlowStep;
  kind: PartnerErrorKind | 'needsFile' | 'blocked' | 'scanSlow';
  fields: readonly string[];
}

export interface FlowOptions {
  newKey?: () => string;
  wait?: (ms: number) => Promise<void>;
  pollMs?: number;
  maxPolls?: number;
}

type FlowApi = Pick<PartnerPortalApi, 'getDocument' | 'createDocument' | 'uploadDocumentFile' | 'submitDocument'>;

/** Backend quét 5 giây một lượt; chờ tối đa khoảng 2 phút rồi để người dùng quay lại sau. */
const POLL_MS = 3000;
const MAX_POLLS = 40;

/**
 * Luồng nộp chứng từ của đối tác: tạo nháp, tải tệp, chờ quét mã độc, nộp.
 * Bước nào xong thì không làm lại: gọi run() lần nữa sẽ đi tiếp từ chỗ dở.
 * - Đã có chứng từ thì không bao giờ tạo cái thứ hai.
 * - Tải tệp không rõ kết quả (mất mạng): đọc lại chứng từ xem tệp đã tới chưa rồi mới tải lại.
 * - Nộp không rõ kết quả: đọc lại chứng từ, đã nộp rồi thì coi là xong.
 */
export class PartnerDocumentFlow {
  readonly document = signal<PartnerDocument | null>(null);
  readonly phase = signal<FlowPhase>('idle');
  readonly issue = signal<FlowIssue | null>(null);
  readonly busy = computed(() => this.phase() !== 'idle' && this.phase() !== 'done');

  private readonly createAction: IdempotentAction;
  private readonly submitAction: IdempotentAction;
  private readonly wait: (ms: number) => Promise<void>;
  private readonly pollMs: number;
  private readonly maxPolls: number;

  private uploadedFile: File | null = null;
  /** Lần tải chưa rõ kết quả, kèm các tệp đã có trước đó. */
  private uncertainUpload: { file: File; knownIds: ReadonlySet<string> } | null = null;
  private stopped = false;

  constructor(
    private readonly api: FlowApi,
    options: FlowOptions = {},
  ) {
    this.createAction = new IdempotentAction(options.newKey);
    this.submitAction = new IdempotentAction(options.newKey);
    this.wait = options.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.pollMs = options.pollMs ?? POLL_MS;
    this.maxPolls = options.maxPolls ?? MAX_POLLS;
  }

  /** Mở lại một chứng từ chưa nộp xong. */
  async load(id: string): Promise<void> {
    this.issue.set(null);
    await this.refresh(id, 'load');
  }

  /** Chạy tiếp tới khi nộp xong hoặc gặp lỗi. `file` là tệp đang chọn, null khi chỉ nộp tệp đã tải. */
  async run(draft: PartnerDocumentBody | null, file: File | null): Promise<void> {
    if (this.stopped || this.phase() !== 'idle') {
      return;
    }
    this.issue.set(null);
    try {
      if (!this.document() && !(draft && (await this.create(draft)))) {
        return;
      }
      if (file && file !== this.uploadedFile && !(await this.upload(file))) {
        return;
      }
      if (await this.scanned()) {
        await this.submit();
      }
    } finally {
      if (this.phase() !== 'done') {
        this.phase.set('idle');
      }
    }
  }

  /** Bỏ chứng từ hiện tại để làm chứng từ mới (khi tệp cũ bị chặn). */
  restart(): void {
    if (this.busy()) {
      return;
    }
    this.document.set(null);
    this.issue.set(null);
    this.uploadedFile = null;
    this.uncertainUpload = null;
    this.phase.set('idle');
  }

  /** Người dùng đóng màn hình: dừng lại sau bước đang chạy, chứng từ nháp vẫn còn trong danh sách. */
  stop(): void {
    this.stopped = true;
  }

  private async create(draft: PartnerDocumentBody): Promise<boolean> {
    this.phase.set('creating');
    try {
      const key = this.createAction.keyFor(JSON.stringify(draft));
      this.document.set(await firstValueFrom(this.api.createDocument(draft, key)));
      this.createAction.succeeded();
      return !this.stopped;
    } catch (err) {
      this.createAction.failed(err);
      this.fail('create', err);
      return false;
    }
  }

  private async upload(file: File): Promise<boolean> {
    this.phase.set('uploading');
    let doc = this.document()!;
    if (this.uncertainUpload?.file === file) {
      const fresh = await this.refresh(doc.id, 'upload');
      if (!fresh) {
        return false;
      }
      doc = fresh;
      const { knownIds } = this.uncertainUpload;
      const arrived = filesToSubmit(doc).some(
        (f) => !knownIds.has(f.id) && f.fileName === file.name.slice(-255) && f.sizeBytes === file.size,
      );
      if (arrived) {
        this.markUploaded(file);
        return !this.stopped;
      }
    }
    try {
      const uploaded = await firstValueFrom(this.api.uploadDocumentFile(doc.id, file));
      this.document.set({ ...doc, files: [...(doc.files ?? []), uploaded] });
      this.markUploaded(file);
      return !this.stopped;
    } catch (err) {
      this.uncertainUpload = isUncertain(err)
        ? { file, knownIds: new Set((doc.files ?? []).map((f) => f.id)) }
        : null;
      await this.failAndReload('upload', err);
      return false;
    }
  }

  private markUploaded(file: File): void {
    this.uploadedFile = file;
    this.uncertainUpload = null;
  }

  /** Chờ quét xong. true khi mọi tệp sạch và chứng từ còn nộp được. */
  private async scanned(): Promise<boolean> {
    this.phase.set('scanning');
    for (let attempt = 0; attempt < this.maxPolls; attempt++) {
      if (attempt > 0) {
        await this.wait(this.pollMs);
      }
      if (this.stopped) {
        return false;
      }
      const doc = await this.refresh(this.document()!.id, 'scan');
      if (!doc || this.stopped) {
        return false;
      }
      if (!isEditable(doc)) {
        // Lần nộp trước đã tới server dù trình duyệt không nhận được trả lời.
        this.phase.set('done');
        return false;
      }
      const state = submissionState(doc);
      if (state === 'ready') {
        return true;
      }
      if (state !== 'scanning') {
        this.issue.set({ step: 'scan', kind: state, fields: [] });
        return false;
      }
    }
    this.issue.set({ step: 'scan', kind: 'scanSlow', fields: [] });
    return false;
  }

  private async submit(): Promise<void> {
    this.phase.set('submitting');
    const doc = this.document()!;
    const version = doc.version ?? 0;
    try {
      const key = this.submitAction.keyFor(`${doc.id}:${version}`);
      this.document.set(await firstValueFrom(this.api.submitDocument(doc.id, version, key)));
      this.submitAction.succeeded();
      this.phase.set('done');
    } catch (err) {
      this.submitAction.failed(err);
      await this.failAndReload('submit', err);
    }
  }

  private async refresh(id: string, step: FlowStep): Promise<PartnerDocument | null> {
    try {
      const doc = await firstValueFrom(this.api.getDocument(id));
      this.document.set(doc);
      return doc;
    } catch (err) {
      this.fail(step, err);
      return null;
    }
  }

  /** 409: chứng từ đã đổi ở nơi khác, đọc lại để màn hình hiện đúng trạng thái. */
  private async failAndReload(step: FlowStep, err: unknown): Promise<void> {
    if (partnerErrorKind(err) === 'conflict') {
      await this.refresh(this.document()!.id, step);
    }
    this.fail(step, err);
  }

  private fail(step: FlowStep, err: unknown): void {
    this.issue.set({ step, kind: partnerErrorKind(err), fields: invalidFields(err) });
  }
}

/** Lời báo cho người dùng (khóa dịch). */
export function flowIssueMessage(issue: FlowIssue): string {
  switch (issue.kind) {
    case 'needsFile':
      return 'Hãy chọn tệp để tải lên.';
    case 'blocked':
      return 'Tệp bị chặn vì phát hiện mã độc. Chứng từ này không nộp được nữa; hãy tạo chứng từ mới với tệp sạch.';
    case 'scanSlow':
      return 'Việc quét mã độc lâu hơn bình thường. Tệp đã được lưu; bạn có thể đóng cửa sổ này và nộp sau từ danh sách chứng từ.';
    case 'invalid':
      if (issue.fields.includes('orderId')) {
        return 'Đơn hàng này không còn nhận chứng từ. Hãy chọn đơn khác.';
      }
      return issue.step === 'submit'
        ? 'Chưa nộp được: cần ít nhất một tệp và mọi tệp phải đã quét sạch.'
        : partnerErrorMessage(issue.kind);
    case 'notFound':
      return issue.step === 'create'
        ? 'Không tìm thấy đơn hàng này. Hãy chọn đơn khác.'
        : partnerErrorMessage(issue.kind);
    default:
      return partnerErrorMessage(issue.kind);
  }
}

export function flowPhaseMessage(phase: FlowPhase): string {
  switch (phase) {
    case 'creating':
      return 'Đang tạo chứng từ…';
    case 'uploading':
      return 'Đang tải tệp lên…';
    case 'scanning':
      return 'Đang quét mã độc. Thường mất vài giây…';
    case 'submitting':
      return 'Đang nộp chứng từ…';
    default:
      return '';
  }
}
