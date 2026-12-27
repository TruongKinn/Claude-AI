import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { LcItem } from '../models';
import { formatDate, lcDeadlineLabel } from '../trade-labels';
import { daysLeftText, lcDeadlineState } from './lc.logic';

/** Hạn gần nhất của L/C kèm số ngày còn lại; sắp đến hạn hoặc quá hạn có nhãn chữ, không chỉ đổi màu. */
@Component({
  selector: 'xnk-lc-deadline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .xnk-status {
      margin-left: 6px;
    }
    .type {
      display: block;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-xs);
    }
  `,
  template: `
    @if (state() === 'none') {
      —
    } @else {
      <span class="type">{{ typeText() }}</span>
      <span class="xnk-num">{{ dateText() }}</span>
      <span [class]="toneClass()">{{ leftText() }}</span>
    }
  `,
})
export class LcDeadlineComponent {
  readonly lc = input.required<Pick<LcItem, 'nextDeadline' | 'nextDeadlineType' | 'daysLeft'>>();

  protected readonly state = computed(() => lcDeadlineState(this.lc()));
  protected readonly typeText = computed(() => {
    const type = this.lc().nextDeadlineType;
    return type ? lcDeadlineLabel(type) : '';
  });
  protected readonly dateText = computed(() => formatDate(this.lc().nextDeadline));
  protected readonly leftText = computed(() => daysLeftText(this.lc().daysLeft ?? 0));
  protected readonly toneClass = computed(() => {
    switch (this.state()) {
      case 'overdue':
        return 'xnk-status xnk-status--rejected';
      case 'near':
        return 'xnk-status xnk-status--pending';
      default:
        return 'xnk-status xnk-status--cancelled';
    }
  });
}
