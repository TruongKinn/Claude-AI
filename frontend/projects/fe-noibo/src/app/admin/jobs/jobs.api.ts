import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  JobListResult,
  JobRun,
  JobRunPage,
  JobSchedule,
  JobScheduleChangePage,
  JobScheduleUpdate,
  JobSummary,
  RunFilter,
} from './jobs.logic';

/** Cổng dữ liệu màn hình job định kỳ. Hai cài đặt: HttpJobsApi (gọi finance, logistics và trade) và FixtureJobsApi. */
export interface JobsApi {
  /** Mọi job của mọi service, chưa sắp xếp (dùng mergeJobLists). */
  listJobs(): Observable<JobListResult>;
  listRuns(job: JobSummary, page: number, size: number, filter: RunFilter): Observable<JobRunPage>;
  /** Chạy ngay. Trả về dòng lịch sử vừa ghi; lỗi 409 khi job đang chạy. */
  runNow(job: JobSummary): Observable<JobRun>;
  getSchedule(job: JobSummary): Observable<JobSchedule>;
  /** Sửa lịch; lỗi 422 khi cron, múi giờ sai hoặc chu kỳ quá ngắn. */
  updateSchedule(job: JobSummary, body: JobScheduleUpdate): Observable<JobSchedule>;
  scheduleHistory(job: JobSummary, page: number, size: number): Observable<JobScheduleChangePage>;
}

export const JOBS_API = new InjectionToken<JobsApi>('JOBS_API');
