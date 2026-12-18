import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LogisticsService } from 'api-client';
import type { PartnerDocumentFile } from '../partner-api/partner.api';
import { AccessContextStore } from 'shared-ui';
import { fileDownloadAccess } from '../access/partner-access';
import { PARTNER_API } from '../partner-api/partner.api';
import { scanStatusLabel } from '../partner-api/labels';

/**
 * Một tệp của chứng từ kèm hành động tải. Nút tải chỉ hiện khi tệp đã quét xong và sạch (CLEAN)
 * và người dùng có document:download. Với tệp đang quét, hoặc bị chặn, chỉ hiện trạng thái.
 */
@Component({
  selector: 'xnk-partner-document-download',
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--xnk-space-2);
      flex-wrap: wrap;
    }
    .name {
      font-weight: 500;
    }
    .status {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    button {
      padding: 4px 12px;
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius-sm);
      background: #ffffff;
      font: inherit;
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    .error {
      color: var(--xnk-status-rejected-fg, #b42318);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <span class="name">{{ file().fileName }}</span>
    @switch (access()) {
      @case ('downloadable') {
        <button type="button" [disabled]="busy()" (click)="download()">
          @if (busy()) {
            <ng-container i18n>Preparing…</ng-container>
          } @else {
            <ng-container i18n>Download</ng-container>
          }
        </button>
      }
      @case ('scanning') {
        <span class="status">{{ scanLabel() }}</span>
      }
      @case ('blocked') {
        <span class="status" i18n>Not available for download</span>
      }
    }
    @if (failed()) {
      <span class="error" role="alert" i18n>Download could not start. Please try again.</span>
    }
  `,
})
export class PartnerDocumentDownloadComponent {
  private readonly api = inject(PARTNER_API);
  private readonly store = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly documentId = input.required<string>();
  readonly file = input.required<PartnerDocumentFile>();

  readonly busy = signal(false);
  readonly failed = signal(false);

  private readonly permissions = computed(() => this.store.user()?.permissions ?? []);
  /** Quyết định hiện nút tải: chỉ 'downloadable' mới có nút. */
  readonly access = computed(() => fileDownloadAccess(this.file(), this.permissions()));
  readonly scanLabel = computed(() => scanStatusLabel(this.file().scanStatus));

  download(): void {
    if (this.access() !== 'downloadable' || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.failed.set(false);
    this.api
      .getFileDownloadUrl(this.documentId(), this.file().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (url) => {
          this.busy.set(false);
          window.open(url, '_blank', 'noopener');
        },
        error: () => {
          this.busy.set(false);
          this.failed.set(true);
        },
      });
  }
}
