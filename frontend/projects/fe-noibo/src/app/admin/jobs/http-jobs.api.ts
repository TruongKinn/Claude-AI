import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { catchError, forkJoin, map, of } from 'rxjs';
import type { Observable } from 'rxjs';
import type { JobsApi } from './jobs.api';
import { JOB_SERVICES, jobsBasePath, mergeJobLists, runQueryParams } from './jobs.logic';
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

/**
 * Cài đặt thật: gọi các endpoint .../jobs của finance-service, logistics-service và trade-service (cùng gốc, qua gateway).
 * Lỗi HTTP đi qua problemDetailsInterceptor. Hợp đồng chưa nằm trong openapi sinh sẵn nên gọi HttpClient trực tiếp.
 */
@Injectable()
export class HttpJobsApi implements JobsApi {
  private readonly http = inject(HttpClient);

  /** Một service lỗi không làm hỏng cả danh sách: service đó nằm trong unavailableServices. */
  listJobs(): Observable<JobListResult> {
    const calls = JOB_SERVICES.map((service) =>
      this.http.get<JobSummary[]>(jobsBasePath(service) ?? '').pipe(
        map((jobs) => ({ service, jobs })),
        catchError(() => of({ service, jobs: null })),
      ),
    );
    return forkJoin(calls).pipe(
      map((results) => ({
        jobs: mergeJobLists(results.map((r) => r.jobs ?? [])),
        unavailableServices: results.filter((r) => r.jobs === null).map((r) => r.service),
      })),
    );
  }

  listRuns(job: JobSummary, page: number, size: number, filter: RunFilter): Observable<JobRunPage> {
    let params = new HttpParams().set('page', page).set('size', size);
    for (const [key, value] of Object.entries(runQueryParams(filter))) {
      params = params.set(key, value);
    }
    return this.http.get<JobRunPage>(`${this.path(job)}/runs`, { params });
  }

  runNow(job: JobSummary): Observable<JobRun> {
    return this.http.post<JobRun>(`${this.path(job)}/runs`, null);
  }

  getSchedule(job: JobSummary): Observable<JobSchedule> {
    return this.http.get<JobSchedule>(`${this.path(job)}/schedule`);
  }

  updateSchedule(job: JobSummary, body: JobScheduleUpdate): Observable<JobSchedule> {
    return this.http.put<JobSchedule>(`${this.path(job)}/schedule`, body);
  }

  scheduleHistory(job: JobSummary, page: number, size: number): Observable<JobScheduleChangePage> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<JobScheduleChangePage>(`${this.path(job)}/schedule/history`, { params });
  }

  private path(job: JobSummary): string {
    const base = jobsBasePath(job.service);
    if (!base) {
      throw new Error(`Không biết đường dẫn của service ${job.service}`);
    }
    return `${base}/${encodeURIComponent(job.name)}`;
  }
}
