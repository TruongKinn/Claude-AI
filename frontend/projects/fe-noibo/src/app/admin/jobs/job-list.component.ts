import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { DatePipe, NgClass } from '@angular/common';
import {
  Component,
  DestroyRef,
  OnInit,
  TemplateRef,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalRef, NzModalService } from 'ng-zorro-antd/modal';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  HasPermissionDirective,
  TopbarComponent,
  XnkDatePickerComponent,
  XnkI18n,
  XnkIconComponent,
  serverValidationDetail,
} from 'shared-ui';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { JOBS_API } from './jobs.api';
import {
  CRON_EXAMPLES,
  EMPTY_RUN_FILTER,
  JOB_HISTORY_PAGE_SIZE,
  RUN_STATUSES,
  canRunNow,
  cronDraftError,
  enabledLabel,
  formatCount,
  formatDuration,
  runFilterError,
  runStatusLabel,
  runStatusTone,
  scheduleText,
  serviceLabel,
  shortError,
  timeZoneChoices,
  triggerLabel,
} from './jobs.logic';
import type {
  JobRun,
  JobRunStatus,
  JobSchedule,
  JobScheduleChange,
  JobSummary,
  RunFilter,
} from './jobs.logic';

const JOB_STYLES = `
  .job-name { font-weight: 500; }
  .muted { color: var(--xnk-text-muted); }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: var(--xnk-text-sm); }
  .notice { margin: 0 0 var(--xnk-space-3); padding: 10px 14px; border-radius: 8px; border: 1px solid var(--xnk-rule); }
  .notice--ok { background: var(--xnk-status-approved-bg); color: var(--xnk-status-approved-fg); }
  .notice--error { background: var(--xnk-status-rejected-bg); color: var(--xnk-status-rejected-fg); }
  .section-title { margin: var(--xnk-space-5) 0 var(--xnk-space-2); font-size: var(--xnk-text-lg); font-weight: 600; }
  .hint { margin: 0 0 var(--xnk-space-2); color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .pager .muted { margin-right: auto; align-self: center; }
  button[aria-pressed='true'] { border-color: var(--xnk-harbor); color: var(--xnk-harbor); }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  .editor { margin: var(--xnk-space-3) 0; padding: var(--xnk-space-3); border: 1px solid var(--xnk-rule); border-radius: 8px; }
  .field-error { color: var(--xnk-status-rejected-fg); font-size: var(--xnk-text-sm); margin: 4px 0 0; }
  .filters { display: flex; flex-wrap: wrap; gap: var(--xnk-space-2); align-items: end; margin: var(--xnk-space-2) 0; }
  .filters label { display: grid; gap: 4px; font-size: var(--xnk-text-sm); }
  .alert-list { margin: 0 0 var(--xnk-space-3); padding-left: 18px; }
  .actions { white-space: nowrap; }
  .actions button + button { margin-left: 6px; }
  .btn-icon { display: inline-block; width: 16px; height: 16px; vertical-align: middle; }
  .btn-icon.flip { transform: rotate(180deg); }
  .icon-only { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 0; }
  .filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--xnk-space-3); margin-bottom: var(--xnk-space-3); }
  .filter-field { display: flex; flex-direction: column; gap: 4px; min-width: 200px; font-size: var(--xnk-text-sm); }
  .filter-control { width: 100%; }
  .filter-buttons { display: flex; gap: 8px; }
  .history-pager { margin-top: var(--xnk-space-3); text-align: right; }
  .nowrap { white-space: nowrap; }
  .editor-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--xnk-space-4); }
  .field-label { display: block; margin: var(--xnk-space-3) 0 6px; font-size: var(--xnk-text-sm); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .chips nz-tag { margin: 0; cursor: pointer; user-select: none; }
  .full { width: 100%; }
  .enabled-row { margin-top: 12px; }
  .editor-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: var(--xnk-space-4); }
  @media (max-width: 720px) { .editor-grid { grid-template-columns: 1fr; } }
`;

/**
 * Màn hình cấu hình job định kỳ (quản trị). Yêu cầu user:manage (chỉ QUAN_TRI): backend trả 403 cho người khác,
 * còn route, nút sửa lịch và nút "Chạy ngay" chỉ là lớp giao diện. Chuỗi giao diện đi qua XnkI18n.t().
 */
@Component({
  selector: 'xnk-job-list-page',
  imports: [
    NgbTooltip,
    DatePipe,
    NgClass,
    FormsModule,
    TopbarComponent,
    HasPermissionDirective,
    XnkIconComponent,
    XnkDatePickerComponent,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzPaginationModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  styles: [LIST_PAGE_STYLES, JOB_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[t('Quản trị'), t('Job định kỳ')]" />

    <h1 class="page-title">{{ t('Job định kỳ') }}</h1>
    <p class="sub">
      {{
        t(
          'Lịch chạy có thể sửa, lần chạy gần nhất và lịch sử của các job nền. Đổi lịch có hiệu lực ngay, không cần khởi động lại.'
        )
      }}
    </p>

    @if (error()) {
      <p class="state error" role="alert">{{ t('Không tải được danh sách job. Thử lại sau.') }}</p>
    }
    @if (unavailable().length) {
      <p class="notice notice--error" role="alert">
        {{ t('Không lấy được job của:') }} {{ unavailableLabel() }}.
        {{ t('Các job còn lại vẫn hiển thị.') }}
      </p>
    }
    @if (alerting().length) {
      <div class="notice notice--error" role="alert">
        <strong>{{ t('Cảnh báo: job thất bại liên tiếp') }}</strong>
        <ul class="alert-list">
          @for (job of alerting(); track job.name) {
            <li>
              {{ job.displayName }}: {{ failureText(job) }}.
              {{ t('Xem lịch sử để biết nguyên nhân.') }}
            </li>
          }
        </ul>
      </div>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col">{{ t('Job') }}</th>
            <th scope="col">{{ t('Service') }}</th>
            <th scope="col">{{ t('Lịch chạy') }}</th>
            <th scope="col">{{ t('Lần gần nhất') }}</th>
            <th scope="col">{{ t('Kết quả') }}</th>
            <th scope="col">{{ t('Thất bại liên tiếp') }}</th>
            <th scope="col">{{ t('Chạy kế tiếp') }}</th>
            <th scope="col">
              <span class="muted">{{ t('Thao tác') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (job of jobs(); track job.name) {
            <tr>
              <td>
                <div class="job-name">{{ job.displayName }}</div>
                <div class="muted mono">{{ job.name }}</div>
              </td>
              <td>
                {{ serviceLabel(job.service) }} <span class="muted mono">{{ job.service }}</span>
              </td>
              <td>
                <div class="mono">{{ job.cron }}</div>
                <div class="muted">{{ job.timeZone }}</div>
                @if (!job.enabled) {
                  <span class="xnk-status xnk-status--cancelled">{{ t('Đã tắt') }}</span>
                }
              </td>
              <td>
                @if (job.lastRun; as r) {
                  {{ r.startedAt | date: 'dd/MM/yyyy HH:mm:ss' }}
                  <span class="muted">({{ t(triggerLabel(r.trigger)) }})</span>
                } @else {
                  <span class="muted">—</span>
                }
              </td>
              <td>
                @if (job.lastRun; as r) {
                  <span class="xnk-status" [ngClass]="'xnk-status--' + runStatusTone(r.status)">{{
                    t(runStatusLabel(r.status))
                  }}</span>
                } @else {
                  <span class="muted">{{ t('Chưa chạy') }}</span>
                }
                @if (job.running) {
                  <span class="xnk-status xnk-status--pending">{{ t('Đang chạy') }}</span>
                }
              </td>
              <td>
                @if (job.failureAlert) {
                  <span class="xnk-status xnk-status--rejected">{{ job.consecutiveFailures }}</span>
                } @else {
                  {{ job.consecutiveFailures }}
                }
              </td>
              <td>
                @if (!job.enabled) {
                  <span class="muted">{{ t('Đã tắt') }}</span>
                } @else if (job.nextRunAt; as next) {
                  {{ next | date: 'dd/MM/yyyy HH:mm:ss' }}
                } @else {
                  <span class="muted">—</span>
                }
              </td>
              <td class="actions">
                <button
                  nz-button
                  nzType="default"
                  type="button"
                  class="icon-only"
                  [ngbTooltip]="t('Lịch sử')"
                  [attr.aria-label]="t('Lịch sử')"
                  [attr.aria-pressed]="selected()?.name === job.name"
                  (click)="showHistory(job)"
                >
                  <xnk-icon class="btn-icon" name="clock" />
                </button>
                <button
                  nz-button
                  nzType="default"
                  *xnkHasPermission="'user:manage'"
                  type="button"
                  class="icon-only"
                  [ngbTooltip]="t('Sửa lịch')"
                  [attr.aria-label]="t('Sửa lịch')"
                  [attr.aria-pressed]="editing()?.name === job.name"
                  (click)="openEditor(job)"
                >
                  <xnk-icon class="btn-icon" name="edit" />
                </button>
                @if (job.manualRunnable) {
                  <button
                    nz-button
                    nzType="primary"
                    *xnkHasPermission="'user:manage'"
                    type="button"
                    class="icon-only"
                    [ngbTooltip]="busyJob() === job.name ? t('Đang chạy…') : t('Chạy ngay')"
                    [attr.aria-label]="busyJob() === job.name ? t('Đang chạy…') : t('Chạy ngay')"
                    [disabled]="!canRunNow(job, true) || busyJob() === job.name"
                    (click)="confirmRun(job)"
                  >
                    <xnk-icon class="btn-icon" name="send" />
                  </button>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="8" class="state">{{ t('Chưa có job nào.') }}</td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <ng-template #editorTpl>
      @if (editing(); as job) {
        <section class="editor" [attr.aria-label]="t('Sửa lịch')">
          <p class="hint">
            {{ t('Mặc định của code') }}: <span class="mono">{{ job.defaultCron }}</span>.
            {{ t('Cron có 6 trường: giây phút giờ ngày tháng thứ. Chu kỳ tối thiểu 5 giây.') }}
          </p>
          <div class="editor-grid">
            <div>
              <label class="field-label" for="job-cron">{{ t('Biểu thức cron') }}</label>
              <input
                nz-input
                id="job-cron"
                class="mono"
                [ngModel]="draftCron()"
                (ngModelChange)="draftCron.set($event)"
                [attr.aria-invalid]="!!draftError()"
              />
              @if (draftError(); as err) {
                <p class="field-error" role="alert">{{ t(err) }}</p>
              }
              <div class="chips" role="group" [attr.aria-label]="t('Mẫu cron')">
                @for (ex of cronExamples; track ex.expression) {
                  <nz-tag
                    nzColor="default"
                    [ngbTooltip]="ex.expression"
                    (click)="draftCron.set(ex.expression)"
                    >{{ t(ex.label) }}</nz-tag
                  >
                }
              </div>
            </div>
            <div>
              <label class="field-label" for="job-tz">{{ t('Múi giờ') }}</label>
              <nz-select
                id="job-tz"
                class="full"
                [ngModel]="draftTimeZone()"
                (ngModelChange)="draftTimeZone.set($event)"
              >
                @for (tz of timeZones(); track tz) {
                  <nz-option [nzValue]="tz" [nzLabel]="tz" />
                }
              </nz-select>
              <div class="enabled-row">
                <label
                  nz-checkbox
                  [ngModel]="draftEnabled()"
                  (ngModelChange)="draftEnabled.set($event)"
                  >{{ t('Bật lịch') }}</label
                >
              </div>
            </div>
          </div>
          <label class="field-label" for="job-reason">{{
            t('Lý do thay đổi (không bắt buộc, ghi vào lịch sử)')
          }}</label>
          <textarea
            nz-input
            id="job-reason"
            maxlength="300"
            rows="2"
            [ngModel]="draftReason()"
            (ngModelChange)="draftReason.set($event)"
          ></textarea>
          @if (formError(); as err) {
            <p class="field-error" role="alert">{{ err }}</p>
          }
          <p class="hint">
            {{ t('Lịch hiện hành') }}:
            <span class="mono">{{ scheduleText(job.cron, job.timeZone) }}</span> ·
            {{ enabledLabel(job.enabled) }}
          </p>
          <div class="editor-actions">
            <button
              nz-button
              nzType="primary"
              type="button"
              [nzLoading]="saving()"
              [disabled]="saving() || !!draftError()"
              (click)="confirmSave(job)"
            >
              {{ saving() ? t('Đang lưu…') : t('Lưu lịch') }}
            </button>
            <button
              nz-button
              type="button"
              [disabled]="saving()"
              (click)="resetDraftToDefault(job)"
            >
              {{ t('Khôi phục mặc định') }}
            </button>
            <button nz-button type="button" [disabled]="saving()" (click)="closeEditor()">
              {{ t('Hủy') }}
            </button>
          </div>
        </section>
      }
    </ng-template>

    <ng-template #historyTpl>
      <ng-template #totalTpl let-total>{{ total }} {{ t('lần') }}</ng-template>
      @if (selected(); as job) {
        @if (!job.manualRunnable) {
          <p class="hint">
            {{
              t(
                'Job này chạy liên tục nên chỉ ghi các lượt có tệp được xử lý hoặc có lỗi. Không cho chạy thủ công.'
              )
            }}
          </p>
        }
        <h3 class="section-title">{{ t('Lịch sử chạy') }}</h3>
        <div class="filters" role="search" [attr.aria-label]="t('Lọc lịch sử chạy')">
          <div class="filter-field">
            <span>{{ t('Trạng thái') }}</span>
            <nz-select
              class="filter-control"
              [ngModel]="filterDraft().status ?? ''"
              (ngModelChange)="setFilter('status', $event || null)"
            >
              <nz-option [nzValue]="''" [nzLabel]="t('Tất cả')" />
              @for (s of statuses; track s) {
                <nz-option [nzValue]="s" [nzLabel]="t(runStatusLabel(s))" />
              }
            </nz-select>
          </div>
          <div class="filter-field">
            <span>{{ t('Từ ngày') }}</span>
            <xnk-date-picker
              class="filter-control"
              [ngModel]="filterDraft().fromDate ?? ''"
              (ngModelChange)="setFilter('fromDate', $event || null)"
            />
          </div>
          <div class="filter-field">
            <span>{{ t('Đến ngày') }}</span>
            <xnk-date-picker
              class="filter-control"
              [ngModel]="filterDraft().toDate ?? ''"
              (ngModelChange)="setFilter('toDate', $event || null)"
            />
          </div>
          <div class="filter-buttons">
            <button
              nz-button
              nzType="primary"
              type="button"
              [disabled]="!!filterError()"
              (click)="applyFilter()"
            >
              {{ t('Áp dụng') }}
            </button>
            <button nz-button type="button" (click)="clearFilter()">{{ t('Xóa lọc') }}</button>
          </div>
        </div>
        @if (filterError(); as err) {
          <p class="field-error" role="alert">{{ err }}</p>
        }
        @if (runsError()) {
          <p class="state error" role="alert">{{ t('Không tải được lịch sử. Thử lại sau.') }}</p>
        }
        <nz-table
          #runsTable
          [nzData]="runs()"
          [nzLoading]="runsLoading()"
          [nzFrontPagination]="false"
          [nzShowPagination]="false"
          nzSize="small"
          [nzNoResult]="t('Chưa có lần chạy nào khớp bộ lọc.')"
          [attr.aria-label]="i18n.t('Lịch sử chạy')"
        >
          <thead>
            <tr>
              <th>{{ t('Bắt đầu') }}</th>
              <th>{{ t('Kết thúc') }}</th>
              <th>{{ t('Thời lượng') }}</th>
              <th>{{ t('Nguồn') }}</th>
              <th>{{ t('Trạng thái') }}</th>
              <th class="num">{{ t('Xử lý') }}</th>
              <th class="num">{{ t('Lỗi') }}</th>
              <th>{{ t('Thông báo lỗi') }}</th>
              <th>{{ t('Người chạy') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of runs(); track r.id) {
              <tr>
                <td class="nowrap">{{ r.startedAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                <td class="nowrap">
                  {{ r.finishedAt ? (r.finishedAt | date: 'dd/MM/yyyy HH:mm:ss') : '—' }}
                </td>
                <td>{{ formatDuration(r.durationMs) }}</td>
                <td>{{ t(triggerLabel(r.trigger)) }}</td>
                <td>
                  <span class="xnk-status" [ngClass]="'xnk-status--' + runStatusTone(r.status)">{{
                    t(runStatusLabel(r.status))
                  }}</span>
                </td>
                <td class="num">{{ formatCount(r.processed) }}</td>
                <td class="num">{{ formatCount(r.failed) }}</td>
                <td>
                  <span [ngbTooltip]="r.errorMessage ?? ''">{{ shortError(r.errorMessage) }}</span>
                </td>
                <td>{{ r.triggeredBy ? r.triggeredBy.slice(0, 8) : '—' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        <nz-pagination
          class="history-pager"
          [nzPageIndex]="runsPage() + 1"
          [nzPageSize]="JOB_HISTORY_PAGE_SIZE"
          [nzTotal]="runsTotal()"
          [nzShowSizeChanger]="false"
          [nzShowTotal]="totalTpl"
          (nzPageIndexChange)="goRunsPage($event)"
        />

        <h3 class="section-title">{{ t('Lịch sử thay đổi lịch') }}</h3>
        @if (changesError()) {
          <p class="state error" role="alert">{{ t('Không tải được lịch sử thay đổi lịch.') }}</p>
        }
        <nz-table
          #changesTable
          [nzData]="changes()"
          [nzLoading]="changesLoading()"
          [nzFrontPagination]="false"
          [nzShowPagination]="false"
          nzSize="small"
          [nzNoResult]="t('Chưa có lần đổi lịch nào.')"
          [attr.aria-label]="i18n.t('Lịch sử thay đổi lịch')"
        >
          <thead>
            <tr>
              <th>{{ t('Thời điểm') }}</th>
              <th>{{ t('Cron cũ') }}</th>
              <th>{{ t('Cron mới') }}</th>
              <th>{{ t('Múi giờ') }}</th>
              <th>{{ t('Bật/tắt') }}</th>
              <th>{{ t('Người sửa') }}</th>
              <th>{{ t('Lý do') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (c of changes(); track c.id) {
              <tr>
                <td class="nowrap">{{ c.changedAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                <td>{{ c.oldCron ?? '—' }}</td>
                <td>{{ c.newCron }}</td>
                <td>{{ c.oldTimeZone ?? '—' }} → {{ c.newTimeZone }}</td>
                <td>
                  {{ c.oldEnabled === null ? '—' : enabledLabel(c.oldEnabled) }} →
                  {{ enabledLabel(c.newEnabled) }}
                </td>
                <td>{{ c.changedBy ? c.changedBy.slice(0, 8) : '—' }}</td>
                <td>{{ c.reason ?? '—' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        <nz-pagination
          class="history-pager"
          [nzPageIndex]="changesPage() + 1"
          [nzPageSize]="JOB_HISTORY_PAGE_SIZE"
          [nzTotal]="changesTotal()"
          [nzShowSizeChanger]="false"
          [nzShowTotal]="totalTpl"
          (nzPageIndexChange)="goChangesPage($event)"
        />
      }
    </ng-template>
  `,
})
export class JobListComponent implements OnInit {
  private readonly api = inject(JOBS_API);
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(XnkI18n);

  readonly serviceLabel = serviceLabel;
  readonly runStatusLabel = runStatusLabel;
  readonly runStatusTone = runStatusTone;
  readonly triggerLabel = triggerLabel;
  readonly formatCount = formatCount;
  readonly formatDuration = formatDuration;
  readonly shortError = shortError;
  readonly canRunNow = canRunNow;
  readonly enabledLabel = enabledLabel;
  readonly scheduleText = scheduleText;
  readonly cronExamples = CRON_EXAMPLES;
  readonly statuses: readonly JobRunStatus[] = RUN_STATUSES;

  readonly jobs = signal<JobSummary[]>([]);
  readonly alerting = computed(() => this.jobs().filter((j) => j.failureAlert));
  readonly unavailable = signal<string[]>([]);
  readonly unavailableLabel = computed(() => this.unavailable().map(serviceLabel).join(', '));
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly busyJob = signal<string | null>(null);
  readonly notice = signal<{ tone: 'ok' | 'error'; text: string } | null>(null);
  private readonly noticeToast = showStatusNotice(this.notice, (n) => ({
    type: n.tone === 'ok' ? 'success' : 'error',
    text: n.text,
  }));

  readonly selected = signal<JobSummary | null>(null);
  readonly runs = signal<JobRun[]>([]);
  readonly runsTotal = signal(0);
  readonly runsPage = signal(0);
  readonly runsLoading = signal(false);
  readonly runsError = signal(false);
  readonly filterDraft = signal<RunFilter>({ ...EMPTY_RUN_FILTER });
  readonly appliedFilter = signal<RunFilter>({ ...EMPTY_RUN_FILTER });
  readonly filterError = computed(() => runFilterError(this.filterDraft()));

  readonly JOB_HISTORY_PAGE_SIZE = JOB_HISTORY_PAGE_SIZE;

  readonly changes = signal<JobScheduleChange[]>([]);
  readonly changesTotal = signal(0);
  readonly changesPage = signal(0);
  readonly changesLoading = signal(false);
  readonly changesError = signal(false);

  @ViewChild('editorTpl', { static: true }) editorTpl!: TemplateRef<unknown>;
  @ViewChild('historyTpl', { static: true }) historyTpl!: TemplateRef<unknown>;
  private editorRef: NzModalRef | null = null;
  private historyRef: NzModalRef | null = null;
  readonly editing = signal<JobSummary | null>(null);
  readonly draftCron = signal('');
  readonly draftTimeZone = signal('');
  readonly draftEnabled = signal(true);
  readonly draftReason = signal('');
  readonly draftError = computed(() => cronDraftError(this.draftCron()));
  readonly formError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly timeZones = computed(() => timeZoneChoices(this.draftTimeZone() || null));

  ngOnInit(): void {
    this.loadJobs();
  }

  /** Chuỗi giao diện đi qua XnkI18n; giữ ở một chỗ để template ngắn gọn. */
  t(text: string): string {
    return this.i18n.t(text);
  }

  failureText(job: JobSummary): string {
    return `${this.t('Thất bại')} ${job.consecutiveFailures} ${this.t('lần liên tiếp')}`;
  }

  /** Mở hộp thoại lịch sử chạy và lịch sử thay đổi lịch của job. */
  showHistory(job: JobSummary): void {
    this.selected.set(job);
    this.runsPage.set(0);
    this.filterDraft.set({ ...EMPTY_RUN_FILTER });
    this.appliedFilter.set({ ...EMPTY_RUN_FILTER });
    this.changesPage.set(0);
    this.historyRef?.close();
    this.historyRef = this.modal.create({
      nzTitle: `${this.t('Lịch sử')}: ${job.displayName}`,
      nzContent: this.historyTpl,
      nzFooter: null,
      nzWidth: 'min(1200px, 95vw)',
      nzOnCancel: () => this.selected.set(null),
    });
    this.loadRuns();
    this.loadChanges();
  }

  closeHistory(): void {
    this.historyRef?.close();
    this.selected.set(null);
  }

  setFilter(key: keyof RunFilter, value: string | null): void {
    this.filterDraft.update((f) => ({ ...f, [key]: value }));
  }

  applyFilter(): void {
    if (this.filterError()) {
      return;
    }
    this.appliedFilter.set({ ...this.filterDraft() });
    this.runsPage.set(0);
    this.loadRuns();
  }

  clearFilter(): void {
    this.filterDraft.set({ ...EMPTY_RUN_FILTER });
    this.appliedFilter.set({ ...EMPTY_RUN_FILTER });
    this.runsPage.set(0);
    this.loadRuns();
  }

  /** Nhận số trang 1-based từ nz-pagination. */
  goRunsPage(page: number): void {
    this.runsPage.set(page - 1);
    this.loadRuns();
  }

  goChangesPage(page: number): void {
    this.changesPage.set(page - 1);
    this.loadChanges();
  }

  confirmRun(job: JobSummary): void {
    this.modal.confirm({
      nzTitle: this.t('Chạy job "{name}" ngay?').replace('{name}', job.displayName),
      nzContent: this.t(
        'Job sẽ chạy ngay trên máy chủ, song song với lịch đã đặt nếu lịch đến đúng lúc. Kết quả được ghi vào lịch sử.',
      ),
      nzOkText: this.t('Chạy ngay'),
      nzCancelText: this.t('Hủy'),
      nzOnOk: () => this.run(job),
    });
  }

  /** Mở hộp thoại sửa lịch. Nội dung là ng-template #editorTpl; nháp được nạp lại từ máy chủ. */
  openEditor(job: JobSummary): void {
    this.editing.set(job);
    this.formError.set(null);
    this.notice.set(null);
    this.draftCron.set(job.cron);
    this.draftTimeZone.set(job.timeZone);
    this.draftEnabled.set(job.enabled);
    this.draftReason.set('');
    this.editorRef = this.modal.create({
      nzTitle: `${this.t('Sửa lịch')}: ${job.displayName}`,
      nzContent: this.editorTpl,
      nzFooter: null,
      nzWidth: 720,
      nzOnCancel: () => this.editing.set(null),
    });
    this.api
      .getSchedule(job)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (schedule) => this.fillDraft(schedule),
        error: () => this.formError.set(this.t('Không tải được lịch hiện hành.')),
      });
  }

  closeEditor(): void {
    this.editorRef?.close();
    this.editing.set(null);
    this.formError.set(null);
  }

  /** Đặt lại nháp về lịch mặc định của code (lấy từ máy chủ); chưa lưu cho tới khi bấm "Lưu lịch". */
  resetDraftToDefault(job: JobSummary): void {
    this.formError.set(null);
    this.api
      .getSchedule(job)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (schedule) => {
          this.draftCron.set(schedule.defaultCron);
          this.draftTimeZone.set(schedule.defaultTimeZone);
          this.draftEnabled.set(true);
        },
        error: () => this.formError.set(this.t('Không tải được lịch mặc định.')),
      });
  }

  /** Hộp xác nhận trước khi lưu: ghi rõ lịch cũ và lịch mới. */
  confirmSave(job: JobSummary): void {
    if (this.draftError()) {
      return;
    }
    const cron = this.draftCron().trim();
    const tz = this.draftTimeZone();
    const from = scheduleText(job.cron, job.timeZone);
    const to = scheduleText(cron, tz);
    this.modal.confirm({
      nzTitle: this.t('Xác nhận đổi lịch "{name}"?').replace('{name}', job.displayName),
      nzContent: `${this.t('Từ')}: ${from} (${enabledLabel(job.enabled)})\n${this.t('Thành')}: ${to} (${enabledLabel(this.draftEnabled())})\n${this.t('Lịch mới có hiệu lực ngay.')}`,
      nzOkText: this.t('Lưu lịch'),
      nzCancelText: this.t('Hủy'),
      nzOnOk: () => this.saveSchedule(job),
    });
  }

  private saveSchedule(job: JobSummary): void {
    this.saving.set(true);
    this.formError.set(null);
    const reason = this.draftReason().trim();
    this.api
      .updateSchedule(job, {
        cron: this.draftCron().trim(),
        timeZone: this.draftTimeZone(),
        enabled: this.draftEnabled(),
        reason: reason === '' ? null : reason,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (schedule) => {
          this.saving.set(false);
          this.fillDraft(schedule);
          this.notice.set({
            tone: 'ok',
            text: `${this.t('Đã lưu lịch')} "${job.displayName}": ${scheduleText(schedule.cron, schedule.timeZone)}, ${enabledLabel(schedule.enabled).toLowerCase()}. ${this.t('Có hiệu lực ngay.')}`,
          });
          this.editorRef?.close();
          this.editing.set(null);
          this.loadJobs();
          if (this.selected()?.name === job.name) {
            this.changesPage.set(0);
            this.loadChanges();
          }
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.formError.set(
            serverValidationDetail(err) ?? this.t('Không lưu được lịch. Thử lại sau.'),
          );
        },
      });
  }

  private fillDraft(schedule: JobSchedule): void {
    this.draftCron.set(schedule.cron);
    this.draftTimeZone.set(schedule.timeZone);
    this.draftEnabled.set(schedule.enabled);
  }

  private loadJobs(): void {
    this.loading.set(true);
    this.error.set(false);
    this.api
      .listJobs()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ jobs, unavailableServices }) => {
          this.jobs.set(jobs);
          this.unavailable.set(unavailableServices);
          this.loading.set(false);
          const current = this.selected();
          if (current) {
            this.selected.set(jobs.find((j) => j.name === current.name) ?? null);
          }
        },
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }

  private loadRuns(): void {
    const job = this.selected();
    if (!job) {
      return;
    }
    this.runsLoading.set(true);
    this.runsError.set(false);
    this.api
      .listRuns(job, this.runsPage(), JOB_HISTORY_PAGE_SIZE, this.appliedFilter())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.runs.set(page.items);
          this.runsTotal.set(page.totalItems);
          this.runsLoading.set(false);
        },
        error: () => {
          this.runs.set([]);
          this.runsLoading.set(false);
          this.runsError.set(true);
        },
      });
  }

  private loadChanges(): void {
    const job = this.selected();
    if (!job) {
      return;
    }
    this.changesLoading.set(true);
    this.changesError.set(false);
    this.api
      .scheduleHistory(job, this.changesPage(), JOB_HISTORY_PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.changes.set(page.items);
          this.changesTotal.set(page.totalItems);
          this.changesLoading.set(false);
        },
        error: () => {
          this.changes.set([]);
          this.changesLoading.set(false);
          this.changesError.set(true);
        },
      });
  }

  private run(job: JobSummary): void {
    this.busyJob.set(job.name);
    this.notice.set(null);
    this.api
      .runNow(job)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (run) => {
          this.busyJob.set(null);
          const ok = run.status === 'SUCCESS';
          this.notice.set({
            tone: ok ? 'ok' : 'error',
            text: ok
              ? `${this.t('Đã chạy')} "${job.displayName}": ${formatCount(run.processed)} ${this.t('bản ghi xử lý.')}`
              : `"${job.displayName}" ${this.t('kết thúc với trạng thái')} ${this.t(runStatusLabel(run.status)).toLowerCase()}: ${shortError(run.errorMessage, 200)}`,
          });
          this.selected.set(job);
          this.runsPage.set(0);
          this.loadJobs();
          this.loadRuns();
        },
        error: (err: unknown) => {
          this.busyJob.set(null);
          const reason = serverValidationDetail(err) ?? this.t('Thử lại sau.');
          this.notice.set({
            tone: 'error',
            text: `${this.t('Không chạy được')} "${job.displayName}". ${reason}`,
          });
          this.loadJobs();
        },
      });
  }
}
