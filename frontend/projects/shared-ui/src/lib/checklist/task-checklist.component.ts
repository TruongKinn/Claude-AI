import { Component, computed, input, output, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { IconComponent, XnkIconName } from '../icon/icon.component';

export interface ChecklistTask {
  id: string;
  title: string;
  description?: string;
  icon?: XnkIconName;
  done?: boolean;
  /** Nhãn nút chính khi mở việc, ví dụ "Tải lên". */
  primaryAction?: string;
  /** Nhãn nút phụ, ví dụ "Để sau". */
  secondaryAction?: string;
}

export interface ChecklistAction {
  taskId: string;
  action: 'primary' | 'secondary';
}

export interface ChecklistTexts {
  progress: (done: number, total: number) => string;
  showDone: string;
  hideDone: string;
}

const DEFAULT_TEXTS: ChecklistTexts = {
  progress: (done, total) => `${done}/${total} việc đã xong`,
  showDone: 'Hiện việc đã xong',
  hideDone: 'Ẩn việc đã xong',
};

/** Các việc được hiện: việc chưa xong, thêm việc đã xong nếu người dùng bấm hiện. */
export function visibleChecklistTasks(
  tasks: readonly ChecklistTask[],
  showDone: boolean,
): ChecklistTask[] {
  return tasks.filter((t) => showDone || !t.done);
}

/** Việc đang mở: việc người dùng chọn nếu còn hiện, nếu không thì việc chưa xong đầu tiên. */
export function openChecklistTaskId(
  visible: readonly ChecklistTask[],
  picked: string | null,
): string | null {
  if (picked && visible.some((t) => t.id === picked)) return picked;
  return visible.find((t) => !t.done)?.id ?? null;
}

/** Phần trăm đã xong, làm tròn, để vẽ vòng tiến độ. */
export function checklistPercent(tasks: readonly ChecklistTask[]): number {
  if (!tasks.length) return 0;
  return Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100);
}

/**
 * Danh sách việc cần làm cho một hồ sơ (lô hàng, hợp đồng, chi nhánh mới).
 * Mỗi lần chỉ mở một việc; việc đang mở hiện mô tả và hai nút. Việc đã xong ẩn mặc định.
 * Thành phần không tự đánh dấu xong: trang nghe (action) rồi cập nhật tasks.
 */
@Component({
  selector: 'xnk-task-checklist',
  imports: [NzButtonModule, IconComponent],
  template: `
    <section [attr.aria-labelledby]="headingId">
      <div class="xnk-section-head">
        <h2 [id]="headingId">{{ heading() }}</h2>
        <span class="xnk-cl__progress">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="var(--xnk-rule)" stroke-width="3" />
            <circle
              cx="12"
              cy="12"
              r="9"
              fill="none"
              stroke="var(--xnk-ink)"
              stroke-width="3"
              pathLength="100"
              [attr.stroke-dasharray]="progressDash()"
              transform="rotate(-90 12 12)"
            />
          </svg>
          {{ t().progress(doneCount(), tasks().length) }}
        </span>
      </div>

      <div class="xnk-card xnk-cl">
        @if (doneCount() > 0) {
          <button
            type="button"
            class="xnk-cl__row xnk-cl__toggle"
            [attr.aria-expanded]="showDone()"
            (click)="showDone.set(!showDone())"
          >
            <span class="xnk-cl__title">{{ showDone() ? t().hideDone : t().showDone }}</span>
            <xnk-icon
              [name]="showDone() ? 'chevronDown' : 'chevronRight'"
              [size]="14"
              [stroke]="2"
            />
          </button>
        }

        @for (task of visibleTasks(); track task.id) {
          @if (task.id === openId()) {
            <div class="xnk-cl__open">
              <div class="xnk-cl__openhead">
                @if (task.icon) {
                  <xnk-icon [name]="task.icon" [size]="17" />
                }
                <span class="xnk-cl__title" [class.is-done]="task.done">{{ task.title }}</span>
              </div>
              @if (task.description) {
                <p class="xnk-cl__desc">{{ task.description }}</p>
              }
              @if (!task.done && (task.primaryAction || task.secondaryAction)) {
                <div class="xnk-cl__actions">
                  @if (task.primaryAction) {
                    <button
                      nz-button
                      nzType="primary"
                      type="button"
                      (click)="action.emit({ taskId: task.id, action: 'primary' })"
                    >
                      {{ task.primaryAction }}
                    </button>
                  }
                  @if (task.secondaryAction) {
                    <button
                      nz-button
                      type="button"
                      (click)="action.emit({ taskId: task.id, action: 'secondary' })"
                    >
                      {{ task.secondaryAction }}
                    </button>
                  }
                </div>
              }
            </div>
          } @else {
            <button
              type="button"
              class="xnk-cl__row"
              [attr.aria-expanded]="false"
              (click)="open(task.id)"
            >
              @if (task.icon) {
                <xnk-icon [name]="task.icon" [size]="17" />
              }
              <span class="xnk-cl__title" [class.is-done]="task.done">{{ task.title }}</span>
              <xnk-icon class="xnk-cl__plus" name="plus" [size]="15" [stroke]="2" />
            </button>
          }
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .xnk-cl__progress {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      color: var(--xnk-text-muted);
      white-space: nowrap;
    }

    .xnk-cl {
      overflow: hidden;
    }

    .xnk-cl__row {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 48px;
      padding: 0 16px;
      border: 0;
      border-top: 1px solid var(--xnk-rule-soft);
      background: var(--xnk-paper);
      font: inherit;
      font-size: var(--xnk-text-base);
      font-weight: 500;
      color: var(--xnk-text);
      text-align: left;
      cursor: pointer;

      &:hover {
        background: var(--xnk-subtle);
      }

      &:focus-visible {
        outline: 2px solid var(--xnk-ink);
        outline-offset: -2px;
      }
    }

    .xnk-cl > :first-child {
      border-top: 0;
    }

    .xnk-cl__toggle {
      min-height: 40px;
      background: var(--xnk-subtle);
      font-size: var(--xnk-text-sm);
      font-weight: 400;
      color: var(--xnk-text-muted);
    }

    .xnk-cl__title {
      flex: 1;
      min-width: 0;

      &.is-done {
        color: var(--xnk-text-subtle);
        text-decoration: line-through;
      }
    }

    .xnk-cl__plus {
      color: var(--xnk-text-subtle);
    }

    .xnk-cl__open {
      padding: 14px 16px 16px;
      border-top: 1px solid var(--xnk-rule-soft);
    }

    .xnk-cl__openhead {
      display: flex;
      align-items: center;
      gap: 12px;
      font-weight: 500;
    }

    .xnk-cl__desc {
      margin: 8px 0 12px 29px;
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
      line-height: 1.55;
    }

    .xnk-cl__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-left: 29px;
    }
  `,
})
export class TaskChecklistComponent {
  private static nextId = 0;
  readonly headingId = `xnk-cl-${TaskChecklistComponent.nextId++}`;

  readonly heading = input('Việc cần làm');
  readonly tasks = input<readonly ChecklistTask[]>([]);
  readonly texts = input<Partial<ChecklistTexts>>({});
  readonly action = output<ChecklistAction>();

  readonly showDone = signal(false);
  private readonly picked = signal<string | null>(null);

  readonly t = computed<ChecklistTexts>(() => ({ ...DEFAULT_TEXTS, ...this.texts() }));
  readonly doneCount = computed(() => this.tasks().filter((t) => t.done).length);
  readonly progressDash = computed(() => `${checklistPercent(this.tasks())} 100`);
  readonly visibleTasks = computed(() => visibleChecklistTasks(this.tasks(), this.showDone()));
  readonly openId = computed(() => openChecklistTaskId(this.visibleTasks(), this.picked()));

  open(id: string): void {
    this.picked.set(id);
  }
}
