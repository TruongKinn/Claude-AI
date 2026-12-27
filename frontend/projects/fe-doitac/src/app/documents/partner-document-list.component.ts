import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import { LogisticsService } from 'api-client';
import { AccessContextStore, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent, XnkI18n } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { PARTNER_PERMISSIONS, isOwnedByPartner } from '../access/partner-access';
import { PARTNER_LIST_STYLES } from '../layout/list-styles';
import { CursorStack } from '../partner-api/cursor-stack';
import { documentStatusLabel, documentStatusTone, documentTypeLabel } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerDocument } from '../partner-api/partner.api';
import { canContinueDocument, isReturnedToPartner, nextStepMessage } from './partner-document.logic';
import { PartnerDocumentDownloadComponent } from './partner-document-download.component';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { FormsModule } from '@angular/forms';

const DOCUMENT_STATUSES: readonly LogisticsService.DocumentStatus[] = [
  LogisticsService.DocumentStatus.Draft,
  LogisticsService.DocumentStatus.Submitted,
  LogisticsService.DocumentStatus.Approved,
  LogisticsService.DocumentStatus.Rejected,
  LogisticsService.DocumentStatus.Superseded,
];

/**
 * Chứng từ của đối tác. Chứng từ nội bộ chỉ xem và tải tệp đã quét sạch; chứng từ do phía đối tác tạo
 * thì làm tiếp được khi còn nháp hoặc bị từ chối. Chỉ hiện chứng từ thuộc đối tác đang đăng nhập.
 */
@Component({
  selector: 'xnk-partner-document-list',
  imports: [FormsModule, NzSelectModule, NzButtonModule, NgClass, RouterLink, NzTableModule, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent, PartnerDocumentDownloadComponent],
  styles: [PARTNER_LIST_STYLES, `
    .files { display: grid; gap: 4px; }
    .reason { margin-top: 4px; max-width: 320px; color: var(--xnk-status-rejected-fg, #b42318); font-size: var(--xnk-text-sm); overflow-wrap: anywhere; }
    .own { display: block; font-size: var(--xnk-text-sm); }
    .todo { margin-bottom: var(--xnk-space-4); padding: 14px 16px; border: 1px solid var(--xnk-status-pending-fg); border-radius: 8px; background: var(--xnk-paper); }
    .todo h2 { margin: 0; font-size: var(--xnk-text-base); font-weight: 600; }
    .todo p { margin: 2px 0 8px; }
    .todo ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
    .todo li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
    .todo li .reason { flex-basis: 100%; max-width: none; margin: 0; }
  `],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Tài khoản của tôi'), i18n.t('Chứng từ')]">
      @if (canSubmit()) {
        <a xnkActions nz-button nzType="primary" routerLink="/documents/new">{{ i18n.t('Nộp chứng từ') }}</a>
      }
    </xnk-topbar>

    <h1 class="page-title">{{ i18n.t('Chứng từ') }}</h1>
    <p class="sub">{{ canSubmit()
      ? i18n.t('Chứng từ của đơn hàng. Tệp tải xuống được sau khi hệ thống quét mã độc xong. Chứng từ bạn nộp sẽ được nhân viên của chúng tôi duyệt.')
      : i18n.t('Chứng từ lập cho các đơn hàng của bạn. Tệp được tải xuống sau khi hệ thống kiểm tra an toàn xong.') }}</p>

    @if (unfinished().length > 0) {
      <section class="todo" aria-labelledby="todo-title">
        <h2 id="todo-title">{{ i18n.t('Chứng từ chưa nộp xong') }}</h2>
        <p class="muted">{{ i18n.t('Chứng từ công ty bạn đã tạo nhưng chưa nộp, hoặc bị từ chối và cần tệp mới.') }}</p>
        <ul>
          @for (d of unfinished(); track d.id) {
            <li>
              <strong>{{ d.no }}</strong>
              <span>{{ typeLabel(d.type) }}</span>
              <span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(d.status)">{{ statusLabel(d.status) }}</span>
              <span class="muted">{{ i18n.t(nextStep(d)) }}</span>
              <a [routerLink]="['/documents', d.id, 'upload']">{{ i18n.t(continueLabel(d)) }}</a>
              @if (d.status === 'REJECTED' && d.rejectReason) {
                <span class="reason">{{ i18n.t('Lý do từ chối:') }} {{ d.rejectReason }}</span>
              }
            </li>
          }
        </ul>
      </section>
    }

    <div class="toolbar">
      <label for="document-status">{{ i18n.t('Trạng thái') }}</label>
      <nz-select
        id="document-status"
        [ngModel]="status() ?? ''"
        (ngModelChange)="onStatus($event)"
        [nzOptions]="statusOptions()"
      />
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ i18n.t('Không tải được danh sách chứng từ. Vui lòng thử lại.') }}</p>
    }

    <div class="table-wrap">
      <nz-table #t [nzData]="rows()" [nzFrontPagination]="false" [nzShowPagination]="false" [nzLoading]="loading()" nzSize="middle" [nzNoResult]="noResult">
        <thead>
          <tr>
            <th>{{ i18n.t('Số chứng từ') }}</th>
            <th>{{ i18n.t('Loại') }}</th>
            <th>{{ i18n.t('Đơn hàng') }}</th>
            <th>{{ i18n.t('Trạng thái') }}</th>
            <th>{{ i18n.t('Tệp đính kèm') }}</th>
            <th>{{ i18n.t('Thao tác') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (d of t.data; track d.id) {
            <tr>
              <td>
                {{ d.no }}
                @if (d.source === 'PARTNER') {
                  <span class="own muted">{{ i18n.t('Do công ty bạn nộp') }}</span>
                }
              </td>
              <td>{{ typeLabel(d.type) }}</td>
              <td>{{ orderNo(d.orderId) }}</td>
              <td><span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(d.status)">{{ statusLabel(d.status) }}</span>
                @if (isReturned(d) && d.rejectReason) {
                  <div class="reason">{{ i18n.t('Lý do từ chối:') }} {{ d.rejectReason }}</div>
                }
              </td>
              <td>
                <div class="files">
                  @for (f of d.files ?? []; track f.id) {
                    <xnk-partner-document-download [documentId]="d.id" [file]="f" />
                  } @empty {
                    <span class="muted">{{ i18n.t('Chưa có tệp đính kèm') }}</span>
                  }
                </div>
              </td>
              <td class="actions">
                @if (canContinue(d)) {
                  <a xnkIconBtn="upload" [label]="i18n.t(continueLabel(d))" [routerLink]="['/documents', d.id, 'upload']"></a>
                }
                <a xnkIconBtn="contract" [label]="i18n.t('Xem đơn hàng liên quan')" [routerLink]="['/orders', d.orderId]"></a></td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noResult>
        <div class="empty">
          @if (hasFilter()) {
            <strong>{{ i18n.t('Không có chứng từ nào ở trạng thái này') }}</strong>
            {{ i18n.t('Hãy chọn "Tất cả trạng thái" để xem lại toàn bộ chứng từ.') }}
  } @else {
            <strong>{{ i18n.t('Chưa có chứng từ nào') }}</strong>
            {{ i18n.t('Hóa đơn, phiếu đóng gói, vận đơn... cho đơn hàng của bạn sẽ xuất hiện ở đây sau khi được lập và duyệt.') }}
  }
        </div>
      </ng-template>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button nz-button nzType="default" type="button" [disabled]="!canGoBack() || loading()" (click)="back()">{{ i18n.t('Trước') }}</button>
      <button nz-button nzType="default" type="button" [disabled]="!nextCursor() || loading()" (click)="next()">{{ i18n.t('Sau') }}</button>
    </div>
  `,
})
export class PartnerDocumentListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PARTNER_API);
  private readonly store = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cursors = new CursorStack();

  readonly statuses = DOCUMENT_STATUSES;
  readonly statusOptions = computed(() => [
    { label: this.i18n.t('Tất cả trạng thái'), value: '' },
    ...DOCUMENT_STATUSES.map((s) => ({ label: this.statusLabel(s), value: s })),
  ]);
  readonly rows = signal<PartnerDocument[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canGoBack = signal(false);
  readonly pageSize = signal(20);
  readonly status = signal<LogisticsService.DocumentStatus | undefined>(undefined);
  readonly hasFilter = computed(() => this.status() !== undefined);
  /** Số đơn theo id, để hiện số đơn thay cho mã kỹ thuật. */
  private readonly orderNos = signal<Map<string, string>>(new Map());

  private readonly partnerId = computed(() => this.store.user()?.partnerId ?? null);

  private readonly permissions = computed(() => this.store.user()?.permissions ?? []);
  readonly canSubmit = computed(() => this.store.hasPermission(PARTNER_PERMISSIONS.documentSubmit));
  /**
   * Chứng từ do phía mình tạo còn dở, lấy riêng để luôn thấy: danh sách chính phân trang từ cũ tới mới
   * nên nháp vừa tạo có thể nằm ở trang cuối.
   */
  readonly unfinished = signal<PartnerDocument[]>([]);
  readonly canContinue = (d: PartnerDocument) => canContinueDocument(d, this.permissions());
  readonly continueLabel = (d: PartnerDocument) =>
    d.status === LogisticsService.DocumentStatus.Rejected ? 'Nộp lại với tệp đã sửa' : 'Tiếp tục nộp chứng từ';
  readonly isReturned = isReturnedToPartner;
  readonly nextStep = nextStepMessage;

  readonly statusLabel = documentStatusLabel;
  readonly statusTone = (s: LogisticsService.DocumentStatus): StatusTone => documentStatusTone(s);
  readonly typeLabel = documentTypeLabel;
  readonly orderNo = (id: string) => this.orderNos().get(id) ?? '—';

  ngOnInit(): void {
    this.api
      .listOrders({ limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.orderNos.set(new Map(page.items.map((o) => [o.id, o.no]))),
        error: () => this.orderNos.set(new Map()),
      });
    this.loadUnfinished();
    this.load();
  }

  onStatus(value: string): void {
    this.status.set(value ? (value as LogisticsService.DocumentStatus) : undefined);
    this.cursors.reset();
    this.load();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.cursors.reset();
    this.load();
  }

  next(): void {
    const cursor = this.nextCursor();
    if (cursor) {
      this.cursors.next(cursor);
      this.load();
    }
  }

  back(): void {
    this.cursors.back();
    this.load();
  }

  private loadUnfinished(): void {
    if (!this.canSubmit()) {
      return;
    }
    const { Draft, Rejected } = LogisticsService.DocumentStatus;
    forkJoin([Rejected, Draft].map((status) => this.api.listDocuments({ limit: 100, status })))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pages) => {
          const pid = this.partnerId();
          this.unfinished.set(
            pages.flatMap((p) => p.items).filter((d) => isOwnedByPartner(d.partnerId, pid) && this.canContinue(d)),
          );
        },
        // Danh sách chính báo lỗi tải; mục này chỉ là lối tắt.
        error: () => this.unfinished.set([]),
      });
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listDocuments({ cursor: this.cursors.cursor, limit: this.pageSize(), status: this.status() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const pid = this.partnerId();
          this.rows.set(page.items.filter((d) => isOwnedByPartner(d.partnerId, pid)));
          this.nextCursor.set(page.nextCursor);
          this.canGoBack.set(this.cursors.canGoBack);
          this.loading.set(false);
        },
        error: () => {
          this.rows.set([]);
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
