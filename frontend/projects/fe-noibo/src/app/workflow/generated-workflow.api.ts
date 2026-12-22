import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { PlatformService } from 'api-client';
import type { NodeAction, WorkflowApi, WorkflowDefinitionRecord, WorkflowInstance } from './workflow.api';

/** Gọi client sinh từ contracts/openapi/platform-service.yaml. */
@Injectable()
export class GeneratedWorkflowApi implements WorkflowApi {
  private readonly api = inject(PlatformService.WorkflowApi);

  instances(orderId: string): Observable<WorkflowInstance[]> {
    return this.api.listWorkflowInstances({ orderId });
  }

  act(id: string, nodeId: string, action: NodeAction, reason = ''): Observable<WorkflowInstance> {
    switch (action) {
      case 'complete':
        return this.api.completeWorkflowNode({ id, nodeId });
      case 'resume':
        return this.api.resumeWorkflowNode({ id, nodeId });
      case 'reject':
        return this.api.rejectWorkflowNode({ id, nodeId, workflowReason: { reason } });
      case 'pause':
        return this.api.pauseWorkflowNode({ id, nodeId, workflowReason: { reason } });
    }
  }

  definitions(): Observable<WorkflowDefinitionRecord[]> {
    return this.api.listWorkflowDefinitions().pipe(map((page) => page.items));
  }

  createDraft(body: PlatformService.WorkflowDefinitionBody): Observable<WorkflowDefinitionRecord> {
    return this.api.createWorkflowDefinition({ workflowDefinitionBody: body });
  }

  publish(id: string): Observable<WorkflowDefinitionRecord> {
    return this.api.publishWorkflowDefinition({ id });
  }

  saveCalendar(country: string, calendar: PlatformService.WorkflowCalendar): Observable<void> {
    return this.api
      .putWorkflowCalendar({ country, workflowCalendar: calendar })
      .pipe(map(() => undefined));
  }
}
