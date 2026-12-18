import type { Provider } from '@angular/core';
import { FixtureTradeApi } from './fixture-trade.api';
import { GeneratedTradeApi } from './generated-trade.api';
import { TRADE_API } from './trade.api';
import type { MasterDataSource } from '../master-data/provide-master-data';

/** Cùng nguồn với danh mục: <meta name="xnk-data-source" content="api | fixture">. */
export function provideTrade(source: MasterDataSource): Provider[] {
  return [
    {
      provide: TRADE_API,
      useClass: source === 'fixture' ? FixtureTradeApi : GeneratedTradeApi,
    },
  ];
}
