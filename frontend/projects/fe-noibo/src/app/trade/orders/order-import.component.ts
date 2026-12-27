import { NgClass, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription, interval, switchMap } from 'rxjs';
import { TopbarComponent, XnkI18n } from 'shared-ui';
import { TRADE_API } from '../trade.api';
import type { OrderImportErrorPage, OrderImportJob } from '../models';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import {
  errorRowsView,
  importFileMessage,
  importProgressPercent,
  importStatusLabel,
  importStatusTone,
  importSummaryText,
  importUploadMessage,
  isImportTerminal,
  validateImportFile,
  type ImportFileProblem,
} from './order-import.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';

const POLL_MS = 2000;
const ERROR_PAGE_SIZE = 20;

/**
 * Nhập đơn hàng loạt từ XLSX (order:import). Tải tệp, theo dõi tiến độ job chạy nền, xem lỗi theo dòng.
 * Khóa idempotency gắn với tệp đã chọn: thử lại cùng tệp không tạo job trùng.
 * Đang nhập vẫn dùng được các màn hình khác; trang tự cập nhật tiến độ.
 */
@Component({
  selector: 'xnk-order-import-page',
  imports: [NzTableModule, NzButtonModule, NgClass, DecimalPipe, RouterLink, TopbarComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
    .drop {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      background: var(--xnk-paper);
      border: 1px dashed var(--xnk-rule);
      border-radius: 8px;
      padding: 20px 24px;
      margin-bottom: var(--xnk-space-4);
    }
    .actions {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .file-name {
      font-weight: 500;
    }
    .muted {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .error {
      color: var(--xnk-status-rejected-fg);
      font-size: var(--xnk-text-sm);
      margin: 8px 0 0;
    }
    .card {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: 16px 24px;
      margin-bottom: var(--xnk-space-4);
    }
    .card__head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }
    .card__title {
      margin: 0;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .bar {
      height: 8px;
      border-radius: 999px;
      background: var(--xnk-hover);
      overflow: hidden;
    }
    .bar__fill {
      height: 100%;
      background: var(--xnk-harbor);
      transition: width 300ms ease;
    }
    .summary {
      margin-top: 8px;
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
    }
    .upload-btn {
      border: 0;
      border-radius: var(--xnk-radius-sm);
      padding: 8px 16px;
      background: var(--xnk-ink);
      color: #ffffff;
      font: inherit;
      cursor: pointer;
    }
    .upload-btn:disabled {
      opacity: 0.5;
      cursor: default;
    }
    .file-btn {
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius-sm);
      padding: 8px 14px;
      background: var(--xnk-paper);
      color: var(--xnk-text);
      font: inherit;
      cursor: pointer;
    }
    input[type='file'] {
      display: none;
    }
    .link-btn {
      border: 0;
      background: none;
      padding: 0;
      color: var(--xnk-harbor);
      font: inherit;
      font-weight: 500;
      cursor: pointer;
    }
    .num {
      text-align: right;
    }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Đơn hàng'), i18n.t('Nhập từ XLSX')]">
      <div xnkActions>
        <a nz-button nzType="default" routerLink="/orders" i18n>{{ i18n.t('Về danh sách') }}</a>
      </div>
    </xnk-topbar>

    <h1 class="page-title" i18n>{{ i18n.t('Nhập đơn hàng từ XLSX') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Tệp tối đa 20 MB. Các dòng hợp lệ được nhập; dòng lỗi được bỏ qua và liệt kê bên dưới theo số dòng.') }}</p>

    <section class="drop" aria-labelledby="import-file-label">
      <div>
        <div id="import-file-label" class="file-name">
          @if (file(); as f) {
            {{ f.name }}
          } @else {
            <span i18n>{{ i18n.t('Chưa chọn tệp') }}</span>
          }
        </div>
        <div class="muted">
          @if (file()) {
            {{ fileSizeText() }}
          } @else {
            <span i18n>{{ i18n.t('Chọn tệp .xlsx theo mẫu của XNK.') }}</span>
          }
        </div>
        @if (fileProblem(); as problem) {
          <p class="error" role="alert">{{ problemText(problem) }}</p>
        }
        @if (uploadError()) {
          <p class="error" role="alert">{{ uploadError() }}</p>
        }
      </div>
      <div class="actions">
        <label class="file-btn">
          <span i18n>{{ i18n.t('Chọn tệp') }}</span>
          <input type="file" accept=".xlsx" (change)="onFile($event)" [attr.aria-label]="i18n.t('Chọn tệp XLSX')" i18n-aria-label />
        </label>
        <button type="button" nz-button nzType="primary" [disabled]="!canUpload()" (click)="upload()">
          @if (uploading()) {
            <span i18n>{{ i18n.t('Đang tải lên…') }}</span>
          } @else {
            <span i18n>{{ i18n.t('Tải lên và nhập') }}</span>
          }
        </button>
      </div>
    </section>

    @if (job(); as j) {
      <section class="card" aria-live="polite" aria-labelledby="job-title">
        <div class="card__head">
          <h2 class="card__title" id="job-title" i18n>{{ i18n.t('Lần nhập hiện tại') }}</h2>
          <span class="xnk-status" [ngClass]="'xnk-status--' + tone(j)">{{ statusText(j) }}</span>
        </div>
        <div
          class="bar"
          role="progressbar"
          [attr.aria-label]="i18n.t('Tiến độ nhập')"
         i18n-aria-label
          [attr.aria-valuenow]="progress(j)"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div class="bar__fill" [style.width.%]="progress(j)"></div>
        </div>
        <p class="summary xnk-num">{{ summary(j) }}</p>
        @if (j.status === 'FAILED') {
          <p class="error" role="alert" i18n>{{ i18n.t('Job nhập thất bại. Xem các dòng lỗi bên dưới hoặc thử nhập lại.') }}</p>
        }
      </section>
    }

    @if (job() && errorPage(); as page) {
      <section class="card" aria-labelledby="errors-title">
        <div class="card__head">
          <h2 class="card__title" id="errors-title" i18n>{{ i18n.t('Dòng lỗi') }}</h2>
          <span class="muted xnk-num">{{ page.totalItems | number }} {{ i18n.t('dòng') }}</span>
        </div>
        <div class="table-wrap">
          <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
            <thead>
              <tr>
                <th scope="col" class="num" i18n>{{ i18n.t('Dòng') }}</th>
                <th scope="col" i18n>{{ i18n.t('Trường') }}</th>
                <th scope="col" i18n>{{ i18n.t('Lý do') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of errorRows(); track row.key) {
                <tr>
                  <td class="num xnk-num">{{ row.rowNo }}</td>
                  <td>{{ row.field }}</td>
                  <td style="white-space: normal">{{ row.message }}</td>
                </tr>
              } @empty {
                <tr><td colspan="3" class="muted" i18n>{{ i18n.t('Không có dòng lỗi.') }}</td></tr>
              }
            </tbody>
          </nz-table>
        </div>
        <div class="pager">
          <button nz-button nzType="default" type="button" [disabled]="errorPageNo() === 0 || errorsLoading()" (click)="errorPageNo.set(errorPageNo() - 1); loadErrors()" i18n>{{ i18n.t('Trước') }}</button>
          <button nz-button nzType="default" type="button" [disabled]="!hasNextErrorPage(page) || errorsLoading()" (click)="errorPageNo.set(errorPageNo() + 1); loadErrors()" i18n>Sau</button>
        </div>
      </section>
    }

    <section class="card" aria-labelledby="history-title">
      <div class="card__head">
        <h2 class="card__title" id="history-title" i18n>{{ i18n.t('Các lần nhập gần đây') }}</h2>
      </div>
      <div class="table-wrap">
        <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
          <thead>
            <tr>
              <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
              <th scope="col" class="num" i18n>{{ i18n.t('Tổng dòng') }}</th>
              <th scope="col" class="num" i18n>{{ i18n.t('Hợp lệ') }}</th>
              <th scope="col" class="num" i18n>{{ i18n.t('Lỗi') }}</th>
              <th scope="col"><span class="muted" i18n>{{ i18n.t('Thao tác') }}</span></th>
            </tr>
          </thead>
          <tbody>
            @for (h of history(); track h.id) {
              <tr>
                <td><span class="xnk-status" [ngClass]="'xnk-status--' + tone(h)">{{ statusText(h) }}</span></td>
                <td class="num xnk-num">{{ h.totalRows ?? 0 | number }}</td>
                <td class="num xnk-num">{{ h.okRows ?? 0 | number }}</td>
                <td class="num xnk-num">{{ h.errorRows ?? 0 | number }}</td>
                <td><button type="button" nz-button nzType="link" (click)="select(h)" i18n>{{ i18n.t('Xem lỗi') }}</button></td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="muted" i18n>{{ i18n.t('Chưa có lần nhập nào.') }}</td></tr>
            }
          </tbody>
        </nz-table>
      </div>
    </section>
  `,
})
export class OrderImportComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(TRADE_API);
  private readonly destroyRef = inject(DestroyRef);

  readonly file = signal<File | null>(null);
  readonly fileProblem = signal<ImportFileProblem | null>(null);
  readonly uploading = signal(false);
  readonly uploadError = signal<string | null>(null);
  /** Khóa idempotency của tệp đang chọn: thử lại cùng tệp dùng cùng khóa. */
  private uploadKey: string | null = null;

  readonly job = signal<OrderImportJob | null>(null);
  readonly errorPage = signal<OrderImportErrorPage | null>(null);
  readonly errorPageNo = signal(0);
  readonly errorsLoading = signal(false);
  readonly history = signal<OrderImportJob[]>([]);

  readonly errorRows = computed(() => errorRowsView(this.errorPage()?.items ?? []));
  readonly canUpload = computed(() => !!this.file() && !this.fileProblem() && !this.uploading());
  readonly fileSizeText = computed(() => {
    const f = this.file();
    if (!f) return '';
    return f.size < 1024 * 1024 ? `${Math.max(1, Math.round(f.size / 1024))} KB` : `${(f.size / (1024 * 1024)).toFixed(1)} MB`;
  });

  private poll: Subscription | null = null;

  ngOnInit(): void {
    this.loadHistory();
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.[0] ?? null;
    input.value = '';
    this.uploadError.set(null);
    this.uploadKey = null;
    this.file.set(chosen);
    this.fileProblem.set(chosen ? validateImportFile(chosen) : null);
  }

  upload(): void {
    const f = this.file();
    if (!f || !this.canUpload()) return;
    this.uploadKey ??= crypto.randomUUID();
    this.uploading.set(true);
    this.uploadError.set(null);
    this.api.startOrderImport(f, this.uploadKey).subscribe({
      next: (job) => {
        this.uploading.set(false);
        this.file.set(null);
        this.uploadKey = null;
        this.select(job);
        this.loadHistory();
      },
      error: (err: { httpStatus?: number }) => {
        this.uploading.set(false);
        this.uploadError.set(importUploadMessage(err.httpStatus));
      },
    });
  }

  /** Mở một job: hiện tiến độ, nạp trang lỗi đầu tiên, và theo dõi tới khi xong. */
  select(job: OrderImportJob): void {
    this.stopPolling();
    this.job.set(job);
    this.errorPageNo.set(0);
    this.errorPage.set(null);
    if (isImportTerminal(job.status)) {
      this.loadErrors();
    } else {
      this.startPolling(job.id);
    }
  }

  loadErrors(): void {
    const j = this.job();
    if (!j) return;
    this.errorsLoading.set(true);
    this.api.listOrderImportErrors(j.id, this.errorPageNo(), ERROR_PAGE_SIZE).subscribe({
      next: (page) => {
        this.errorPage.set(page);
        this.errorsLoading.set(false);
      },
      error: () => this.errorsLoading.set(false),
    });
  }

  hasNextErrorPage(page: OrderImportErrorPage): boolean {
    return (this.errorPageNo() + 1) * page.size < page.totalItems;
  }

  progress(job: OrderImportJob): number {
    return importProgressPercent(job);
  }

  summary(job: OrderImportJob): string {
    return importSummaryText(job);
  }

  statusText(job: OrderImportJob): string {
    return importStatusLabel(job.status);
  }

  tone(job: OrderImportJob): string {
    return importStatusTone(job.status);
  }

  problemText(problem: ImportFileProblem): string {
    return importFileMessage(problem);
  }

  private startPolling(id: string): void {
    this.poll = interval(POLL_MS)
      .pipe(
        switchMap(() => this.api.getOrderImport(id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (job) => {
          this.job.set(job);
          if (isImportTerminal(job.status)) {
            this.stopPolling();
            this.loadErrors();
            this.loadHistory();
          }
        },
        error: () => this.stopPolling(),
      });
  }

  private stopPolling(): void {
    this.poll?.unsubscribe();
    this.poll = null;
  }

  private loadHistory(): void {
    this.api.listOrderImports({ limit: 10 }).subscribe({
      next: (page) => this.history.set(page.items),
      error: () => this.history.set([]),
    });
  }
}
