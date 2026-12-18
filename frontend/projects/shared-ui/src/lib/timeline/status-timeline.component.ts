import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';

export interface StatusEvent {
  status: string;
  label: string;
  /** Thời điểm ISO 8601 UTC, ví dụ 2026-12-17T08:30:00Z. */
  at: string;
  actor?: string;
}

/** Lịch sử chuyển trạng thái (ví dụ GET .../history). Hiển thị theo giờ Asia/Ho_Chi_Minh. */
@Component({
  selector: 'xnk-status-timeline',
  imports: [DatePipe, NzTimelineModule],
  template: `
    <nz-timeline>
      @for (e of events(); track $index) {
        <nz-timeline-item [nzColor]="e.status === current() ? 'blue' : 'gray'">
          <div class="xnk-timeline__label">{{ e.label }}</div>
          <div class="xnk-timeline__meta">
            <span class="xnk-num">{{ e.at | date: 'dd/MM/yyyy HH:mm' : 'Asia/Ho_Chi_Minh' }}</span>
            @if (e.actor) {
              <span>{{ e.actor }}</span>
            }
          </div>
        </nz-timeline-item>
      }
    </nz-timeline>
  `,
  styles: `
    .xnk-timeline__label {
      font-weight: 500;
      color: var(--xnk-text);
    }

    .xnk-timeline__meta {
      display: flex;
      gap: var(--xnk-space-3);
      margin-top: var(--xnk-space-1);
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
    }
  `,
})
export class StatusTimelineComponent {
  readonly events = input<readonly StatusEvent[]>([]);
  readonly current = input<string | null>(null);
}
