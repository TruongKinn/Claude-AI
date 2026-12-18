import type { Provider } from '@angular/core';
import { MASTER_DATA_API } from './master-data.api';
import { GeneratedMasterDataApi } from './generated-master-data.api';
import { FixtureMasterDataApi } from './fixture-master-data.api';

export type MasterDataSource = 'api' | 'fixture';

/** Đọc <meta name="xnk-data-source">. Mặc định 'api'; chỉ 'fixture' mới dùng dữ liệu mẫu. */
export function resolveMasterDataSource(doc: Document): MasterDataSource {
  const value = doc.querySelector('meta[name="xnk-data-source"]')?.getAttribute('content');
  return value === 'fixture' ? 'fixture' : 'api';
}

export function provideMasterData(source: MasterDataSource): Provider[] {
  return [
    {
      provide: MASTER_DATA_API,
      useClass: source === 'fixture' ? FixtureMasterDataApi : GeneratedMasterDataApi,
    },
  ];
}
