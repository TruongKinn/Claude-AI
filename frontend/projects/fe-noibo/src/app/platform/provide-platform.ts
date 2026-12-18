import type { Provider } from '@angular/core';
import type { MasterDataSource } from '../master-data/provide-master-data';
import { FixturePlatformApi } from './fixture-platform.api';
import { GeneratedPlatformApi } from './generated-platform.api';
import { PLATFORM_API, PLATFORM_REALTIME } from './platform.api';

/** Cùng nguồn với danh mục: <meta name="xnk-data-source">. Chế độ fixture không mở WebSocket. */
export function providePlatform(source: MasterDataSource): Provider[] {
  return [
    {
      provide: PLATFORM_API,
      useClass: source === 'fixture' ? FixturePlatformApi : GeneratedPlatformApi,
    },
    { provide: PLATFORM_REALTIME, useValue: source === 'api' },
  ];
}
