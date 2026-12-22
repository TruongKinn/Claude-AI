import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NODE_HEIGHT, NODE_WIDTH, layoutWorkflow } from './layout';
import { TimelineNode, nodeTone, timeLabel, toneLabel } from './node-view';

/** Sơ đồ quy trình: mỗi cột là một chặng, bước song song xếp dọc, bấm vào bước để xem chi tiết. */
@Component({
  selector: 'xnk-workflow-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scroll">
      <div class="canvas" [style.width.px]="layout().width" [style.height.px]="layout().height">
        <svg [attr.width]="layout().width" [attr.height]="layout().height" aria-hidden="true">
          @for (e of layout().edges; track e.from + '>' + e.to) {
            <path [attr.d]="e.path" />
          }
        </svg>
        @for (b of boxes(); track b.node.id) {
          <button
            type="button"
            class="node"
            [class]="'node node--' + b.tone"
            [class.node--selected]="b.node.id === selected()"
            [attr.aria-pressed]="b.node.id === selected()"
            [style.left.px]="b.x"
            [style.top.px]="b.y"
            [style.width.px]="width"
            [style.height.px]="height"
            (click)="nodeSelect.emit(b.node.id)"
          >
            <span class="name"><span class="market">{{ b.node.market }}</span> {{ b.node.name }}</span>
            <span class="state">{{ b.label }}{{ b.time ? ' · ' + b.time : '' }}</span>
            <span class="who">{{ b.node.assignees.join(', ') }}</span>
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    .scroll {
      overflow-x: auto;
    }
    .canvas {
      position: relative;
    }
    svg {
      position: absolute;
      inset: 0;
    }
    path {
      fill: none;
      stroke: var(--xnk-rule);
      stroke-width: 2;
    }
    .node {
      position: absolute;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 2px;
      padding: 0 var(--xnk-space-2);
      text-align: left;
      color: var(--xnk-text);
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius-sm);
      cursor: pointer;
    }
    .node span {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .name {
      font-weight: 500;
    }
    .market {
      font-family: var(--xnk-font-mono);
      font-size: var(--xnk-text-xs);
      color: var(--xnk-text-muted);
    }
    .state,
    .who {
      font-size: var(--xnk-text-xs);
    }
    .who {
      color: var(--xnk-text-muted);
    }
    .node--done {
      border-color: var(--xnk-workflow-done, #7c5cf0);
      border-left-width: 5px;
    }
    .node--active {
      border: 2px solid var(--xnk-focus);
      font-weight: 600;
    }
    .node--warning {
      border: 2px solid var(--xnk-status-pending-fg);
      background: var(--xnk-status-pending-bg);
    }
    .node--overdue {
      border: 2px solid var(--xnk-status-rejected-fg);
      background: var(--xnk-status-rejected-bg);
    }
    .node--paused {
      border-style: dashed;
    }
    .node--pending {
      color: var(--xnk-text-muted);
      background: var(--xnk-status-cancelled-bg);
    }
    .node--selected {
      box-shadow: 0 0 0 3px var(--xnk-selected);
    }
  `,
})
export class WorkflowTimelineComponent {
  readonly nodes = input<readonly TimelineNode[]>([]);
  readonly selected = input<string | null>(null);
  readonly nodeSelect = output<string>();

  protected readonly width = NODE_WIDTH;
  protected readonly height = NODE_HEIGHT;
  protected readonly layout = computed(() => layoutWorkflow(this.nodes()));
  protected readonly boxes = computed(() => {
    const placed = new Map(this.layout().nodes.map((p) => [p.id, p]));
    return this.nodes().map((node) => {
      const tone = nodeTone(node);
      const at = placed.get(node.id);
      return { node, tone, label: toneLabel(tone), time: timeLabel(node), x: at?.x ?? 0, y: at?.y ?? 0 };
    });
  });
}
