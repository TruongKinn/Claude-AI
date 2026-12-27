import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import type { JobsApi } from './jobs.api';
import { cronDraftError, runFilterError } from './jobs.logic';
import type {
  JobListResult,
  JobRun,
  JobRunPage,
  JobSchedule,
  JobScheduleChange,
  JobScheduleChangePage,
  JobScheduleUpdate,
  JobSummary,
  RunFilter,
} from './jobs.logic';

const NOW = Date.parse('2026-12-19T02:00:00+07:00');

function run(job: string, minutesAgo: number, status: JobRun['status'], trigger: JobRun['trigger'],
  processed: number | null, failed: number | null, error: string | null): JobRun {
  const started = new Date(NOW - minutesAgo * 60_000).toISOString();
  const finished = new Date(NOW - minutesAgo * 60_000 + 4_000).toISOString();
  return {
    id: `fixture-${job}-${minutesAgo}`,
    jobName: job,
    trigger,
    status,
    startedAt: started,
    finishedAt: status === 'RUNNING' ? null : finished,
    durationMs: status === 'RUNNING' ? null : 4_000,
    processed,
    failed,
    errorMessage: error,
    triggeredBy: trigger === 'MANUAL' ? 'qt.hn' : null,
  };
}

const HISTORY: Record<string, JobRun[]> = {
  'ar-ap-revaluation': [
    run('ar-ap-revaluation', 60 * 25, 'SUCCESS', 'SCHEDULED', 42, 0, null),
    run('ar-ap-revaluation', 60 * 49, 'FAILED', 'SCHEDULED', 39, 2, 'Thiếu tỷ giá gốc của công nợ'),
    run('ar-ap-revaluation', 60 * 3, 'SUCCESS', 'MANUAL', 0, 0, null),
  ],
  'exchange-rate-sync': [
    run('exchange-rate-sync', 60 * 17, 'SUCCESS', 'SCHEDULED', null, null, null),
    run('exchange-rate-sync', 60 * 41, 'SKIPPED', 'MANUAL', null, null, 'Một instance khác đang giữ khóa'),
  ],
  'malware-scan-pending': [
    run('malware-scan-pending', 2, 'SUCCESS', 'SCHEDULED', 3, null, null),
  ],
};

interface FixtureJob {
  name: string;
  displayName: string;
  service: string;
  defaultCron: string;
  defaultTimeZone: string;
  manualRunnable: boolean;
}

const DEFINITIONS: FixtureJob[] = [
  {
    name: 'exchange-rate-sync',
    displayName: 'Đồng bộ tỷ giá',
    service: 'finance-service',
    defaultCron: '0 0 9 * * *',
    defaultTimeZone: 'Asia/Ho_Chi_Minh',
    manualRunnable: true,
  },
  {
    name: 'ar-ap-revaluation',
    displayName: 'Đánh giá lại công nợ AR/AP',
    service: 'finance-service',
    defaultCron: '0 0 1 * * *',
    defaultTimeZone: 'Asia/Ho_Chi_Minh',
    manualRunnable: true,
  },
  {
    name: 'malware-scan-pending',
    displayName: 'Quét mã độc chứng từ',
    service: 'logistics-service',
    defaultCron: '*/5 * * * * *',
    defaultTimeZone: 'Asia/Ho_Chi_Minh',
    manualRunnable: false,
  },
  {
    name: 'debt-due-reminder',
    displayName: 'Nhắc hạn công nợ',
    service: 'finance-service',
    defaultCron: '0 0 8 * * *',
    defaultTimeZone: 'Asia/Ho_Chi_Minh',
    manualRunnable: true,
  },
  {
    name: 'container-free-time-reminder',
    displayName: 'Nhắc phí lưu container',
    service: 'logistics-service',
    defaultCron: '0 0 8 * * *',
    defaultTimeZone: 'Asia/Ho_Chi_Minh',
    manualRunnable: true,
  },
  {
    name: 'lc-deadline-reminder',
    displayName: 'Nhắc hạn L/C',
    service: 'trade-service',
    defaultCron: '0 0 8 * * *',
    defaultTimeZone: 'Asia/Ho_Chi_Minh',
    manualRunnable: true,
  },
];

/** Trạng thái lịch trong bộ nhớ của bản mẫu (không lưu ra đâu). */
const SCHEDULES: Record<string, { cron: string; timeZone: string; enabled: boolean; updatedBy: string | null;
  updatedAt: string | null }> = {};
const CHANGES: Record<string, JobScheduleChange[]> = {};

for (const def of DEFINITIONS) {
  SCHEDULES[def.name] = {
    cron: def.defaultCron,
    timeZone: def.defaultTimeZone,
    enabled: true,
    updatedBy: null,
    updatedAt: null,
  };
  CHANGES[def.name] = [];
}

function definition(name: string): FixtureJob {
  const def = DEFINITIONS.find((d) => d.name === name);
  if (!def) {
    throw new Error(`Không có job ${name}`);
  }
  return def;
}

/** Thời điểm chạy kế tiếp của bản mẫu: cố định cho dễ đọc, không tính theo cron thật. */
function fixtureNextRun(enabled: boolean): string | null {
  return enabled ? new Date(NOW + 6 * 3_600_000).toISOString() : null;
}

function consecutiveFailures(name: string): number {
  let streak = 0;
  for (const item of HISTORY[name] ?? []) {
    if (item.status === 'SUCCESS') {
      break;
    }
    if (item.status === 'FAILED') {
      streak++;
    }
  }
  return streak;
}

const FIXTURE_THRESHOLD = 3;

function summaryOf(name: string): JobSummary {
  const def = definition(name);
  const schedule = SCHEDULES[name];
  const streak = consecutiveFailures(name);
  return {
    name,
    displayName: def.displayName,
    service: def.service,
    cron: schedule.cron,
    timeZone: schedule.timeZone,
    enabled: schedule.enabled,
    defaultCron: def.defaultCron,
    manualRunnable: def.manualRunnable,
    running: false,
    lastRun: HISTORY[name]?.[0] ?? null,
    consecutiveFailures: streak,
    failureAlert: streak >= FIXTURE_THRESHOLD,
    nextRunAt: fixtureNextRun(schedule.enabled),
  };
}

function scheduleOf(name: string): JobSchedule {
  const def = definition(name);
  const schedule = SCHEDULES[name];
  return {
    name,
    cron: schedule.cron,
    timeZone: schedule.timeZone,
    enabled: schedule.enabled,
    updatedBy: schedule.updatedBy,
    updatedAt: schedule.updatedAt,
    defaultCron: def.defaultCron,
    defaultTimeZone: def.defaultTimeZone,
    nextRunAt: fixtureNextRun(schedule.enabled),
  };
}

function matchesFilter(item: JobRun, filter: RunFilter): boolean {
  if (filter.status && item.status !== filter.status) {
    return false;
  }
  const started = Date.parse(item.startedAt);
  if (filter.fromDate && started < Date.parse(`${filter.fromDate}T00:00:00`)) {
    return false;
  }
  if (filter.toDate && started >= Date.parse(`${filter.toDate}T00:00:00`) + 86_400_000) {
    return false;
  }
  return true;
}

/** Dữ liệu mẫu cho <meta name="xnk-data-source" content="fixture">. Không gọi mạng; sửa lịch chỉ lưu trong bộ nhớ. */
@Injectable()
export class FixtureJobsApi implements JobsApi {
  listJobs(): Observable<JobListResult> {
    return of({ jobs: DEFINITIONS.map((d) => summaryOf(d.name)), unavailableServices: [] });
  }

  listRuns(job: JobSummary, page: number, size: number, filter: RunFilter): Observable<JobRunPage> {
    const error = runFilterError(filter);
    if (error) {
      return throwError(() => new Error(error));
    }
    const all = (HISTORY[job.name] ?? []).filter((item) => matchesFilter(item, filter));
    const items = all.slice(page * size, page * size + size);
    return of({ items, page, size, totalItems: all.length });
  }

  runNow(job: JobSummary): Observable<JobRun> {
    if (!definition(job.name).manualRunnable) {
      return throwError(() => new Error('Job không cho chạy thủ công'));
    }
    const fresh = run(job.name, 0, 'SUCCESS', 'MANUAL', 0, 0, null);
    (HISTORY[job.name] ??= []).unshift(fresh);
    return of(fresh);
  }

  getSchedule(job: JobSummary): Observable<JobSchedule> {
    return of(scheduleOf(job.name));
  }

  updateSchedule(job: JobSummary, body: JobScheduleUpdate): Observable<JobSchedule> {
    const formError = cronDraftError(body.cron);
    if (formError) {
      return throwError(() => new Error(formError));
    }
    const current = SCHEDULES[job.name];
    const cron = body.cron.trim();
    const changed = current.cron !== cron || current.timeZone !== body.timeZone || current.enabled !== body.enabled;
    if (changed) {
      const now = new Date().toISOString();
      CHANGES[job.name].unshift({
        id: `fixture-change-${CHANGES[job.name].length + 1}`,
        jobName: job.name,
        oldCron: current.cron,
        newCron: cron,
        oldTimeZone: current.timeZone,
        newTimeZone: body.timeZone,
        oldEnabled: current.enabled,
        newEnabled: body.enabled,
        changedBy: 'qt.hn',
        changedAt: now,
        reason: body.reason,
      });
      SCHEDULES[job.name] = { ...current, cron, timeZone: body.timeZone, enabled: body.enabled, updatedBy: 'qt.hn',
        updatedAt: now };
    }
    return of(scheduleOf(job.name));
  }

  scheduleHistory(job: JobSummary, page: number, size: number): Observable<JobScheduleChangePage> {
    const all = CHANGES[job.name] ?? [];
    return of({ items: all.slice(page * size, page * size + size), page, size, totalItems: all.length });
  }
}
