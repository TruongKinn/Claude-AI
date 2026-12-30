import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { RoadmapItem } from './roadmap.logic';

/** Cổng dữ liệu của màn hình Tiến độ dự án. Chỉ user:manage; backend kiểm tra ở mỗi request. */
export interface RoadmapApi {
  list(): Observable<RoadmapItem[]>;
  review(code: string, approve: boolean, comment: string): Observable<RoadmapItem>;
}

export const ROADMAP_API = new InjectionToken<RoadmapApi>('ROADMAP_API');

const PATH = '/api/platform/v1/roadmap';

@Injectable()
export class HttpRoadmapApi implements RoadmapApi {
  private readonly http = inject(HttpClient);

  list(): Observable<RoadmapItem[]> {
    return this.http.get<{ items: RoadmapItem[] }>(PATH).pipe(map((r) => r.items));
  }

  review(code: string, approve: boolean, comment: string): Observable<RoadmapItem> {
    return this.http.post<RoadmapItem>(`${PATH}/items/${encodeURIComponent(code)}/review`, {
      approve,
      comment,
    });
  }
}
