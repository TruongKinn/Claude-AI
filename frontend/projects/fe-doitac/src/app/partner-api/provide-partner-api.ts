import type { Provider } from '@angular/core';
import { PARTNER_API } from './partner.api';
import { GeneratedPartnerApi } from './generated-partner.api';
import { FixturePartnerApi } from './fixture-partner.api';

export type PartnerDataSource = 'api' | 'fixture';

/** Đọc <meta name="xnk-data-source">. Mặc định 'api'; chỉ 'fixture' mới dùng dữ liệu mẫu trong bộ nhớ. */
export function resolvePartnerDataSource(doc: Document): PartnerDataSource {
  const value = doc.querySelector('meta[name="xnk-data-source"]')?.getAttribute('content');
  return value === 'fixture' ? 'fixture' : 'api';
}

export function providePartnerApi(source: PartnerDataSource): Provider[] {
  return [
    {
      provide: PARTNER_API,
      useClass: source === 'fixture' ? FixturePartnerApi : GeneratedPartnerApi,
    },
  ];
}
