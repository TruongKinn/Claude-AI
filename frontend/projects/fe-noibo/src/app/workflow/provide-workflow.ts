import type { Provider } from '@angular/core';
import type { MasterDataSource } from '../master-data/provide-master-data';
import { FixtureWorkflowApi } from './fixture-workflow.api';
import { GeneratedWorkflowApi } from './generated-workflow.api';
import { WORKFLOW_API } from './workflow.api';

export function provideWorkflow(source: MasterDataSource): Provider[] {
  return [
    { provide: WORKFLOW_API, useClass: source === 'fixture' ? FixtureWorkflowApi : GeneratedWorkflowApi },
  ];
}
