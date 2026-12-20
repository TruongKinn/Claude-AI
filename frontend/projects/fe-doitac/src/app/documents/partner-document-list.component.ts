import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import { LogisticsService } from 'api-client';
import { AccessContextStore, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent, XnkI18n } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { PARTNER_LIST_STYLES } from '../layout/list-styles';
import { CursorStack } from '../partner-api/cursor-stack';
import { documentStatusLabel, documentStatusTone, documentTypeLabel } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerDocument } from '../partner-api/partner.api';
import { PartnerDocumentDownloadComponent } from './partner-document-download.component';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { FormsModule } from '@angular/forms';

const DOCUMENT_STATUSES: readonly LogisticsService.DocumentStatus[] = [
  LogisticsService.DocumentStatus.Submitted,
  LogisticsService.DocumentStatus.Approved,
  LogisticsService.DocumentStatus.Rejected,
  LogisticsService.DocumentStatus.Superseded,
];

/** Chứng từ của đối tác (chỉ đọc, tải tệp đã quét sạch). Chỉ hiện chứng từ thuộc đối tác đang đăng nhập. */
@Component({
  selector: 'xnk-partner-document-list',
  imports: [FormsModule, NzSelectModule, NzButtonModule, NgClass, RouterLink, NzTableModule, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent, PartnerDocumentDownloadComponent],
  styles: [PARTNER_LIST_STYLES, `.files { display: grid; gap: 4px; }`],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Tài khoản của tôi'), i18n.t('Chứng từ')]" />

    <h1 class="page-title">{{ i18n.t('Chứng từ') }}</h1>
    <p class="sub">{{ i18n.t('Chứng từ lập cho các đơn hàng của bạn. Tệp được tải xuống sau khi hệ thống kiểm tra an toàn xong.') }}</p>

    <div class="toolbar">
      <label for="document-status">{{ i18n.t('Trạng thái') }}</label>
      <nz-select
        id="document-status"
        [ngModel]="''"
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
              <td>{{ d.no }}</td>
              <td>{{ typeLabel(d.type) }}</td>
              <td>{{ orderNo(d.orderId) }}</td>
              <td><span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(d.status)">{{ statusLabel(d.status) }}</span></td>
              <td>
                <div class="files">
                  @for (f of d.files ?? []; track f.id) {
                    <xnk-partner-document-download [documentId]="d.id" [file]="f" />
                  } @empty {
                    <span class="muted">{{ i18n.t('Chưa có tệp đính kèm') }}</span>
                  }
                </div>
              </td>
              <td class="actions"><a xnkIconBtn="contract" [label]="i18n.t('Xem đơn hàng liên quan')" [routerLink]="['/orders', d.orderId]"></a></td>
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
      <button nz-button nzType="default" type="button" [disabled]="!nextCursor() || loading()" (click)="next()">Sau</button>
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
  private readonly status = signal<LogisticsService.DocumentStatus | undefined>(undefined);
  readonly hasFilter = computed(() => this.status() !== undefined);
  /** Số đơn theo id, để hiện số đơn thay cho mã kỹ thuật. */
  private readonly orderNos = signal<Map<string, string>>(new Map());

  private readonly partnerId = computed(() => this.store.user()?.partnerId ?? null);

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
