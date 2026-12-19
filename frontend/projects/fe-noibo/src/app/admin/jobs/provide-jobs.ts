import type { Provider } from '@angular/core';
import type { MasterDataSource } from '../../master-data/provide-master-data';
import { HttpJobsApi } from './http-jobs.api';
import { FixtureJobsApi } from './fixture-jobs.api';
import { JOBS_API } from './jobs.api';

/** Cùng nguồn với danh mục: <meta name="xnk-data-source">. */
export function provideJobs(source: MasterDataSource): Provider[] {
  return [{ provide: JOBS_API, useClass: source === 'fixture' ? FixtureJobsApi : HttpJobsApi }];
}
