import { DatePipe, NgClass } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription, timer, switchMap } from 'rxjs';
import { AccessContextStore, HasPermissionDirective, TopbarComponent, XnkDatePickerComponent, xnkT, XnkI18n } from 'shared-ui';
import { PLATFORM_API, type ReportJob, type ReportJobType } from '../platform/platform.api';
import { LIST_PAGE_STYLES } from '../shared/list-page.styles';
import {
  REPORT_TYPES,
  canDownloadReport,
  downloadState,
  isReportActive,
  isValidDateRange,
  reportRequestMessage,
  reportStatusLabel,
  reportStatusTone,
  reportTypeLabel,
} from './report-download.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzSelectModule } from 'ng-zorro-antd/select';

const REFRESH_MS = 5000;

/**
 * Trung tâm báo cáo (report:view để xem, report:export để yêu cầu và tải).
 * Báo cáo lớn chạy nền: yêu cầu xong là rời trang được; danh sách tự cập nhật khi job còn đang chạy.
 * Chỉ tải khi job DONE; URL tải ký trước hiệu lực 60 giây nên được lấy ngay khi bấm.
 */
@Component({
  selector: 'xnk-report-center-page',
  imports: [NzSelectModule, NzTableModule, NzButtonModule, XnkDatePickerComponent, NgClass, DatePipe, FormsModule, HasPermissionDirective, TopbarComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
      nz-select,
      input[nz-input] {
        width: 100%;
      }
    .card {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: 16px 24px;
      margin-bottom: var(--xnk-space-4);
    }
    .card__title {
      margin: 0 0 12px;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .form {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: flex-end;
    }
    .form label {
      display: grid;
      gap: 4px;
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
    }
    .form select,
    .form input {
      padding: 7px 10px;
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius-sm);
      font: inherit;
      color: var(--xnk-text);
      background: var(--xnk-paper);
      min-width: 160px;
    }
    .form select:focus-visible,
    .form input:focus-visible,
    .link-btn:focus-visible,
    .primary-btn:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: 1px;
    }
    .primary-btn:disabled {
      opacity: 0.5;
      cursor: default;
    }
    .error {
      margin: 8px 0 0;
      color: var(--xnk-status-rejected-fg);
      font-size: var(--xnk-text-sm);
    }
    .hint {
      margin: 8px 0 0;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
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
    .muted {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .note {
      margin: 0;
      padding: 16px;
      color: var(--xnk-text-muted);
    }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Quản lý'), i18n.t('Báo cáo')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Báo cáo') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Báo cáo lớn chạy nền và xuất ra XLSX. Bạn có thể làm việc khác trong khi chờ.') }}</p>

    <section *xnkHasPermission="'report:export'" class="card" aria-labelledby="request-title">
      <h2 class="card__title" id="request-title" i18n>{{ i18n.t('Yêu cầu báo cáo mới') }}</h2>
      <form class="form" (ngSubmit)="submit()">
        <label>
          <span i18n>{{ i18n.t('Loại báo cáo') }}</span>
          <nz-select
            name="type"
            [(ngModel)]="type"
            [nzOptions]="typeOptions"
            [attr.aria-label]="i18n.t('Loại báo cáo')"
          />
        </label>
        <label>
          <span i18n>{{ i18n.t('Từ ngày') }}</span>
          <xnk-date-picker name="dateFrom" [(ngModel)]="dateFrom" [ariaLabel]="i18n.t('Từ ngày')" />
        </label>
        <label>
          <span i18n>{{ i18n.t('Đến ngày') }}</span>
          <xnk-date-picker name="dateTo" [(ngModel)]="dateTo" [ariaLabel]="i18n.t('Đến ngày')" />
        </label>
        <button nz-button nzType="primary" type="submit" [disabled]="submitting() || !rangeValid()">
          @if (submitting()) {
            <span i18n>{{ i18n.t('Đang gửi…') }}</span>
          } @else {
            <span i18n>{{ i18n.t('Yêu cầu xuất báo cáo') }}</span>
          }
        </button>
      </form>
      @if (!rangeValid()) {
        <p class="error" role="alert" i18n>{{ i18n.t('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.') }}</p>
      }
      @if (requestError(); as msg) {
        <p class="error" role="alert">{{ msg }}</p>
      }
      <p class="hint" i18n>{{ i18n.t('Báo cáo luôn bị thu hẹp theo phạm vi của bạn (chi nhánh, đối tác, đồng tiền).') }}</p>
    </section>

    @if (loadError()) {
      <p class="error" role="alert" i18n>{{ i18n.t('Không tải được danh sách báo cáo. Thử lại sau.') }}</p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Loại báo cáo') }}</th>
            <th scope="col" i18n>{{ i18n.t('Yêu cầu lúc') }}</th>
            <th scope="col" i18n>{{ i18n.t('Trạng thái') }}</th>
            <th scope="col" i18n>{{ i18n.t('Tải về') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (job of jobs(); track job.id) {
            <tr>
              <td>{{ typeLabel(job.type) }}</td>
              <td class="xnk-num">{{ job.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td>
                <span class="xnk-status" [ngClass]="'xnk-status--' + tone(job)">{{ statusText(job) }}</span>
                @if (job.error) {
                  <div class="muted">{{ job.error }}</div>
                }
              </td>
              <td>
                @switch (state(job)) {
                  @case ('ready') {
                    <button type="button" nz-button nzType="link" (click)="download(job)" [attr.aria-label]="downloadLabel(job)">
                      <span i18n>{{ i18n.t('Tải về') }}</span>
                    </button>
                  }
                  @case ('waiting') {
                    <span class="muted" i18n>{{ i18n.t('Đang xử lý, trang tự cập nhật') }}</span>
                  }
                  @case ('unavailable') {
                    <span class="muted" i18n>{{ i18n.t('Không có tệp để tải') }}</span>
                  }
                  @case ('forbidden') {
                    <span class="muted" i18n>{{ i18n.t('Cần quyền xuất báo cáo') }}</span>
                  }
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="note" i18n>{{ i18n.t('Chưa có báo cáo nào.') }}</td></tr>
          }
        </tbody>
      </nz-table>
    </div>
  `,
})
export class ReportCenterComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PLATFORM_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly types = REPORT_TYPES;
  readonly typeOptions = REPORT_TYPES.map((t) => ({ label: this.typeLabel(t), value: t }));
  type: ReportJobType = 'ORDERS';
  dateFrom = '';
  dateTo = '';

  readonly jobs = signal<ReportJob[]>([]);
  readonly loadError = signal(false);
  readonly submitting = signal(false);
  readonly requestError = signal<string | null>(null);

  private refresh: Subscription | null = null;

  ngOnInit(): void {
    this.load();
  }

  typeLabel(type: string): string {
    return reportTypeLabel(type);
  }

  downloadLabel(job: ReportJob): string {
    return `${xnkT('Tải báo cáo')} ${this.typeLabel(job.type)}`;
  }

  statusText(job: ReportJob): string {
    return reportStatusLabel(job.status);
  }

  tone(job: ReportJob): string {
    return reportStatusTone(job.status);
  }

  state(job: ReportJob) {
    return downloadState(job.status, this.access.hasPermission('report:export'));
  }

  rangeValid(): boolean {
    return isValidDateRange(this.dateFrom, this.dateTo);
  }

  submit(): void {
    if (!this.rangeValid() || this.submitting()) return;
    this.submitting.set(true);
    this.requestError.set(null);
    const body = {
      type: this.type,
      dateFrom: this.dateFrom || undefined,
      dateTo: this.dateTo || undefined,
    };
    this.api.createReportJob(body, crypto.randomUUID()).subscribe({
      next: () => {
        this.submitting.set(false);
        this.load();
      },
      error: (err: { httpStatus?: number }) => {
        this.submitting.set(false);
        this.requestError.set(reportRequestMessage(err.httpStatus));
      },
    });
  }

  /** Lấy URL ký trước ngay khi bấm (hiệu lực 60 giây), rồi mở ở tab mới. */
  download(job: ReportJob): void {
    if (!canDownloadReport(job, this.access.hasPermission('report:export'))) return;
    this.api.getReportDownloadUrl(job.id).subscribe({
      next: (url) => window.open(url, '_blank', 'noopener'),
      error: () => this.requestError.set(xnkT('Không tải được báo cáo. Thử lại sau.')),
    });
  }

  private load(): void {
    this.refresh?.unsubscribe();
    this.api
      .listReportJobs({ limit: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.jobs.set(page.items);
          this.loadError.set(false);
          this.scheduleRefreshIfActive(page.items);
        },
        error: () => this.loadError.set(true),
      });
  }

  /** Khi còn job đang chạy, tải lại định kỳ để trạng thái tự cập nhật. */
  private scheduleRefreshIfActive(items: readonly ReportJob[]): void {
    if (!items.some((j) => isReportActive(j.status))) return;
    this.refresh = timer(REFRESH_MS)
      .pipe(
        switchMap(() => this.api.listReportJobs({ limit: 50 })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (page) => {
          this.jobs.set(page.items);
          this.scheduleRefreshIfActive(page.items);
        },
        error: () => this.loadError.set(true),
      });
  }
}
