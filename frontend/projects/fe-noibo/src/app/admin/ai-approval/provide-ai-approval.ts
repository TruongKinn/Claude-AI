import type { Provider } from '@angular/core';
import type { MasterDataSource } from '../../master-data/provide-master-data';
import { AI_APPROVAL_API } from './ai-approval.api';
import { FixtureAiApprovalApi } from './fixture-ai-approval.api';
import { GeneratedAiApprovalApi } from './generated-ai-approval.api';

/** Cùng nguồn với danh mục: <meta name="xnk-data-source">. */
export function provideAiApproval(source: MasterDataSource): Provider[] {
  return [
    {
      provide: AI_APPROVAL_API,
      useClass: source === 'fixture' ? FixtureAiApprovalApi : GeneratedAiApprovalApi,
    },
  ];
}
