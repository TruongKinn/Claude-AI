import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopbarComponent, xnkT, XnkI18n } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { FINANCE_API } from '../finance.api';
import type { JobRefItem } from '../finance.models';
import { financeErrorMessage, jobStatusLabel, jobStatusTone, type FinanceTone } from '../finance-labels';
import { checkRateCsvFile } from './rate.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';

/**
 * Nhập tỷ giá từ tệp CSV (rate:manage). Backend xử lý nền; màn hình hiện trạng thái công việc trả về.
 * Tệp sai định dạng bị từ chối ngay trên trình duyệt trước khi gửi.
 */
@Component({
  selector: 'xnk-rate-csv-import-page',
  imports: [NzButtonModule, RouterLink, TopbarComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
        max-width: 640px;
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
      .bar {
        display: flex;
        gap: 8px;
        align-items: center;
        justify-content: flex-end;
        margin-top: var(--xnk-space-4);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Danh mục'), i18n.t('Tỷ giá'), i18n.t('Nhập CSV')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Nhập tỷ giá từ CSV') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Mỗi dòng gồm đồng tiền, ngày và tỷ giá quy về VND. Tệp tối đa 5 MB.') }}</p>

    <section class="card">
      <input
        type="file"
        accept=".csv,text/csv"
        [attr.aria-label]="i18n.t('Chọn tệp CSV tỷ giá')"
        [disabled]="busy()"
        (change)="onFile($event)"
      />

      @if (fileError(); as message) {
        <p class="error-text" role="alert" style="margin-top: 12px">{{ message }}</p>
      }
      @if (job(); as j) {
        <p style="margin-top: 12px" role="status">
          <span i18n>{{ i18n.t('Đã nhận tệp. Trạng thái:') }}</span>
          <span class="xnk-status" [class]="'xnk-status xnk-status--' + tone(j)">{{ statusText(j) }}</span>
        </p>
      }
      @if (apiError(); as message) {
        <p class="error-text" role="alert" style="margin-top: 12px">{{ message }}</p>
      }

      <div class="bar">
        <a nz-button nzType="default" routerLink="/exchange-rates" i18n>{{ i18n.t('Quay lại danh sách') }}</a>
      </div>
    </section>
  `,
})
export class RateCsvImportComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);

  readonly busy = signal(false);
  readonly fileError = signal<string | null>(null);
  readonly apiError = signal<string | null>(null);
  readonly job = signal<JobRefItem | null>(null);

  statusText(job: JobRefItem): string {
    return jobStatusLabel(job.status);
  }

  tone(job: JobRefItem): FinanceTone {
    return jobStatusTone(job.status);
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.job.set(null);
    this.apiError.set(null);
    const check = checkRateCsvFile(file);
    if (check !== null) {
      this.fileError.set(
        check === 'NOT_CSV'
          ? xnkT('Chỉ nhận tệp CSV.')
          : check === 'TOO_LARGE'
            ? xnkT('Tệp vượt quá 5 MB.')
            : xnkT('Tệp rỗng.'),
      );
      return;
    }
    this.fileError.set(null);
    this.busy.set(true);
    this.api.importExchangeRatesCsv(file).subscribe({
      next: (job) => {
        this.busy.set(false);
        this.job.set(job);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.apiError.set(financeErrorMessage(err));
      },
    });
  }
}
