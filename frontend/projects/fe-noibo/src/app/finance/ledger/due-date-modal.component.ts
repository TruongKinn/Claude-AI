import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { XnkDatePickerComponent, XnkI18n, xnkT } from 'shared-ui';
import { financeErrorMessage } from '../finance-labels';
import { FINANCE_API } from '../finance.api';
import type { AccountItem } from '../finance.models';

/** Đặt hoặc sửa hạn thanh toán của một khoản đang mở (payment:record). Lý do bắt buộc vì thao tác được kiểm toán. */
@Component({
  selector: 'xnk-due-date-modal',
  imports: [ReactiveFormsModule, NzInputModule, NzModalModule, XnkDatePickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: var(--xnk-space-4);
    }
    .error-text {
      color: var(--xnk-status-rejected-fg);
      font-size: var(--xnk-text-xs);
    }
  `,
  template: `
    <nz-modal
      nzVisible
      [nzTitle]="i18n.t('Đặt hạn thanh toán')"
      [nzOkText]="i18n.t('Lưu hạn')"
      [nzCancelText]="i18n.t('Đóng')"
      [nzOkLoading]="busy()"
      [nzMaskClosable]="false"
      (nzOnOk)="save()"
      (nzOnCancel)="closed.emit()"
    >
      <form *nzModalContent [formGroup]="form" (ngSubmit)="save()">
        <label class="field">
          <span i18n>{{ i18n.t('Hạn thanh toán') }}</span>
          <xnk-date-picker formControlName="dueDate" [ariaLabel]="i18n.t('Hạn thanh toán')" />
          @if (submitted() && form.controls.dueDate.invalid) {
            <small class="error-text" role="alert" i18n>{{ i18n.t('Chọn hạn thanh toán.') }}</small>
          }
        </label>
        <label class="field">
          <span i18n>{{ i18n.t('Lý do (bắt buộc)') }}</span>
          <textarea nz-input formControlName="reason" rows="3" maxlength="500"></textarea>
          @if (submitted() && form.controls.reason.invalid) {
            <small class="error-text" role="alert" i18n>{{ i18n.t('Nhập lý do.') }}</small>
          }
        </label>
        @if (error(); as text) {
          <p class="error-text" role="alert">{{ text }}</p>
        }
      </form>
    </nz-modal>
  `,
})
export class DueDateModalComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);
  private readonly message = inject(NzMessageService);

  readonly item = input.required<AccountItem>();
  readonly saved = output<AccountItem>();
  readonly closed = output<void>();

  readonly busy = signal(false);
  readonly submitted = signal(false);
  readonly error = signal<string | null>(null);
  readonly form = new FormGroup({
    dueDate: new FormControl('', { nonNullable: true, validators: Validators.required }),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/)] }),
  });

  ngOnInit(): void {
    this.form.controls.dueDate.setValue(this.item().dueDate ?? '');
  }

  save(): void {
    this.submitted.set(true);
    if (this.form.invalid || this.busy()) {
      return;
    }
    const { dueDate, reason } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api.setAccountItemDueDate(this.item().id, { dueDate, reason: reason.trim() }).subscribe({
      next: (item) => {
        this.busy.set(false);
        this.message.success(xnkT('Đã lưu hạn thanh toán.'));
        this.saved.emit(item);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(financeErrorMessage(err));
      },
    });
  }
}
