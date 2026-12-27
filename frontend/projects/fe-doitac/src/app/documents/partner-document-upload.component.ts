import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { EMPTY, expand, reduce } from 'rxjs';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { documentTypeLabel, formatBytes, scanDetailLabel, scanStatusTone } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerDocumentBody, PartnerDocumentType, PartnerOrder } from '../partner-api/partner.api';
import { PartnerDocumentFlow, flowIssueMessage, flowPhaseMessage } from './partner-document-flow.logic';
import {
  DOCUMENT_NOTE_MAX,
  FILE_ACCEPT,
  PARTNER_DOCUMENT_TYPES,
  acceptsDocuments,
  canContinueDocument,
  checkFile,
  filesToSubmit,
  submissionState,
} from './partner-document.logic';
import type { FileProblem } from './partner-document.logic';

const PAGE = 100;

/**
 * Nộp chứng từ của đối tác, mở trong modal đè lên danh sách.
 * - /documents/new: chọn đơn, loại, ghi chú và tệp rồi chạy cả luồng.
 * - /documents/:id/upload: làm tiếp chứng từ nháp hoặc bị từ chối do phía đối tác tạo.
 * Trình tự và cách phục hồi khi lỗi giữa chừng nằm ở PartnerDocumentFlow.
 */
@Component({
  selector: 'xnk-partner-document-upload',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, FormsModule, RouterLink, NzButtonModule, NzSelectModule],
  styles: `
    :host { display: grid; gap: 14px; }
    p { margin: 0; }
    .field { display: grid; gap: 4px; }
    .field > label, .field > .label { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    textarea {
      width: 100%; padding: 8px 10px; border: 1px solid var(--xnk-rule); border-radius: 6px;
      background: var(--xnk-paper); color: var(--xnk-text); font: inherit; resize: vertical;
    }
    .muted { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    .error { color: var(--xnk-status-rejected-fg, #b42318); }
    .reason { padding: 10px 12px; border-radius: 6px; background: var(--xnk-status-rejected-bg); color: var(--xnk-status-rejected-fg); overflow-wrap: anywhere; }
    .facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 24px; margin: 0; }
    .facts dt { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    .facts dd { margin: 0; font-weight: 500; overflow-wrap: anywhere; }
    .files { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
    .files li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; overflow-wrap: anywhere; }
    .bar { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  `,
  template: `
    @if (phase() === 'done') {
      <p role="status">{{ i18n.t('Đã nộp chứng từ {no}. Chúng tôi sẽ duyệt và cập nhật kết quả tại danh sách chứng từ.', { no: doc()?.no ?? '' }) }}</p>
      <div class="bar"><a nz-button nzType="primary" routerLink="/documents">{{ i18n.t('Về danh sách chứng từ') }}</a></div>
    } @else if (loading()) {
      <p class="muted">{{ i18n.t('Đang tải chứng từ…') }}</p>
    } @else {
      @if (doc(); as d) {
        @if (d.status === 'REJECTED' && d.rejectReason) {
          <p class="reason"><strong>{{ i18n.t('Lý do từ chối:') }}</strong> {{ d.rejectReason }}</p>
        }
        <dl class="facts">
          <div><dt>{{ i18n.t('Số chứng từ') }}</dt><dd>{{ d.no }}</dd></div>
          <div><dt>{{ i18n.t('Loại') }}</dt><dd>{{ typeLabel(d.type) }}</dd></div>
          <div><dt>{{ i18n.t('Đơn hàng') }}</dt><dd>{{ orderNo(d.orderId) }}</dd></div>
          @if (d.note) {
            <div><dt>{{ i18n.t('Ghi chú') }}</dt><dd>{{ d.note }}</dd></div>
          }
        </dl>
        @if (files().length > 0) {
          <div class="field">
            <span class="label">{{ i18n.t('Tệp cho lần nộp này') }}</span>
            <ul class="files">
              @for (f of files(); track f.id) {
                <li>
                  <span>{{ f.fileName }}</span>
                  <span class="muted">{{ size(f.sizeBytes) }}</span>
                  <span class="xnk-status" [ngClass]="'xnk-status--' + scanTone(f.scanStatus)">{{ i18n.t(scanLabel(f.scanStatus)) }}</span>
                </li>
              }
            </ul>
          </div>
        }
      } @else if (!id() || restarted()) {
        <div class="field">
          <span class="label" id="upload-order">{{ i18n.t('Đơn hàng nhận chứng từ') }}</span>
          <nz-select
            aria-labelledby="upload-order"
            nzShowSearch
            [nzPlaceHolder]="i18n.t('Chọn đơn hàng')"
            [nzOptions]="orderOptions()"
            [nzLoading]="ordersLoading()"
            [nzDisabled]="busy()"
            [ngModel]="orderId()"
            (ngModelChange)="orderId.set($event)"
          />
          @if (ordersFailed()) {
            <p class="error" role="alert">{{ i18n.t('Không tải được danh sách đơn hàng. Hãy đóng cửa sổ này rồi mở lại.') }}</p>
          } @else if (!ordersLoading() && orderOptions().length === 0) {
            <p class="muted">{{ i18n.t('Không có đơn hàng nào đang nhận chứng từ.') }}</p>
          }
        </div>
        <div class="field">
          <span class="label" id="upload-type">{{ i18n.t('Loại chứng từ') }}</span>
          <nz-select
            aria-labelledby="upload-type"
            [nzPlaceHolder]="i18n.t('Chọn loại chứng từ')"
            [nzOptions]="typeOptions()"
            [nzDisabled]="busy()"
            [ngModel]="type()"
            (ngModelChange)="type.set($event)"
          />
        </div>
        <div class="field">
          <label for="upload-note">{{ i18n.t('Ghi chú (không bắt buộc)') }}</label>
          <textarea id="upload-note" rows="2" [maxlength]="noteMax" [disabled]="busy()" [ngModel]="note()" (ngModelChange)="note.set($event)"></textarea>
        </div>
      }

      @if (canPickFile()) {
        <div class="field">
          <label for="upload-file">{{ i18n.t('Chọn tệp') }}</label>
          <input #fileInput id="upload-file" type="file" [accept]="accept" [disabled]="busy()" (change)="pick(fileInput.files)" aria-describedby="upload-file-help" />
          <span id="upload-file-help" class="muted">
            {{ i18n.t('PDF, XLSX, PNG hoặc JPEG, tối đa 20 MB.') }}
            @if (files().length > 0 && !busy()) {
              {{ i18n.t('Các tệp trên sẽ được nộp cùng nhau. Bạn có thể thêm tệp khác.') }}
            }
          </span>
          @if (fileProblem(); as problem) {
            <p class="error" role="alert">{{ i18n.t(fileProblemMessage(problem)) }}</p>
          }
        </div>
      }

      @if (busy()) {
        <p role="status">{{ i18n.t(phaseMessage(phase())) }}</p>
      }
      @if (issue(); as i) {
        <p class="error" role="alert">{{ i18n.t(issueMessage(i)) }}</p>
      }
      @if (doc(); as d) {
        @if (!canContinue()) {
          <p class="muted">{{ i18n.t('Chứng từ này không thể tải tệp hoặc nộp lúc này.') }}</p>
        } @else if (d.status === 'DRAFT' && !blocked()) {
          <p class="muted">{{ i18n.t('Đã lưu nháp chứng từ {no}. Nếu đóng cửa sổ này, bạn có thể làm tiếp từ danh sách chứng từ.', { no: d.no }) }}</p>
        }
      }

      <div class="bar">
        <a nz-button nzType="default" routerLink="/documents">{{ i18n.t('Về danh sách chứng từ') }}</a>
        @if (blocked() && canContinue()) {
          <button nz-button nzType="primary" type="button" (click)="restart()">{{ i18n.t('Tạo chứng từ mới') }}</button>
        } @else if (canRun()) {
          <button nz-button nzType="primary" type="button" [nzLoading]="busy()" [disabled]="busy() || !ready()" (click)="run()">{{ i18n.t(runLabel()) }}</button>
        } @else if (id() && !doc() && issue()) {
          <button nz-button nzType="primary" type="button" (click)="open(id()!)">{{ i18n.t('Thử lại') }}</button>
        }
      </div>
    }
  `,
})
export class PartnerDocumentUploadComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PARTNER_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly flow = new PartnerDocumentFlow(this.api);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  /** Có khi làm tiếp một chứng từ (route /documents/:id/upload). */
  readonly id = input<string>();

  readonly doc = this.flow.document.asReadonly();
  readonly phase = this.flow.phase.asReadonly();
  readonly issue = this.flow.issue.asReadonly();
  readonly busy = this.flow.busy;

  readonly loading = signal(false);
  readonly restarted = signal(false);
  readonly orders = signal<PartnerOrder[]>([]);
  readonly ordersLoading = signal(true);
  readonly ordersFailed = signal(false);
  readonly orderId = signal<string | null>(null);
  readonly type = signal<PartnerDocumentType | null>(null);
  readonly note = signal('');
  readonly file = signal<File | null>(null);
  readonly fileProblem = signal<FileProblem | null>(null);

  readonly noteMax = DOCUMENT_NOTE_MAX;
  readonly accept = FILE_ACCEPT;
  readonly orderOptions = computed(() => this.orders().filter(acceptsDocuments).map((o) => ({ label: o.no, value: o.id })));
  readonly typeOptions = computed(() => PARTNER_DOCUMENT_TYPES.map((t) => ({ label: this.typeLabel(t), value: t })));

  readonly files = computed(() => {
    const d = this.doc();
    return d ? filesToSubmit(d) : [];
  });
  readonly submission = computed(() => {
    const d = this.doc();
    return d ? submissionState(d) : 'needsFile';
  });
  readonly blocked = computed(() => this.doc() !== null && this.submission() === 'blocked');
  readonly canContinue = computed(() => {
    const d = this.doc();
    return !!d && canContinueDocument(d, this.access.user()?.permissions ?? []);
  });
  /** Màn hình tạo mới, hoặc chứng từ còn làm tiếp được. */
  readonly canRun = computed(() => (this.doc() ? this.canContinue() : !this.id() || this.restarted()));
  readonly canPickFile = computed(() => this.canRun() && !this.blocked());
  /** Đủ thông tin để bấm nút chính. */
  readonly ready = computed(() => {
    const hasFile = this.file() !== null || this.submission() !== 'needsFile';
    return this.doc() ? hasFile : hasFile && !!this.orderId() && !!this.type();
  });
  readonly runLabel = computed(() => {
    if (this.issue() && this.ready()) {
      return 'Thử lại';
    }
    if (this.file() || this.submission() === 'needsFile') {
      return 'Tải lên và nộp';
    }
    return this.submission() === 'scanning' ? 'Chờ quét xong rồi nộp' : 'Nộp';
  });

  readonly typeLabel = documentTypeLabel;
  readonly scanLabel = scanDetailLabel;
  readonly scanTone = scanStatusTone;
  readonly size = formatBytes;
  readonly issueMessage = flowIssueMessage;
  readonly phaseMessage = flowPhaseMessage;
  readonly orderNo = (id: string) => this.orders().find((o) => o.id === id)?.no ?? '—';

  constructor() {
    this.destroyRef.onDestroy(() => this.flow.stop());
  }

  ngOnInit(): void {
    this.loadOrders();
    const id = this.id();
    if (id) {
      void this.open(id);
    }
  }

  async open(id: string): Promise<void> {
    this.loading.set(true);
    await this.flow.load(id);
    this.loading.set(false);
  }

  pick(files: FileList | null): void {
    const file = files?.[0] ?? null;
    const problem = file ? checkFile(file) : null;
    this.fileProblem.set(problem);
    this.file.set(problem ? null : file);
  }

  async run(): Promise<void> {
    if (!this.ready()) {
      return;
    }
    await this.flow.run(this.draft(), this.file());
  }

  /** Tệp cũ bị chặn: làm chứng từ mới, giữ lại đơn, loại và ghi chú đã chọn. */
  restart(): void {
    const d = this.doc();
    if (d) {
      this.orderId.set(d.orderId);
      this.type.set(PARTNER_DOCUMENT_TYPES.find((t) => t === d.type) ?? null);
      this.note.set(d.note ?? '');
    }
    this.file.set(null);
    this.fileProblem.set(null);
    const el = this.fileInput()?.nativeElement;
    if (el) {
      el.value = '';
    }
    this.restarted.set(true);
    this.flow.restart();
  }

  fileProblemMessage(problem: FileProblem): string {
    switch (problem) {
      case 'empty':
        return 'Tệp này rỗng. Hãy chọn tệp khác.';
      case 'tooLarge':
        return 'Tệp lớn hơn 20 MB. Hãy chọn tệp nhỏ hơn.';
      default:
        return 'Chỉ nhận tệp PDF, XLSX, PNG hoặc JPEG.';
    }
  }

  private draft(): PartnerDocumentBody | null {
    const orderId = this.orderId();
    const type = this.type();
    if (!orderId || !type) {
      return null;
    }
    const note = this.note().trim();
    return note ? { orderId, type, note } : { orderId, type };
  }

  private loadOrders(): void {
    const partnerId = this.access.user()?.partnerId ?? null;
    this.api
      .listOrders({ limit: PAGE })
      .pipe(
        expand((page) => (page.nextCursor ? this.api.listOrders({ limit: PAGE, cursor: page.nextCursor }) : EMPTY)),
        reduce<{ items: PartnerOrder[] }, PartnerOrder[]>((all, page) => [...all, ...page.items], []),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (all) => {
          this.orders.set(all.filter((o) => isOwnedByPartner(o.partnerId, partnerId)));
          this.ordersLoading.set(false);
        },
        error: () => {
          this.ordersFailed.set(true);
          this.ordersLoading.set(false);
        },
      });
  }
}
