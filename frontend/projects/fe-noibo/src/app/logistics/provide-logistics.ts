import type { Provider } from '@angular/core';
import type { MasterDataSource } from '../master-data/provide-master-data';
import { FixtureLogisticsApi } from './fixture-logistics.api';
import { GeneratedLogisticsApi } from './generated-logistics.api';
import { LOGISTICS_API } from './logistics.api';

/** Cùng nguồn với danh mục: <meta name="xnk-data-source">. */
export function provideLogistics(source: MasterDataSource): Provider[] {
  return [
    {
      provide: LOGISTICS_API,
      useClass: source === 'fixture' ? FixtureLogisticsApi : GeneratedLogisticsApi,
    },
  ];
}
