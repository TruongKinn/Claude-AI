import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TopbarComponent, XnkI18n, xnkT } from 'shared-ui';
import { PLATFORM_API } from '../platform/platform.api';
import { appendAnswer, appendUserMessage, dropLastUser, errorKey, type AssistantErrorKey, type ChatMessage } from './assistant.logic';

/** Văn bản lỗi theo khóa của assistant.logic. Dịch tại thời điểm hiển thị. */
function errorText(key: AssistantErrorKey): string {
  switch (key) {
    case 'assistant.error.invalid':
      return xnkT('Câu hỏi chưa hợp lệ. Kiểm tra nội dung rồi gửi lại.');
    case 'assistant.error.forbidden':
      return xnkT('Bạn không có quyền dùng Trợ lý XNK.');
    case 'assistant.error.rateLimited':
      return xnkT('Bạn hỏi quá nhanh. Chờ một lát rồi thử lại.');
    case 'assistant.error.unavailable':
      return xnkT('Trợ lý XNK chưa sẵn sàng. Thử lại sau.');
    default:
      return xnkT('Không nhận được câu trả lời. Thử lại sau.');
  }
}

/**
 * Khung chat "Trợ lý XNK" (chỉ đọc, quyền report:view). Mọi nội dung hiển thị là văn bản thuần
 * (nội suy {{ }}, không innerHTML) vì câu trả lời có thể chứa dữ liệu do người khác nhập.
 */
@Component({
  selector: 'xnk-assistant',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TopbarComponent],
  styles: `
    :host {
      display: block;
    }
    .page-title {
      margin: 0 0 var(--xnk-space-4);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .thread {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-height: 240px;
      max-height: 60vh;
      overflow-y: auto;
      padding: 16px;
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      background: var(--xnk-paper);
      margin-bottom: 12px;
    }
    .msg {
      max-width: 80%;
      padding: 8px 12px;
      border-radius: 8px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .msg--user {
      align-self: flex-end;
      background: var(--xnk-ink);
      color: #ffffff;
    }
    .msg--assistant {
      align-self: flex-start;
      border: 1px solid var(--xnk-rule);
    }
    .hint,
    .pending {
      margin: 0;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .error {
      margin: 0 0 12px;
      color: var(--xnk-danger, #b42318);
    }
    .compose {
      display: flex;
      gap: 8px;
      align-items: flex-end;
    }
    .field {
      flex: 1 1 auto;
      min-width: 0;
      padding: 8px 12px;
      border: 1px solid var(--xnk-rule);
      border-radius: 6px;
      background: var(--xnk-paper);
      font: inherit;
      resize: vertical;
    }
    .field:focus-visible,
    .primary-btn:focus-visible,
    .ghost-btn:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: 1px;
    }
    .primary-btn,
    .ghost-btn {
      padding: 8px 16px;
      border-radius: 6px;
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
      background: transparent;
    }
    .primary-btn:disabled {
      opacity: 0.5;
      cursor: default;
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Trợ lý XNK')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Trợ lý XNK') }}</h1>

    <div class="thread" role="log" aria-live="polite" [attr.aria-label]="i18n.t('Hội thoại với Trợ lý XNK')" i18n-aria-label #thread>
      @for (m of messages(); track $index) {
        <div class="msg" [class.msg--user]="m.role === 'user'" [class.msg--assistant]="m.role === 'assistant'">{{ m.content }}</div>
      } @empty {
        <p class="hint" i18n>{{ i18n.t('Hỏi về hợp đồng, đơn hàng, công nợ, lô hàng hoặc tỷ giá. Trợ lý chỉ đọc dữ liệu trong phạm vi quyền của bạn.') }}</p>
      }
      @if (pending()) {
        <p class="pending" i18n>{{ i18n.t('Đang trả lời…') }}</p>
      }
    </div>

    @if (error(); as msg) {
      <p class="error" role="alert">{{ msg }}</p>
    }

    <form class="compose" (submit)="submit($event)">
      <textarea
        class="field"
        name="text"
        rows="2"
        maxlength="4000"
        [attr.aria-label]="i18n.t('Câu hỏi cho Trợ lý XNK')"
        i18n-aria-label
        [placeholder]="i18n.t('Nhập câu hỏi…')"
        i18n-placeholder
        [value]="text()"
        [disabled]="pending()"
        (input)="text.set($any($event.target).value)"
        (keydown.enter)="onEnter($event)"
      ></textarea>
      <button type="submit" class="primary-btn" [disabled]="pending() || !text().trim()" i18n>{{ i18n.t('Gửi') }}</button>
      <button type="button" class="ghost-btn" [disabled]="pending() || messages().length === 0" (click)="reset()" i18n>
        {{ i18n.t('Cuộc trò chuyện mới') }}
      </button>
    </form>
  `,
})
export class AssistantComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PLATFORM_API);
  private readonly destroyRef = inject(DestroyRef);
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');

  readonly messages = signal<ChatMessage[]>([]);
  readonly text = signal('');
  readonly pending = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    // Cuộn xuống tin mới nhất khi có tin hoặc trạng thái chờ thay đổi.
    effect(() => {
      this.messages();
      this.pending();
      const el = this.thread()?.nativeElement;
      if (el) queueMicrotask(() => (el.scrollTop = el.scrollHeight));
    });
  }

  /** Enter gửi, Shift+Enter xuống dòng. */
  onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) return; // Shift+Enter xuống dòng; Enter khi đang gõ IME chỉ chốt chữ
    this.submit(event);
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.pending()) return;
    const typed = this.text();
    const next = appendUserMessage(this.messages(), typed);
    if (next === this.messages()) return; // rỗng/chỉ khoảng trắng
    this.messages.set(next);
    this.text.set('');
    this.error.set(null);
    this.pending.set(true);
    this.api
      .assistantChat(next)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (answer) => {
          this.messages.update((h) => appendAnswer(h, answer.reply));
          this.pending.set(false);
        },
        error: (err: { httpStatus?: number }) => {
          // Hoàn tác tin vừa gửi và trả lại nội dung đã gõ để người dùng sửa/gửi lại.
          this.messages.update((h) => dropLastUser(h));
          this.text.set(typed);
          this.error.set(errorText(errorKey(err.httpStatus ?? 0)));
          this.pending.set(false);
        },
      });
  }

  reset(): void {
    this.messages.set([]);
    this.error.set(null);
    this.text.set('');
  }
}
