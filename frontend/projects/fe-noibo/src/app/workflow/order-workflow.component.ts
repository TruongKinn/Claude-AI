import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { firstValueFrom } from 'rxjs';
import { TopbarComponent, WorkflowTimelineComponent, XnkI18n, nodeTone, timeLabel, toneLabel, xnkT } from 'shared-ui';
import { LIST_PAGE_STYLES } from '../shared/list-page.styles';
import { NodeAction, WORKFLOW_API, WorkflowInstance } from './workflow.api';
import { canComplete, workflowErrorMessage } from './workflow.logic';

/** Tiến độ quy trình của một đơn (/orders/:id/workflow): đang ở đâu, ai xử lý tiếp, còn bao lâu. */
@Component({
  selector: 'xnk-order-workflow-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, NzButtonModule, NzInputModule, TopbarComponent, WorkflowTimelineComponent],
  styles: [
    LIST_PAGE_STYLES,
    `
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .card h2 {
        margin: 0 0 var(--xnk-space-3);
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--xnk-space-2) var(--xnk-space-4);
      }
      dt {
        color: var(--xnk-text-muted);
      }
      dd {
        margin: 0;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--xnk-space-2);
        margin-top: var(--xnk-space-3);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Đơn hàng'), i18n.t('Tiến độ')]" />
    <h1 class="page-title">{{ i18n.t('Tiến độ quy trình') }} {{ instances()[0]?.orderNo }}</h1>
    <div class="actions toolbar">
      <a nz-button [routerLink]="['/orders', id()]">{{ i18n.t('Về đơn hàng') }}</a>
      <button nz-button type="button" [nzLoading]="loading()" (click)="load()">{{ i18n.t('Tải lại') }}</button>
    </div>

    @if (error()) {
      <p class="state error" role="alert">{{ error() }}</p>
    } @else if (!loading() && instances().length === 0) {
      <p class="state">{{ i18n.t('Đơn hàng này chưa có quy trình.') }}</p>
    }

    @for (instance of instances(); track instance.id) {
      <section class="card">
        <h2>{{ instance.key }} · v{{ instance.version }}</h2>
        <xnk-workflow-timeline
          [nodes]="instance.nodes"
          [selected]="selectedNode(instance)?.id ?? null"
          (nodeSelect)="select(instance.id, $event)"
        />
        @if (selectedNode(instance); as node) {
          <h2>{{ node.name }}</h2>
          <dl>
            <dt>{{ i18n.t('Trạng thái') }}</dt>
            <dd>{{ toneLabel(nodeTone(node)) }} {{ timeLabel(node) }}</dd>
            <dt>{{ i18n.t('Người xử lý') }}</dt>
            <dd>{{ node.assignees.join(', ') || '—' }}</dd>
            <dt>{{ i18n.t('Tiếp theo') }}</dt>
            <dd>{{ node.nextAssignees.join(', ') || '—' }}</dd>
            @if (node.dueAt) {
              <dt>{{ i18n.t('Hạn') }}</dt>
              <dd>{{ node.dueAt | date: 'dd/MM/yyyy HH:mm' : 'Asia/Ho_Chi_Minh' }} (ICT)</dd>
            }
          </dl>
          @if (node.canAct) {
            <input nz-input maxlength="500" [formControl]="reason" [attr.aria-label]="i18n.t('Lý do')" [placeholder]="i18n.t('Lý do (bắt buộc khi trả lại hoặc tạm dừng)')" />
            <div class="actions">
              @if (node.status === 'PAUSED') {
                <button nz-button nzType="primary" type="button" [disabled]="busy()" (click)="act(instance, node.id, 'resume')">{{ i18n.t('Tiếp tục') }}</button>
              } @else {
                @if (canComplete(node)) {
                  <button nz-button nzType="primary" type="button" [disabled]="busy()" (click)="act(instance, node.id, 'complete')">{{ i18n.t('Hoàn thành') }}</button>
                }
                <button nz-button type="button" [disabled]="busy()" (click)="act(instance, node.id, 'pause')">{{ i18n.t('Tạm dừng') }}</button>
                @if (node.canReject) {
                  <button nz-button nzDanger type="button" [disabled]="busy()" (click)="act(instance, node.id, 'reject')">{{ i18n.t('Trả lại') }}</button>
                }
              }
            </div>
          }
        }
      </section>
    }
  `,
})
export class OrderWorkflowComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(WORKFLOW_API);
  private readonly message = inject(NzMessageService);

  readonly id = input.required<string>();
  protected readonly instances = signal<readonly WorkflowInstance[]>([]);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly reason = new FormControl('', { nonNullable: true });
  private readonly picked = signal<Record<string, string>>({});

  protected readonly canComplete = canComplete;
  protected readonly nodeTone = nodeTone;
  protected readonly toneLabel = toneLabel;
  protected readonly timeLabel = timeLabel;

  /** Chưa chọn thì hiện bước đang chờ xử lý. */
  private readonly selection = computed(() => {
    const picked = this.picked();
    return new Map(
      this.instances().map((i) => [
        i.id,
        i.nodes.find((n) => n.id === picked[i.id]) ??
          i.nodes.find((n) => n.status === 'READY' || n.status === 'PAUSED'),
      ]),
    );
  });

  ngOnInit(): void {
    void this.load();
  }

  protected selectedNode(instance: WorkflowInstance) {
    return this.selection().get(instance.id);
  }

  protected select(instanceId: string, nodeId: string): void {
    this.picked.update((p) => ({ ...p, [instanceId]: nodeId }));
    this.reason.reset();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.instances.set(await firstValueFrom(this.api.instances(this.id())));
    } catch (err) {
      this.error.set(workflowErrorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected async act(instance: WorkflowInstance, nodeId: string, action: NodeAction): Promise<void> {
    const reason = this.reason.value.trim();
    if ((action === 'reject' || action === 'pause') && !reason) {
      this.message.warning(xnkT('Nhập lý do trước.'));
      return;
    }
    this.busy.set(true);
    try {
      const updated = await firstValueFrom(this.api.act(instance.id, nodeId, action, reason));
      this.instances.update((list) => list.map((i) => (i.id === updated.id ? updated : i)));
      this.picked.set({});
      this.reason.reset();
      this.message.success(xnkT('Đã cập nhật quy trình.'));
    } catch (err) {
      this.message.error(workflowErrorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
