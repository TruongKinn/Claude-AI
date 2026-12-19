import { describe, expect, it } from 'vitest';
import { FixtureJobsApi } from './fixture-jobs.api';
import { EMPTY_RUN_FILTER } from './jobs.logic';
import type { JobSummary } from './jobs.logic';

const job = (name: string, manualRunnable: boolean): JobSummary => ({
  name,
  displayName: name,
  service: 'finance-service',
  cron: '0 0 1 * * *',
  timeZone: 'Asia/Ho_Chi_Minh',
  enabled: true,
  defaultCron: '0 0 1 * * *',
  manualRunnable,
  running: false,
  lastRun: null,
  consecutiveFailures: 0,
  failureAlert: false,
  nextRunAt: null,
});

describe('FixtureJobsApi: dữ liệu mẫu', () => {
  it('chạy ngay ghi thêm một lần MANUAL vào lịch sử', async () => {
    const api = new FixtureJobsApi();
    const target = job('ar-ap-revaluation', true);
    const before = await new Promise<number>((resolve) =>
      api.listRuns(target, 0, 10, EMPTY_RUN_FILTER).subscribe((p) => resolve(p.totalItems)),
    );

    const created = await new Promise<{ trigger: string; status: string }>((resolve, reject) =>
      api.runNow(target).subscribe({ next: resolve, error: reject }),
    );
    const after = await new Promise<number>((resolve) =>
      api.listRuns(target, 0, 10, EMPTY_RUN_FILTER).subscribe((p) => resolve(p.totalItems)),
    );

    expect(created.trigger).toBe('MANUAL');
    expect(after).toBe(before + 1);
  });

  it('từ chối chạy job không cho chạy thủ công', async () => {
    const api = new FixtureJobsApi();
    await expect(
      new Promise((resolve, reject) => api.runNow(job('malware-scan-pending', false)).subscribe({ next: resolve, error: reject })),
    ).rejects.toThrow();
  });

  it('phân trang lịch sử đúng số phần tử và tổng', async () => {
    const api = new FixtureJobsApi();
    const page = await new Promise<{ items: unknown[]; totalItems: number }>((resolve) =>
      api.listRuns(job('exchange-rate-sync', true), 0, 1, EMPTY_RUN_FILTER).subscribe(resolve),
    );
    expect(page.items).toHaveLength(1);
    expect(page.totalItems).toBe(2);
  });

  it('lọc lịch sử theo trạng thái', async () => {
    const api = new FixtureJobsApi();
    const page = await new Promise<{ items: { status: string }[]; totalItems: number }>((resolve) =>
      api.listRuns(job('ar-ap-revaluation', true), 0, 10, { ...EMPTY_RUN_FILTER, status: 'FAILED' })
        .subscribe(resolve),
    );
    expect(page.totalItems).toBe(1);
    expect(page.items[0].status).toBe('FAILED');
  });

  it('sửa lịch có hiệu lực trong bản mẫu và ghi một dòng lịch sử; cron sai bị từ chối', async () => {
    const api = new FixtureJobsApi();
    const target = job('ar-ap-revaluation', true);
    await expect(
      new Promise((resolve, reject) =>
        api.updateSchedule(target, { cron: '0 0 1', timeZone: 'Asia/Ho_Chi_Minh', enabled: true, reason: null })
          .subscribe({ next: resolve, error: reject }),
      ),
    ).rejects.toThrow();

    const saved = await new Promise<{ cron: string; enabled: boolean }>((resolve, reject) =>
      api.updateSchedule(target, { cron: '0 30 2 * * *', timeZone: 'Asia/Ho_Chi_Minh', enabled: true, reason: 'Thử' })
        .subscribe({ next: resolve, error: reject }),
    );
    expect(saved.cron).toBe('0 30 2 * * *');

    const history = await new Promise<{ totalItems: number; items: { newCron: string }[] }>((resolve) =>
      api.scheduleHistory(target, 0, 10).subscribe(resolve),
    );
    expect(history.totalItems).toBeGreaterThanOrEqual(1);
    expect(history.items[0].newCron).toBe('0 30 2 * * *');
  });
});
