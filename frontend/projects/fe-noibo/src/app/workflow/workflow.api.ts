import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';
import type { PlatformService } from 'api-client';

export type WorkflowInstance = PlatformService.WorkflowInstance;
export type WorkflowNode = PlatformService.WorkflowNode;
export type WorkflowDefinitionRecord = PlatformService.WorkflowDefinitionRecord;
export type NodeAction = 'complete' | 'reject' | 'pause' | 'resume';

export interface WorkflowApi {
  instances(orderId: string): Observable<WorkflowInstance[]>;
  /** reason bắt buộc với reject và pause. */
  act(instanceId: string, nodeId: string, action: NodeAction, reason?: string): Observable<WorkflowInstance>;
  definitions(): Observable<WorkflowDefinitionRecord[]>;
  createDraft(body: PlatformService.WorkflowDefinitionBody): Observable<WorkflowDefinitionRecord>;
  publish(id: string): Observable<WorkflowDefinitionRecord>;
  saveCalendar(country: string, calendar: PlatformService.WorkflowCalendar): Observable<void>;
}

export const WORKFLOW_API = new InjectionToken<WorkflowApi>('WORKFLOW_API');
