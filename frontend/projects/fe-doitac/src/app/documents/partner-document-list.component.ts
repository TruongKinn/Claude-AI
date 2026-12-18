import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import { LogisticsService } from 'api-client';
import { AccessContextStore, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { PARTNER_LIST_STYLES } from '../layout/list-styles';
import { CursorStack } from '../partner-api/cursor-stack';
import { documentStatusLabel, documentStatusTone, documentTypeLabel } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerDocument } from '../partner-api/partner.api';
import { PartnerDocumentDownloadComponent } from './partner-document-download.component';

const DOCUMENT_STATUSES: readonly LogisticsService.DocumentStatus[] = [
  LogisticsService.DocumentStatus.Submitted,
  LogisticsService.DocumentStatus.Approved,
  LogisticsService.DocumentStatus.Rejected,
  LogisticsService.DocumentStatus.Superseded,
];

/** Chứng từ của đối tác (chỉ đọc, tải tệp đã quét sạch). Chỉ hiện chứng từ thuộc đối tác đang đăng nhập. */
@Component({
  selector: 'xnk-partner-document-list',
  imports: [NgClass, RouterLink, NzTableModule, TopbarComponent, XnkIconButtonComponent, XnkPageSizeComponent, PartnerDocumentDownloadComponent],
  styles: [PARTNER_LIST_STYLES, `.files { display: grid; gap: 4px; }`],
  template: `
    <xnk-topbar [breadcrumb]="['Chứng từ']" />

    <h1 class="page-title">Chứng từ</h1>
    <p class="sub">Chứng từ lập cho các đơn hàng của bạn. Tệp được tải xuống sau khi hệ thống kiểm tra an toàn xong.</p>

    <div class="toolbar">
      <label for="document-status">Trạng thái</label>
      <select id="document-status" (change)="onStatus($any($event.target).value)">
        <option value="">Tất cả trạng thái</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ statusLabel(s) }}</option>
        }
      </select>
    </div>

    @if (error()) {
      <p class="error" role="alert">Không tải được danh sách chứng từ. Vui lòng thử lại.</p>
    }

    <div class="table-wrap">
      <nz-table #t [nzData]="rows()" [nzFrontPagination]="false" [nzShowPagination]="false" [nzLoading]="loading()" nzSize="middle" [nzNoResult]="noResult">
        <thead>
          <tr>
            <th>Số chứng từ</th>
            <th>Loại</th>
            <th>Đơn hàng</th>
            <th>Trạng thái</th>
            <th>Tệp đính kèm</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          @for (d of t.data; track d.id) {
            <tr>
              <td class="mono">{{ d.no }}</td>
              <td>{{ typeLabel(d.type) }}</td>
              <td class="mono">{{ orderNo(d.orderId) }}</td>
              <td><span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(d.status)">{{ statusLabel(d.status) }}</span></td>
              <td>
                <div class="files">
                  @for (f of d.files ?? []; track f.id) {
                    <xnk-partner-document-download [documentId]="d.id" [file]="f" />
                  } @empty {
                    <span class="muted">Chưa có tệp đính kèm</span>
                  }
                </div>
              </td>
              <td class="actions"><a xnkIconBtn="contract" label="Xem đơn hàng liên quan" [routerLink]="['/orders', d.orderId]"></a></td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noResult>
        <div class="empty">
          @if (hasFilter()) {
            <strong>Không có chứng từ nào ở trạng thái này</strong>
            Hãy chọn "Tất cả trạng thái" để xem lại toàn bộ chứng từ.
          } @else {
            <strong>Chưa có chứng từ nào</strong>
            Hóa đơn, phiếu đóng gói, vận đơn... cho đơn hàng của bạn sẽ xuất hiện ở đây sau khi được lập và duyệt.
          }
        </div>
      </ng-template>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button type="button" [disabled]="!canGoBack() || loading()" (click)="back()">Trước</button>
      <button type="button" [disabled]="!nextCursor() || loading()" (click)="next()">Sau</button>
    </div>
  `,
})
export class PartnerDocumentListComponent implements OnInit {
  private readonly api = inject(PARTNER_API);
  private readonly store = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cursors = new CursorStack();

  readonly statuses = DOCUMENT_STATUSES;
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
