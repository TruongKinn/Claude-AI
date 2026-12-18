import { Component, input } from '@angular/core';

/**
 * Trạng thái trống của một khối: hình minh họa mờ, tiêu đề, một câu giải thích khi nào có dữ liệu,
 * và một hành động (nếu có) để đi tiếp.
 * - [xnkEmptyArt]: hình minh họa riêng. Bỏ trống thì dùng ba dòng số liệu mờ mặc định.
 * - [xnkEmptyAction]: nút, thường là nz-button nzType="primary".
 */
@Component({
  selector: 'xnk-empty-state',
  template: `
    <div class="xnk-card xnk-empty">
      <div class="xnk-empty__art" aria-hidden="true">
        <ng-content select="[xnkEmptyArt]">
          <div class="xnk-empty__pill" style="align-self: flex-end">
            <span class="xnk-empty__dot"></span
            ><span class="xnk-empty__bar" style="width: 70px"></span>
            <span class="xnk-empty__trend is-up">↗</span>
          </div>
          <div class="xnk-empty__pill" style="align-self: flex-start">
            <span class="xnk-empty__dot is-square"></span
            ><span class="xnk-empty__bar" style="width: 90px"></span>
            <span class="xnk-empty__trend is-down">↘</span>
          </div>
          <div class="xnk-empty__pill" style="align-self: center">
            <span class="xnk-empty__dot"></span
            ><span class="xnk-empty__bar" style="width: 80px"></span>
            <span class="xnk-empty__trend is-up">↗</span>
          </div>
        </ng-content>
      </div>
      <div class="xnk-empty__title">{{ heading() }}</div>
      @if (description()) {
        <p class="xnk-empty__desc">{{ description() }}</p>
      }
      <ng-content select="[xnkEmptyAction]" />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .xnk-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 24px 20px 28px;
    }

    .xnk-empty__art {
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
      max-width: 300px;
      padding: 18px 16px;
      box-sizing: border-box;
      background: var(--xnk-subtle);
      border: 1px solid var(--xnk-rule-soft);
      border-radius: var(--xnk-radius-sm);
    }

    .xnk-empty__pill {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      background: var(--xnk-paper);
      border: 1px solid #f0c8c3;
      border-radius: var(--xnk-radius-sm);
      font-size: 11px;
    }

    .xnk-empty__dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      border: 1.5px solid #8a8a83;

      &.is-square {
        border-radius: 2px;
      }
    }

    .xnk-empty__bar {
      height: 5px;
      border-radius: 3px;
      background: var(--xnk-rule);
    }

    .xnk-empty__trend {
      &.is-up {
        color: var(--xnk-status-approved-fg);
      }

      &.is-down {
        color: var(--xnk-status-rejected-fg);
      }
    }

    .xnk-empty__title {
      margin-top: 18px;
      font-size: 15px;
      font-weight: 600;
    }

    .xnk-empty__desc {
      max-width: 360px;
      margin: 6px 0 16px;
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
    }
  `,
})
export class EmptyStateComponent {
  readonly heading = input.required<string>();
  readonly description = input<string>('');
}
