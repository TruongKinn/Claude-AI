import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TopbarComponent, xnkT, XnkI18n } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { FINANCE_API } from '../finance.api';
import type { ReconciliationFileItem } from '../finance.models';
import { financeErrorMessage, jobStatusLabel, jobStatusTone, type FinanceTone } from '../finance-labels';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const RECON_EXTENSIONS = ['csv', 'xlsx'];

/**
 * Đối soát: tải tệp sao kê ngân hàng để khớp với công nợ (payment:record). Backend tạo thanh toán RECON_FILE.
 */
@Component({
  selector: 'xnk-reconciliation-upload-page',
  imports: [NzTableModule, NzButtonModule, RouterLink, TopbarComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
        max-width: 760px;
        margin-bottom: var(--xnk-space-4);
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-sm);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Quản lý'), i18n.t('Công nợ'), i18n.t('Đối soát')]">
      <div xnkActions>
        <a nz-button nzType="default" routerLink="/ledger" i18n>{{ i18n.t('Quay lại công nợ') }}</a>
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Đối soát thanh toán') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Tải sao kê ngân hàng (CSV hoặc XLSX). Hệ thống khớp từng dòng với công nợ và tạo thanh toán.') }}</p>

    <section class="card">
      <input
        type="file"
        accept=".csv,.xlsx"
        [attr.aria-label]="i18n.t('Chọn tệp đối soát')"
        [disabled]="busy()"
        (change)="onFile($event)"
      />
      @if (error(); as message) {
        <p class="error-text" role="alert" style="margin-top: 12px">{{ message }}</p>
      }
    </section>

    <section class="table-wrap" style="max-width: 760px">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Mã tệp') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Số dòng') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Đã khớp') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (f of files(); track f.id) {
            <tr>
              <td>{{ f.id.slice(0, 8) }}</td>
              <td class="num xnk-num">{{ f.totalRows ?? '—' }}</td>
              <td class="num xnk-num">{{ f.matchedRows ?? '—' }}</td>
              <td><span class="xnk-status" [class]="'xnk-status xnk-status--' + tone(f.status)">{{ statusText(f.status) }}</span></td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="state" i18n>{{ i18n.t('Chưa có tệp đối soát nào.') }}</td></tr>
          }
        </tbody>
      </nz-table>
    </section>
  `,
})
export class ReconciliationUploadComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);

  readonly files = signal<ReconciliationFileItem[]>([]);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  /** Khóa idempotency cho lần tải này; giữ nguyên khi thử lại. */
  private readonly key = crypto.randomUUID();

  ngOnInit(): void {
    this.reload();
  }

  statusText(status: ReconciliationFileItem['status']): string {
    return jobStatusLabel(status);
  }

  tone(status: ReconciliationFileItem['status']): FinanceTone {
    return jobStatusTone(status);
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!RECON_EXTENSIONS.includes(ext)) {
      this.error.set(xnkT('Chỉ nhận tệp CSV hoặc XLSX.'));
      return;
    }
    this.error.set(null);
    this.busy.set(true);
    this.api.uploadReconciliationFile(file, this.key).subscribe({
      next: () => {
        this.busy.set(false);
        this.reload();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(financeErrorMessage(err));
      },
    });
  }

  private reload(): void {
    this.api.listReconciliationFiles().subscribe({
      next: (page) => this.files.set(page.items),
      error: () => this.files.set([]),
    });
  }
}
