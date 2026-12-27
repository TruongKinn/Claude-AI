import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { showStatusNotice } from '../../shared/status-notice';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import type { Observable } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { AccessContextStore, xnkT, XnkI18n } from 'shared-ui';
import { LOGISTICS_API } from '../logistics.api';
import type { DocumentItem } from '../logistics.models';
import { documentActions } from './document.logic';
import { logisticsErrorMessage } from '../logistics-labels';

/**
 * Khối duyệt chứng từ (document:approve). Nút duyệt và từ chối chỉ hiện khi chứng từ đang chờ duyệt,
 * người xem có quyền duyệt và không phải người lập hoặc người nộp. Backend vẫn trả 403 SELF_APPROVAL_FORBIDDEN nếu bỏ qua UI.
 */
@Component({
  selector: 'xnk-document-approval',
  imports: [ReactiveFormsModule, NzButtonModule, NzInputModule],
  styles: `
    :host {
      display: block;
    }
    .card {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: var(--xnk-space-4) var(--xnk-space-6);
    }
    .card__title {
      margin: 0 0 var(--xnk-space-3);
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .notice {
      border: 1px solid var(--xnk-status-pending-fg);
      background: var(--xnk-status-pending-bg);
      border-radius: var(--xnk-radius-sm);
      padding: var(--xnk-space-3) var(--xnk-space-4);
      margin-bottom: var(--xnk-space-3);
    }
    .bar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }
    .primary-btn,
    .ghost-btn,
    .danger-btn {
      padding: 6px 14px;
      border-radius: var(--xnk-radius-sm);
      font: inherit;
      cursor: pointer;
    }
    .primary-btn {
      border: 0;
      background: var(--xnk-ink);
      color: #ffffff;
    }
    .ghost-btn {
      border: 1px solid var(--xnk-rule);
      background: var(--xnk-paper);
      color: var(--xnk-text);
    }
    .danger-btn {
      border: 1px solid var(--xnk-status-rejected-fg);
      background: var(--xnk-paper);
      color: var(--xnk-status-rejected-fg);
    }
    .reject {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: var(--xnk-space-3);
    }
    .error-text {
      color: var(--xnk-status-rejected-fg);
      font-size: var(--xnk-text-xs);
    }
  `,
  template: `
    <section class="card" aria-labelledby="approval-title">
      <h2 class="card__title" id="approval-title" i18n>{{ i18n.t('Duyệt chứng từ') }}</h2>

      @if (
        !actions().selfApprovalBlocked && !actions().canApprove && document().status !== 'SUBMITTED'
      ) {
        <p class="sub" style="margin: 0; color: var(--xnk-text-muted)" i18n>
          {{ i18n.t('Chứng từ không ở trạng thái chờ duyệt.') }}
        </p>
      }

      @if (actions().canApprove || actions().canReject) {
        <div class="bar">
          @if (actions().canReject) {
            <button
              nz-button
              nzType="default"
              type="button"
              [disabled]="busy()"
              (click)="toggleReject()"
              i18n
            >
              {{ i18n.t('Từ chối') }}
            </button>
          }
          @if (actions().canApprove) {
            <button
              nz-button
              nzType="primary"
              type="button"
              [disabled]="busy()"
              (click)="confirmApprove()"
              i18n
            >
              {{ i18n.t('Duyệt') }}
            </button>
          }
        </div>
      }

      @if (rejectOpen()) {
        <div class="reject">
          <label for="reject-reason" i18n>{{ i18n.t('Lý do từ chối') }}</label>
          <textarea
            nz-input
            id="reject-reason"
            [formControl]="reason"
            rows="3"
            maxlength="1000"
          ></textarea>
          @if (reason.touched && reason.invalid) {
            <small class="error-text" role="alert" i18n>{{ i18n.t('Nhập lý do từ chối.') }}</small>
          }
          <div class="bar">
            <button nz-button nzType="default" type="button" (click)="toggleReject()" i18n>
              {{ i18n.t('Đóng') }}
            </button>
            <button
              nz-button
              nzType="primary"
              nzDanger
              type="button"
              [disabled]="busy()"
              (click)="reject()"
              i18n
            >
              {{ i18n.t('Xác nhận từ chối') }}
            </button>
          </div>
        </div>
      }

      @if (error(); as message) {
        <p class="error-text" role="alert" style="margin-top: 12px">{{ message }}</p>
      }
    </section>
  `,
})
export class DocumentApprovalComponent {
  protected readonly i18n = inject(XnkI18n);
  readonly document = input.required<DocumentItem>();
  readonly etag = input.required<string | null>();
  /** Phát khi duyệt hoặc từ chối thành công; trang cha tải lại để lấy ETag mới. */
  readonly changed = output<void>();

  private readonly api = inject(LOGISTICS_API);
  private readonly access = inject(AccessContextStore);
  private readonly modal = inject(NzModalService);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly rejectOpen = signal(false);
  readonly reason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(1000)],
  });

  readonly actions = computed(() => {
    const user = this.access.user();
    return documentActions(this.document(), {
      id: user?.id ?? '',
      permissions: user?.permissions ?? [],
    });
  });

  /** Người lập/nộp không được tự duyệt: báo bằng thông báo khi mở chứng từ. */
  private readonly selfApprovalHint = computed<string | null>(() =>
    this.actions().selfApprovalBlocked
      ? xnkT(
          'Bạn là người lập hoặc nộp chứng từ này, nên không được tự duyệt. Người có quyền duyệt khác sẽ xử lý.',
        )
      : null,
  );
  private readonly selfApprovalToast = showStatusNotice(this.selfApprovalHint, (text) => ({
    type: 'info',
    text,
  }));

  toggleReject(): void {
    this.rejectOpen.update((open) => !open);
    this.reason.reset('');
  }

  confirmApprove(): void {
    this.modal.confirm({
      nzTitle: xnkT('Duyệt chứng từ này?'),
      nzContent: xnkT('Sau khi duyệt, chứng từ không sửa được nữa.'),
      nzOkText: xnkT('Duyệt'),
      nzCancelText: xnkT('Hủy'),
      nzOnOk: () =>
        this.run(
          () => this.api.approveDocument(this.document().id, this.requireEtag()),
          xnkT('Đã duyệt chứng từ.'),
        ),
    });
  }

  async reject(): Promise<void> {
    this.reason.markAsTouched();
    const text = this.reason.value.trim();
    if (this.reason.invalid || text === '') {
      return;
    }
    const ok = await this.run(
      () => this.api.rejectDocument(this.document().id, this.requireEtag(), text),
      xnkT('Đã từ chối chứng từ.'),
    );
    if (ok) {
      this.rejectOpen.set(false);
    }
  }

  private requireEtag(): string {
    return this.etag() ?? String(this.document().version ?? 1);
  }

  private run(action: () => Observable<unknown>, done: string): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    return new Promise<boolean>((resolve) => {
      action()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.busy.set(false);
            this.message.success(done);
            this.changed.emit();
            resolve(true);
          },
          error: (err: unknown) => {
            this.busy.set(false);
            this.error.set(logisticsErrorMessage(err));
            resolve(false);
          },
        });
    });
  }
}
