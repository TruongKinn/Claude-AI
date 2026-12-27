import { NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { formatDateTime } from '../partner-api/labels';
import {
  CHANGE_NOTE_MAX,
  canRespondToOrder,
  checkChangeNote,
  confirmationLabel,
  confirmationToShow,
  confirmationTone,
  noteProblemMessage,
} from './order-confirmation.logic';
import type { NoteProblem, OrderResponder } from './order-confirmation.logic';

/**
 * Phản hồi của đối tác trên màn hình chi tiết đơn: trạng thái, nội dung đã gửi, và hai thao tác
 * xác nhận (có bước hỏi lại vì là trạng thái cuối) hoặc yêu cầu sửa (bắt buộc nội dung).
 */
@Component({
  selector: 'xnk-partner-order-confirmation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, FormsModule, NzButtonModule],
  styles: `
    :host { display: block; }
    .box { margin: 0 0 20px; padding: 14px 16px; border: 1px solid var(--xnk-rule); border-radius: 8px; }
    .head { display: flex; align-items: center; gap: 10px; }
    h3 { margin: 0; font-size: var(--xnk-text-base); font-weight: 600; }
    p { margin: 8px 0 0; }
    .muted { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    .note { white-space: pre-wrap; overflow-wrap: anywhere; }
    .bar { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .error { color: var(--xnk-status-rejected-fg, #b42318); }
    label { display: block; margin: 12px 0 4px; color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
    textarea {
      width: 100%; padding: 8px 10px; border: 1px solid var(--xnk-rule); border-radius: 6px;
      background: var(--xnk-paper); color: var(--xnk-text); font: inherit; resize: vertical;
    }
    .count { text-align: right; }
  `,
  template: `
    @if (order(); as o) {
      @if (shown(); as status) {
        <section class="box" aria-labelledby="confirmation-title">
          <div class="head">
            <h3 id="confirmation-title">{{ i18n.t('Xác nhận của bạn') }}</h3>
            <span class="xnk-status" [ngClass]="'xnk-status--' + tone(status)">{{ i18n.t(label(status)) }}</span>
          </div>

          @if (o.partnerNote) {
            <p><span class="muted">{{ i18n.t('Nội dung bạn đã gửi:') }}</span></p>
            <p class="note">{{ o.partnerNote }}</p>
          }
          @if (o.partnerRespondedAt) {
            <p class="muted">{{ i18n.t('Gửi lúc {time}', { time: dateTime(o.partnerRespondedAt) }) }}</p>
          }
          @if (sent(); as message) {
            <p role="status">{{ i18n.t(message) }}</p>
          }
          @if (responder().error(); as message) {
            <p class="error" role="alert">{{ i18n.t(message) }}</p>
          }

          @if (canRespond()) {
            @switch (mode()) {
              @case ('confirm') {
                <p><strong>{{ i18n.t('Xác nhận đơn {no}?', { no: o.no }) }}</strong></p>
                <p>{{ i18n.t('Bạn đồng ý với các dòng hàng, số lượng và giá của đơn này. Sau khi xác nhận, bạn không thể rút lại hoặc yêu cầu sửa trên cổng này.') }}</p>
                <div class="bar">
                  <button nz-button nzType="primary" type="button" [disabled]="busy()" (click)="confirm()">
                    {{ busy() ? i18n.t('Đang gửi…') : i18n.t('Xác nhận, không thể hoàn tác') }}
                  </button>
                  <button nz-button nzType="default" type="button" [disabled]="busy()" (click)="open(null)">{{ i18n.t('Quay lại') }}</button>
                </div>
              }
              @case ('change') {
                <label for="change-note">{{ i18n.t('Nội dung cần sửa') }}</label>
                <textarea
                  id="change-note"
                  rows="4"
                  required
                  [maxlength]="noteMax"
                  [placeholder]="i18n.t('Ví dụ: số lượng dòng 2 phải là 40, không phải 35.')"
                  [disabled]="busy()"
                  [ngModel]="note()"
                  (ngModelChange)="note.set($event)"
                  [attr.aria-invalid]="noteProblem() !== null"
                  aria-describedby="change-note-help"
                ></textarea>
                <div id="change-note-help">
                  <div class="muted count">{{ note().length }} / {{ noteMax }}</div>
                  @if (noteProblem(); as problem) {
                    <p class="error" role="alert">{{ i18n.t(problemMessage(problem)) }}</p>
                  }
                </div>
                <div class="bar">
                  <button nz-button nzType="primary" type="button" [disabled]="busy()" (click)="requestChange()">
                    {{ busy() ? i18n.t('Đang gửi…') : i18n.t('Gửi yêu cầu sửa') }}
                  </button>
                  <button nz-button nzType="default" type="button" [disabled]="busy()" (click)="open(null)">{{ i18n.t('Quay lại') }}</button>
                </div>
              }
              @default {
                @if (!sent()) {
                  <p class="muted">
                    {{ status === 'CHANGE_REQUESTED'
                      ? i18n.t('Chúng tôi đã nhận yêu cầu sửa của bạn. Bạn vẫn có thể gửi yêu cầu khác hoặc xác nhận đơn.')
                      : i18n.t('Hãy kiểm tra đơn hàng rồi xác nhận, hoặc cho chúng tôi biết nội dung cần sửa.') }}
                  </p>
                }
                <div class="bar">
                  <button nz-button nzType="primary" type="button" (click)="open('confirm')">{{ i18n.t('Xác nhận đơn hàng') }}</button>
                  <button nz-button nzType="default" type="button" (click)="open('change')">{{ i18n.t('Yêu cầu sửa') }}</button>
                </div>
              }
            }
          }
        </section>
      }
    }
  `,
})
export class PartnerOrderConfirmationComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly access = inject(AccessContextStore);

  readonly responder = input.required<OrderResponder>();

  readonly mode = signal<'confirm' | 'change' | null>(null);
  readonly note = signal('');
  readonly noteProblem = signal<NoteProblem | null>(null);
  /** Lời báo sau khi gửi thành công. */
  readonly sent = signal<string | null>(null);

  readonly noteMax = CHANGE_NOTE_MAX;
  readonly order = computed(() => this.responder().order());
  readonly busy = computed(() => this.responder().busy());
  readonly shown = computed(() => {
    const o = this.order();
    return o ? confirmationToShow(o) : null;
  });
  readonly canRespond = computed(() => {
    const o = this.order();
    return !!o && canRespondToOrder(o, this.access.user()?.permissions ?? []);
  });

  readonly label = confirmationLabel;
  readonly tone = confirmationTone;
  readonly problemMessage = noteProblemMessage;
  readonly dateTime = formatDateTime;

  open(mode: 'confirm' | 'change' | null): void {
    this.mode.set(mode);
    this.noteProblem.set(null);
    this.sent.set(null);
    this.responder().error.set(null);
  }

  async confirm(): Promise<void> {
    if (await this.responder().respond('CONFIRMED')) {
      this.mode.set(null);
      this.sent.set('Đã ghi nhận xác nhận của bạn. Cảm ơn bạn.');
    }
  }

  async requestChange(): Promise<void> {
    const problem = checkChangeNote(this.note());
    this.noteProblem.set(problem);
    if (!problem && (await this.responder().respond('CHANGE_REQUESTED', this.note()))) {
      this.mode.set(null);
      this.note.set('');
      this.sent.set('Đã gửi yêu cầu sửa tới bộ phận kinh doanh.');
    }
  }
}
