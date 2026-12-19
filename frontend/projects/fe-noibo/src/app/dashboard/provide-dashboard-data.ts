import type { Provider } from '@angular/core';
import type { MasterDataSource } from '../master-data/provide-master-data';
import { DASHBOARD_DATA_API } from './dashboard-data.api';
import { FixtureDashboardDataApi } from './fixture-dashboard-data.api';
import { HttpDashboardDataApi } from './http-dashboard-data.api';

/** Cùng nguồn với danh mục: <meta name="xnk-data-source">. */
export function provideDashboardData(source: MasterDataSource): Provider[] {
  return [{ provide: DASHBOARD_DATA_API, useClass: source === 'fixture' ? FixtureDashboardDataApi : HttpDashboardDataApi }];
}
