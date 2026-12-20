import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AccessContextStore, XnkIconButtonComponent, XnkI18n } from 'shared-ui';
import { fileDownloadAccess } from '../access/partner-access';
import { formatBytes, scanStatusLabel } from '../partner-api/labels';
import { PARTNER_API } from '../partner-api/partner.api';
import type { PartnerDocumentFile } from '../partner-api/partner.api';

/**
 * Một tệp của chứng từ kèm hành động tải. Nút tải (icon) chỉ hiện khi tệp đã quét xong và sạch (CLEAN)
 * và người dùng có document:download. Tệp đang quét hoặc bị chặn chỉ hiện trạng thái.
 */
@Component({
  selector: 'xnk-partner-document-download',
  imports: [XnkIconButtonComponent],
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .name {
      font-weight: 500;
    }
    .meta,
    .status {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .error {
      color: var(--xnk-status-rejected-fg, #b42318);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <span class="name">{{ file().fileName }}</span>
    <span class="meta">{{ size() }}</span>
    @switch (access()) {
      @case ('downloadable') {
        <button
          type="button"
          xnkIconBtn="download"
          [label]="busy() ? i18n.t('Đang chuẩn bị tệp…') : i18n.t('Tải tệp xuống')"
          [disabled]="busy()"
          (click)="download()"
        ></button>
      }
      @case ('scanning') {
        <span class="status">{{ scanLabel() }}</span>
      }
      @case ('blocked') {
        <span class="status">{{ i18n.t('Không thể tải xuống') }}</span>
      }
    }
    @if (failed()) {
      <span class="error" role="alert">{{ i18n.t('Chưa tải được tệp. Vui lòng thử lại.') }}</span>
    }
  `,
})
export class PartnerDocumentDownloadComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PARTNER_API);
  private readonly store = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly documentId = input.required<string>();
  readonly file = input.required<PartnerDocumentFile>();

  readonly busy = signal(false);
  readonly failed = signal(false);

  private readonly permissions = computed(() => this.store.user()?.permissions ?? []);
  readonly access = computed(() => fileDownloadAccess(this.file(), this.permissions()));
  readonly scanLabel = computed(() => scanStatusLabel(this.file().scanStatus));
  readonly size = computed(() => formatBytes(this.file().sizeBytes));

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
