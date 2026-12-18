import { NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LogisticsService } from 'api-client';
import { AccessContextStore, TopbarComponent } from 'shared-ui';
import type { StatusTone } from 'shared-ui';
import { isOwnedByPartner } from '../access/partner-access';
import { PARTNER_LIST_STYLES } from '../layout/list-styles';
import { CursorStack } from '../partner-api/cursor-stack';
import { documentStatusLabel, documentStatusTone } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerDocument } from '../partner-api/partner.api';
import { PartnerDocumentDownloadComponent } from './partner-document-download.component';

const DOCUMENT_STATUSES: readonly LogisticsService.DocumentStatus[] = [
  LogisticsService.DocumentStatus.Submitted,
  LogisticsService.DocumentStatus.Approved,
  LogisticsService.DocumentStatus.Rejected,
  LogisticsService.DocumentStatus.Superseded,
];

/**
 * Chứng từ của đối tác (chỉ đọc, tải tệp đã quét sạch). Chỉ hiện chứng từ thuộc đối tác đang đăng nhập.
 */
@Component({
  selector: 'xnk-partner-document-list',
  imports: [NgClass, TopbarComponent, PartnerDocumentDownloadComponent],
  styles: [
    PARTNER_LIST_STYLES,
    `
    .files {
      display: grid;
      gap: var(--xnk-space-2);
    }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="['Documents']" />

    <h1 class="page-title" i18n>Documents</h1>
    <p class="sub" i18n>Documents prepared for your orders. You can download files once they are checked.</p>

    <div class="toolbar">
      <label class="muted" for="document-status" i18n>Status</label>
      <select id="document-status" (change)="onStatus($any($event.target).value)">
        <option value="" i18n>All statuses</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ statusLabel(s) }}</option>
        }
      </select>
    </div>

    @if (error()) {
      <p class="error" role="alert" i18n>Documents could not be loaded. Please try again.</p>
    }

    <div class="table-wrap">
      <table>
        <caption class="visually-hidden" i18n>Documents</caption>
        <thead>
          <tr>
            <th scope="col" i18n>Document no.</th>
            <th scope="col" i18n>Status</th>
            <th scope="col" i18n>Files</th>
          </tr>
        </thead>
        <tbody>
          @for (d of rows(); track d.id) {
            <tr>
              <td>{{ d.no }}</td>
              <td>
                <span class="xnk-status" [ngClass]="'xnk-status--' + statusTone(d.status)">{{ statusLabel(d.status) }}</span>
              </td>
              <td>
                <div class="files">
                  @for (f of d.files ?? []; track f.id) {
                    <xnk-partner-document-download [documentId]="d.id" [file]="f" />
                  } @empty {
                    <span class="muted" i18n>No files attached.</span>
                  }
                </div>
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr><td colspan="3" class="state" i18n>No documents match this filter.</td></tr>
            }
          }
        </tbody>
      </table>
    </div>

    <div class="pager">
      <button type="button" [disabled]="!canGoBack() || loading()" (click)="back()" i18n>Previous</button>
      <button type="button" [disabled]="!nextCursor() || loading()" (click)="next()" i18n>Next</button>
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
  private readonly status = signal<LogisticsService.DocumentStatus | undefined>(undefined);

  private readonly partnerId = computed(() => this.store.user()?.partnerId ?? null);

  ngOnInit(): void {
    this.load();
  }

  onStatus(value: string): void {
    this.status.set(value ? (value as LogisticsService.DocumentStatus) : undefined);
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

  statusLabel(s: LogisticsService.DocumentStatus): string {
    return documentStatusLabel(s);
  }

  statusTone(s: LogisticsService.DocumentStatus): StatusTone {
    return documentStatusTone(s);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listDocuments({ cursor: this.cursors.cursor, status: this.status() })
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
