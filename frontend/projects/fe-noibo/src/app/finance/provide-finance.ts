import type { Provider } from '@angular/core';
import type { MasterDataSource } from '../master-data/provide-master-data';
import { FINANCE_API } from './finance.api';
import { FixtureFinanceApi } from './fixture-finance.api';
import { GeneratedFinanceApi } from './generated-finance.api';

/** Cùng nguồn với danh mục: <meta name="xnk-data-source">. */
export function provideFinance(source: MasterDataSource): Provider[] {
  return [
    {
      provide: FINANCE_API,
      useClass: source === 'fixture' ? FixtureFinanceApi : GeneratedFinanceApi,
    },
  ];
}
