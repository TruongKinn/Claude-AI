import { Injectable } from '@angular/core';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import type { WorkflowApi, WorkflowDefinitionRecord, WorkflowInstance } from './workflow.api';

/** Chế độ fixture không có dữ liệu quy trình mẫu: danh sách rỗng, thao tác ghi báo lỗi. */
@Injectable()
export class FixtureWorkflowApi implements WorkflowApi {
  instances(_orderId: string): Observable<WorkflowInstance[]> {
    return of([]);
  }

  act(): Observable<WorkflowInstance> {
    return this.unsupported();
  }

  definitions(): Observable<WorkflowDefinitionRecord[]> {
    return of([]);
  }

  createDraft(): Observable<WorkflowDefinitionRecord> {
    return this.unsupported();
  }

  publish(): Observable<WorkflowDefinitionRecord> {
    return this.unsupported();
  }

  saveCalendar(): Observable<void> {
    return this.unsupported();
  }

  private unsupported(): Observable<never> {
    return throwError(() => new Error('Fixture mode'));
  }
}
