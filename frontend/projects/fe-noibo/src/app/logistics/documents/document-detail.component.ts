import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { Router, RouterLink } from '@angular/router';
import { NzModalRef, NZ_MODAL_DATA } from 'ng-zorro-antd/modal';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import {
  AccessContextStore,
  StatusEvent,
  StatusTimelineComponent,
  TopbarComponent,
  xnkT,
  XnkI18n,
} from 'shared-ui';
import { NzMessageService } from 'ng-zorro-antd/message';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { LOGISTICS_API } from '../logistics.api';
import type {
  DocumentFileItem,
  DocumentItem,
  DocumentStatus,
  StatusHistoryItem,
} from '../logistics.models';
import {
  documentActions,
  filesToShow,
  filesToSubmit,
  formatFileSize,
  isPartnerDocument,
  scanSummary,
} from './document.logic';
import { DocumentAiCheckComponent } from './document-ai-check.component';
import { DocumentApprovalComponent } from './document-approval.component';
import {
  documentStatusLabel,
  documentStatusTone,
  documentTypeLabel,
  logisticsErrorMessage,
  scanStatusLabel,
  scanStatusTone,
  type LogisticsTone,
} from '../logistics-labels';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

/** Dữ liệu truyền vào khi mở chi tiết trong popup (danh sách chứng từ). */
export interface DocumentDetailModalData {
  id: string;
}

/**
 * Chi tiết chứng từ. Dùng hai cách:
 * - Trong popup (mở từ danh sách, id lấy từ NZ_MODAL_DATA): header, bước tiến trình, footer hành động.
 * - Trang riêng (/documents/:id, id lấy từ route): có topbar như trước.
 * Dòng thời gian lấy từ lịch sử trạng thái (FR-013).
 * Nút nộp hiện khi mọi tệp của phiên bản hiện tại đã CLEAN; khối duyệt nằm ở document-approval.
 */
@Component({
  selector: 'xnk-document-detail-page',
  imports: [
    NzTableModule,
    NzButtonModule,
    NzStepsModule,
    RouterLink,
    TopbarComponent,
    StatusTimelineComponent,
    DocumentAiCheckComponent,
    DocumentApprovalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    LIST_PAGE_STYLES,
    `
      .modal-head {
        padding-bottom: var(--xnk-space-4);
      }
      .modal-head__no {
        font-family: var(--xnk-font-mono);
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin-bottom: 4px;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
      }
      .title-row h2 {
        margin: 0;
        font-size: var(--xnk-text-lg);
        font-weight: 700;
      }
      .steps {
        margin-bottom: var(--xnk-space-4);
        padding: var(--xnk-space-3) var(--xnk-space-2);
        background: var(--xnk-surface-muted);
        border-radius: 10px;
      }
      .modal-foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
        margin: var(--xnk-space-4) calc(var(--xnk-space-6) * -1) calc(var(--xnk-space-4) * -1);
        padding: var(--xnk-space-4) var(--xnk-space-6);
        border-top: 1px solid var(--xnk-rule);
        background: var(--xnk-rule-soft);
      }
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
        gap: var(--xnk-space-4);
        max-width: 1080px;
        margin-bottom: var(--xnk-space-4);
      }
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
      }
      .card__title {
        margin: 0 0 var(--xnk-space-3);
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--xnk-space-2) var(--xnk-space-4);
        margin: 0;
      }
      dt {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      dd {
        margin: 0;
      }
      .notice {
        max-width: 1080px;
        border: 1px solid var(--xnk-status-rejected-fg);
        background: var(--xnk-status-rejected-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .notice--info {
        border-color: var(--xnk-rule);
        background: var(--xnk-selected);
      }
      .bar {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      .stack {
        display: flex;
        flex-direction: column;
        gap: var(--xnk-space-4);
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
      /* Bảng tệp: cuộn ngang trong card nếu hẹp; tên tệp xuống dòng, cột quét và tải không bị cắt. */
      .files-wrap {
        overflow-x: auto;
      }
      .files {
        width: 100%;
        border-collapse: collapse;
        table-layout: auto;
      }
      .files th,
      .files td {
        padding: var(--xnk-space-2) var(--xnk-space-3) var(--xnk-space-2) 0;
        text-align: left;
        vertical-align: middle;
      }
      .files th:last-child,
      .files td:last-child {
        padding-right: 0;
      }
      .files td:first-child {
        overflow-wrap: anywhere;
        min-width: 140px;
      }
      .files .nowrap {
        white-space: nowrap;
      }
      .timeline-empty {
        margin: 0 0 var(--xnk-space-3);
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      .timeline-status {
        margin: 0;
        font-size: var(--xnk-text-sm);
      }
      @media (max-width: 900px) {
        .layout {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
  template: `
    @if (!inModal) {
      <xnk-topbar
        [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Chứng từ'), doc()?.no ?? '…']"
        [status]="statusInfo()"
      >
        <div xnkActions class="bar">
          @if (actions().canEdit) {
            <a
              nz-button
              nzType="default"
              [routerLink]="['/documents', resolvedId(), 'edit']"
              i18n
              >{{ i18n.t('Sửa và tải tệp') }}</a
            >
          }
          @if (actions().canSubmit) {
            <button
              nz-button
              nzType="primary"
              type="button"
              [disabled]="busy()"
              (click)="submit()"
              i18n
            >
              {{ i18n.t('Nộp duyệt') }}
            </button>
          }
        </div>
      </xnk-topbar>
    } @else {
      <header class="modal-head">
        <div class="modal-head__no">{{ doc()?.no ?? '…' }}</div>
        <div class="title-row">
          <h2 i18n>{{ i18n.t('Chi tiết chứng từ') }}</h2>
          @if (statusInfo(); as s) {
            <span class="xnk-status" [class]="'xnk-status xnk-status--' + s.tone"
              >● {{ s.label }}</span
            >
          }
        </div>
      </header>
    }

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được chứng từ. Thử lại sau.') }}
      </p>
    }

    @if (doc(); as d) {
      <nz-steps class="steps" nzSize="small" [nzCurrent]="stepIndex()" [nzStatus]="stepStatus()">
        <nz-step [nzTitle]="i18n.t('Nháp')" />
        <nz-step [nzTitle]="i18n.t('Đã nộp')" />
        <nz-step [nzTitle]="i18n.t('Chờ duyệt')" />
        <nz-step [nzTitle]="i18n.t('Đã duyệt')" />
      </nz-steps>

      @if (d.rejectReason) {
        <div class="notice" role="status">
          <strong i18n>{{ i18n.t('Lý do từ chối gần nhất:') }}</strong> {{ d.rejectReason }}
        </div>
      }
      @if (actionError(); as message) {
        <div class="notice" role="alert">{{ message }}</div>
      }

      <div class="layout">
        <div class="stack">
          <section class="card" aria-labelledby="info-title">
            <h2 class="card__title" id="info-title" i18n>{{ i18n.t('Thông tin') }}</h2>
            <dl>
              <dt i18n>{{ i18n.t('Loại') }}</dt>
              <dd>{{ typeText(d.type) }}</dd>
              <dt i18n>{{ i18n.t('Nguồn') }}</dt>
              <dd>{{ isPartner(d) ? i18n.t('Đối tác') : i18n.t('Nội bộ') }}</dd>
              <dt i18n>{{ i18n.t('Đối tác') }}</dt>
              <dd>{{ partners.name(d.partnerId) }}</dd>
              <dt i18n>{{ i18n.t('Đơn hàng') }}</dt>
              <dd class="mono">{{ d.orderId }}</dd>
              <dt i18n>{{ i18n.t('Lô hàng') }}</dt>
              <dd class="mono">{{ d.shipmentId ?? '—' }}</dd>
              <dt i18n>{{ i18n.t('Phiên bản') }}</dt>
              <dd class="xnk-num">{{ d.currentVersion ?? 1 }}</dd>
              <dt i18n>{{ i18n.t('Người nộp') }}</dt>
              <dd>{{ d.submittedBy ?? '—' }}</dd>
              <dt i18n>{{ i18n.t('Ghi chú') }}</dt>
              <dd>{{ d.note || '—' }}</dd>
            </dl>
          </section>

          <section class="card" aria-labelledby="files-title">
            <h2 class="card__title" id="files-title" i18n>{{ i18n.t('Tệp đính kèm') }}</h2>
            <div class="files-wrap">
              <nz-table
                nzSize="small"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                class="files"
              >
                <thead>
                  <tr>
                    <th scope="col" i18n>{{ i18n.t('Tên tệp') }}</th>
                    <th scope="col" class="nowrap" i18n>{{ i18n.t('Quét') }}</th>
                    <th scope="col" class="nowrap">
                      <span class="muted" i18n>{{ i18n.t('Tải') }}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (f of files(); track f.id) {
                    <tr>
                      <td>
                        {{ f.fileName ?? '—' }}
                        <span class="muted xnk-num nowrap"
                          >{{ size(f) }}
                          @if (d.status === 'REJECTED') {
                            · {{ i18n.t('Phiên bản') }} {{ f.version ?? 1 }}
                          }
                        </span>
                      </td>
                      <td class="nowrap">
                        <span
                          class="xnk-status"
                          [class]="'xnk-status xnk-status--' + scanTone(f.scanStatus)"
                          >{{ scanText(f.scanStatus) }}</span
                        >
                      </td>
                      <td class="nowrap">
                        @if (f.scanStatus === 'CLEAN') {
                          <button
                            nz-button
                            nzType="link"
                            type="button"
                            style="background: none; border: 0; cursor: pointer; padding: 0"
                            (click)="download(f)"
                            i18n
                          >
                            {{ i18n.t('Tải về') }}
                          </button>
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="3" class="state" i18n>{{ i18n.t('Chưa có tệp đính kèm.') }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </div>
          </section>

          <xnk-document-ai-check [document]="d" />

          <xnk-document-approval [document]="d" [etag]="etag()" (changed)="reload()" />
        </div>

        <section class="card" aria-labelledby="timeline-title">
          <h2 class="card__title" id="timeline-title" i18n>{{ i18n.t('Dòng thời gian') }}</h2>
          @if (timeline().length > 0) {
            <xnk-status-timeline [events]="timeline()" [current]="d.status" />
          } @else {
            <p class="timeline-status">
              <span class="muted" i18n>{{ i18n.t('Trạng thái hiện tại:') }}</span>
              <strong>{{ statusInfo()?.label }}</strong>
            </p>
            <p class="timeline-empty" i18n>
              {{
                i18n.t(
                  'Chưa có lịch sử chuyển trạng thái cho chứng từ này. Các bước nộp, duyệt hoặc từ chối sẽ hiện ở đây khi có.'
                )
              }}
            </p>
          }
        </section>
      </div>
      @if (inModal) {
        <footer class="modal-foot">
          <span></span>
          <div class="bar">
            @if (actions().canEdit) {
              <button nz-button nzType="default" type="button" (click)="editInPage()" i18n>
                {{ i18n.t('Sửa và tải tệp') }}
              </button>
            }
            @if (actions().canSubmit) {
              <button
                nz-button
                nzType="primary"
                type="button"
                [disabled]="busy()"
                (click)="submit()"
                i18n
              >
                {{ i18n.t('Nộp duyệt') }}
              </button>
            }
          </div>
        </footer>
      }
    } @else if (!loadError()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    }
  `,
})
export class DocumentDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có từ route /documents/:id (withComponentInputBinding). Trong popup để trống và lấy từ NZ_MODAL_DATA. */
  readonly id = input<string>();

  private readonly modalData = inject<DocumentDetailModalData | null>(NZ_MODAL_DATA, {
    optional: true,
  });
  private readonly modalRef = inject<NzModalRef | null>(NzModalRef, { optional: true });
  private readonly router = inject(Router);
  /** Mở trong popup: ẩn topbar, hiện header và footer hành động. */
  readonly inModal = this.modalData !== null;
  readonly resolvedId = computed(() => this.id() ?? this.modalData?.id ?? '');

  protected readonly isPartner = isPartnerDocument;
  private readonly api = inject(LOGISTICS_API);
  readonly partners = inject(PartnerDirectory);
  private readonly access = inject(AccessContextStore);
  private readonly message = inject(NzMessageService);

  readonly doc = signal<DocumentItem | null>(null);
  readonly etag = signal<string | null>(null);
  readonly history = signal<StatusHistoryItem[]>([]);
  readonly loadError = signal(false);
  readonly busy = signal(false);
  readonly actionError = signal<string | null>(null);

  /** Gợi ý trạng thái chứng từ: hiện bằng thông báo khi trạng thái đó xuất hiện. */
  private readonly partnerHint = computed<string | null>(() => {
    const d = this.doc();
    return d && this.isPartner(d)
      ? xnkT(
          'Chứng từ này do đối tác lập trên cổng. Chỉ đối tác sửa, tải tệp và nộp được; nhân viên duyệt hoặc từ chối.',
        )
      : null;
  });
  private readonly unscannedHint = computed<string | null>(() => {
    const d = this.doc();
    const scan = this.scanState();
    return d &&
      !this.isPartner(d) &&
      !this.actions().canSubmit &&
      (d.status === 'DRAFT' || d.status === 'REJECTED') &&
      scan !== 'empty' &&
      scan !== 'clean'
      ? xnkT('Chưa nộp được: còn tệp đang quét hoặc nhiễm mã độc. Chỉ nộp khi mọi tệp đã sạch.')
      : null;
  });
  private readonly reuploadHint = computed<string | null>(() => {
    const d = this.doc();
    return d && this.actions().canEdit && d.status === 'REJECTED' && this.scanState() === 'empty'
      ? xnkT(
          'Tải tệp đã sửa lên trước khi nộp lại. Tệp của phiên bản bị từ chối không được dùng lại.',
        )
      : null;
  });
  private readonly partnerToast = showStatusNotice(this.partnerHint, (text) => ({
    type: 'info',
    text,
  }));
  private readonly unscannedToast = showStatusNotice(this.unscannedHint, (text) => ({
    type: 'warning',
    text,
  }));
  private readonly reuploadToast = showStatusNotice(this.reuploadHint, (text) => ({
    type: 'info',
    text,
  }));

  readonly actions = computed(() => {
    const d = this.doc();
    const user = this.access.user();
    const actor = { id: user?.id ?? '', permissions: user?.permissions ?? [] };
    return d
      ? documentActions(d, actor)
      : {
          canEdit: false,
          canUpload: false,
          canSubmit: false,
          canApprove: false,
          canReject: false,
          isMaker: false,
          selfApprovalBlocked: false,
        };
  });

  readonly files = computed<DocumentFileItem[]>(() => {
    const d = this.doc();
    return d ? filesToShow(d) : [];
  });

  readonly scanState = computed(() => {
    const d = this.doc();
    return scanSummary(d ? filesToSubmit(d) : []);
  });

  readonly statusInfo = computed(() => {
    const d = this.doc();
    return d ? { label: documentStatusLabel(d.status), tone: documentStatusTone(d.status) } : null;
  });

  /** Vị trí bước hiện tại: 0 Nháp, 2 Chờ duyệt, 4 Đã duyệt (cả bốn bước đều xong). */
  readonly stepIndex = computed(() => {
    switch (this.doc()?.status) {
      case 'SUBMITTED':
        return 2;
      case 'APPROVED':
      case 'SUPERSEDED':
        return 4;
      default:
        return 0;
    }
  });
  /** Bước hiện tại báo lỗi khi bị từ chối (quay về Nháp). */
  readonly stepStatus = computed<'process' | 'error'>(() =>
    this.doc()?.status === 'REJECTED' ? 'error' : 'process',
  );

  /** Từ popup, chuyển sang trang sửa rồi đóng popup. */
  editInPage(): void {
    this.modalRef?.close();
    void this.router.navigate(['/documents', this.resolvedId(), 'edit']);
  }

  /** Dòng thời gian: mỗi bước một mục, kèm lý do khi từ chối. */
  readonly timeline = computed<StatusEvent[]>(() =>
    this.history().map((h) => {
      const label = documentStatusLabel(h.toStatus as DocumentStatus);
      return {
        status: h.toStatus,
        label: h.reason ? `${label} · ${h.reason}` : label,
        at: h.at,
        actor: h.actorId.slice(0, 8),
      };
    }),
  );

  ngOnInit(): void {
    this.partners.load();
    this.reload();
  }

  reload(): void {
    this.api.getDocument(this.resolvedId()).subscribe({
      next: ({ value, etag }) => {
        this.doc.set(value);
        this.etag.set(etag ?? String(value.version ?? 1));
        this.loadError.set(false);
      },
      error: () => this.loadError.set(true),
    });
    this.api.getDocumentHistory(this.resolvedId()).subscribe({
      next: (rows) => this.history.set(rows),
      error: () => this.history.set([]),
    });
  }

  submit(): void {
    const etag = this.etag();
    if (!etag) {
      return;
    }
    this.busy.set(true);
    this.actionError.set(null);
    this.api.submitDocument(this.resolvedId(), etag).subscribe({
      next: () => {
        this.busy.set(false);
        this.message.success(xnkT('Đã nộp chứng từ.'));
        this.reload();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.actionError.set(logisticsErrorMessage(err));
      },
    });
  }

  /** Tải tệp: lấy URL ký trước (60 giây) rồi mở. Backend ghi bản ghi ACCESS. */
  download(file: DocumentFileItem): void {
    this.api.getDownloadUrl(this.resolvedId(), file.id).subscribe({
      next: (link) => window.open(link.url, '_blank', 'noopener'),
      error: (err: unknown) => this.actionError.set(logisticsErrorMessage(err)),
    });
  }

  typeText(type: DocumentItem['type']): string {
    return documentTypeLabel(type);
  }

  scanText(status: DocumentFileItem['scanStatus']): string {
    return scanStatusLabel(status);
  }

  scanTone(status: DocumentFileItem['scanStatus']): LogisticsTone {
    return scanStatusTone(status);
  }

  size(file: DocumentFileItem): string {
    return formatFileSize(file.sizeBytes);
  }
}
