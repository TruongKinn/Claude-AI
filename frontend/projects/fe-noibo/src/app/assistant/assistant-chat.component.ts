import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AccessContextStore, XnkI18n, xnkT } from 'shared-ui';
import { PLATFORM_API } from '../platform/platform.api';
import {
  ORDER_DRAFT_STORAGE_KEY,
  appendAnswer,
  appendUserMessage,
  dropLastUser,
  errorKey,
  pickProvider,
  prepareOrderDraft,
  type AssistantErrorKey,
  type ChatMessage,
  type OrderDraft,
  type ProviderInfo,
} from './assistant.logic';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';

/** Khóa localStorage lưu nhà cung cấp người dùng đã chọn. */
const PROVIDER_STORAGE_KEY = 'xnk.assistant.provider';

function readSavedProvider(): string | null {
  try {
    return localStorage.getItem(PROVIDER_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveProvider(id: string): void {
  try {
    localStorage.setItem(PROVIDER_STORAGE_KEY, id);
  } catch {
    // Trình duyệt chặn lưu trữ: bỏ qua, chỉ mất việc nhớ lựa chọn.
  }
}

/** Tên trường nháp còn thiếu, dịch tại thời điểm hiển thị. */
function missingLabel(field: string): string {
  switch (field) {
    case 'contractNo':
    case 'contractId':
      return xnkT('Hợp đồng');
    case 'lines':
      return xnkT('Dòng hàng');
    case 'productId':
      return xnkT('Hàng hóa');
    case 'quantity':
      return xnkT('Số lượng');
    case 'unitPrice':
      return xnkT('Đơn giá');
    case 'orderDate':
      return xnkT('Ngày đặt hàng');
    default:
      return field;
  }
}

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
 * Lõi khung chat "Trợ lý XNK" dùng chung cho trang đầy đủ và widget nổi (chỉ đọc, quyền report:view). Mọi nội dung hiển thị là văn bản thuần
 * (nội suy {{ }}, không innerHTML) vì câu trả lời có thể chứa dữ liệu do người khác nhập.
 */
@Component({
  selector: 'xnk-assistant-chat',
  imports: [FormsModule, NzSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.fill]': 'fill()' },
  styles: `
    :host {
      display: block;
    }
    :host(.fill) {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
    }
    :host(.fill) .thread {
      flex: 1 1 auto;
      min-height: 0;
      max-height: none;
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
    .msg-meta {
      display: block;
      margin-top: 4px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .provider {
      display: flex;
      gap: 8px;
      align-items: center;
      margin: 0 0 12px;
    }
    .provider select {
      padding: 6px 10px;
      border: 1px solid var(--xnk-rule);
      border-radius: 6px;
      background: var(--xnk-paper);
      font: inherit;
    }
    .provider select:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: 1px;
    }
    .draft {
      margin-top: 8px;
      padding: 8px 12px;
      border: 1px dashed var(--xnk-rule);
      border-radius: 6px;
      background: var(--xnk-paper);
      color: var(--xnk-ink);
    }
    .draft-title {
      margin: 0 0 4px;
      font-weight: 600;
    }
    .draft p {
      margin: 0 0 4px;
    }
    .draft ul {
      margin: 0 0 8px;
      padding-left: 20px;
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
    :host(.fill) .compose {
      flex-wrap: wrap;
    }
    :host(.fill) .field {
      flex: 1 1 100%;
    }
    .primary-btn:disabled {
      opacity: 0.5;
      cursor: default;
    }
    .samples {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
      margin-top: 8px;
    }
    .samples .ghost-btn {
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <div class="provider">
      <label for="assistant-provider" i18n>{{ i18n.t('Nhà cung cấp') }}</label>
      <nz-select
        id="assistant-provider"
        [nzDisabled]="pending() || providers().length === 0"
        [ngModel]="provider()"
        (ngModelChange)="onProviderChange($event)"
        [nzOptions]="providerOptions()"
      />
    </div>

    @if (providersLoaded() && !hasAvailableProvider()) {
      <p class="error" role="alert" i18n>{{ i18n.t('Chưa cấu hình khóa API cho trợ lý') }}</p>
    }

    <div
      class="thread"
      role="log"
      aria-live="polite"
      [attr.aria-label]="i18n.t('Hội thoại với Trợ lý XNK')"
      i18n-aria-label
      #thread
    >
      @for (m of messages(); track $index) {
        <div
          class="msg"
          [class.msg--user]="m.role === 'user'"
          [class.msg--assistant]="m.role === 'assistant'"
        >
          {{ m.content }}
          @if (m.provider) {
            <span class="msg-meta">{{
              i18n.t('Trả lời bởi {name}', { name: providerLabel(m.provider) })
            }}</span>
          }
          @if (m.draft; as d) {
            <div class="draft" role="group" [attr.aria-label]="i18n.t('Nháp đơn hàng')">
              <p class="draft-title">{{ i18n.t('Nháp đơn hàng') }}</p>
              <p>{{ i18n.t('Hợp đồng') }}: {{ d.contractNo || d.contractId }} · {{ d.currency }}</p>
              <p>{{ i18n.t('Ngày đặt hàng') }}: {{ d.orderDate }}</p>
              <p>{{ i18n.t('Số dòng hàng') }}: {{ d.lines.length }}</p>
              @if (d.totalAmount) {
                <p>{{ i18n.t('Tổng tiền dự kiến') }}: {{ d.totalAmount }} {{ d.currency }}</p>
              }
              @if (missingOf(d); as miss) {
                @if (miss.length > 0) {
                  <p role="alert">{{ i18n.t('Nháp còn thiếu:') }}</p>
                  <ul>
                    @for (f of miss; track f) {
                      <li>{{ f }}</li>
                    }
                  </ul>
                }
              }
              @if (canCreateOrder()) {
                <button nz-button nzType="primary"
                  type="button"
                 
                  [disabled]="!canOpen(d)"
                  (click)="openDraft(d)"
                >
                  {{ i18n.t('Mở để chỉnh và lưu') }}
                </button>
              }
            </div>
          }
        </div>
      } @empty {
        <p class="hint" i18n>
          {{
            i18n.t(
              'Hỏi về hợp đồng, đơn hàng, công nợ, lô hàng hoặc tỷ giá. Trợ lý chỉ đọc dữ liệu trong phạm vi quyền của bạn.'
            )
          }}
        </p>
        <div class="samples">
          @for (q of samples; track q) {
            <button nz-button nzType="default"
              type="button"
             
              [disabled]="pending() || !provider()"
              (click)="ask(q)"
            >
              {{ q }}
            </button>
          }
        </div>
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
      <button nz-button nzType="primary"
        type="submit"
       
        [disabled]="pending() || !provider() || !text().trim()"
        i18n
      >
        {{ i18n.t('Gửi') }}
      </button>
      <button nz-button nzType="default"
        type="button"
       
        [disabled]="pending() || messages().length === 0"
        (click)="reset()"
        i18n
      >
        {{ i18n.t('Cuộc trò chuyện mới') }}
      </button>
    </form>
  `,
})
export class AssistantChatComponent {
  /** true: lấp đầy chiều cao của vùng chứa (widget); false: cao theo nội dung (trang). */
  readonly fill = input(false);
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(PLATFORM_API);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly access = inject(AccessContextStore);
  /** Chỉ để ẩn nút (UX); quyền tạo đơn thật do backend kiểm tra. */
  readonly canCreateOrder = computed(() => this.access.hasPermission('order:create'));
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');

  readonly messages = signal<ChatMessage[]>([]);
  readonly text = signal('');
  readonly pending = signal(false);
  readonly error = signal<string | null>(null);
  readonly providers = signal<ProviderInfo[]>([]);
  readonly providerOptions = computed(() =>
    this.providers().map((p) => ({
      label: p.available ? p.label : `${p.label} ${this.i18n.t('(chưa có khóa)')}`,
      value: p.id,
      disabled: !p.available,
    })),
  );
  readonly providersLoaded = signal(false);
  /** Nhà cung cấp đang chọn (null khi chưa có cái nào khả dụng). */
  readonly provider = signal<string | null>(null);
  readonly hasAvailableProvider = computed(() => this.providers().some((p) => p.available));

  /** Câu hỏi mẫu chỉ đọc dữ liệu, bấm là gửi (xem docs/assistant-sample-questions.md). */
  readonly samples: readonly string[] = [
    'Liệt kê 5 sản phẩm đang hoạt động.',
    'Có những hợp đồng nào đang hiệu lực?',
    'Tỷ giá USD hiện tại là bao nhiêu?',
    'Các đơn hàng gần đây nhất có trạng thái gì?',
    'Đơn hàng nào đang chờ xử lý?',
    'Soạn nháp đơn hàng cho hợp đồng HD-001, 100 đơn vị sản phẩm X, giá 10 USD.',
  ];

  constructor() {
    this.api
      .assistantProviders()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.providers.set(res.providers);
          this.provider.set(pickProvider(res.providers, res.defaultProvider, readSavedProvider()));
          this.providersLoaded.set(true);
        },
        error: (err: { httpStatus?: number }) => {
          this.error.set(errorText(errorKey(err.httpStatus ?? 0)));
        },
      });
    // Cuộn xuống tin mới nhất khi có tin hoặc trạng thái chờ thay đổi.
    effect(() => {
      this.messages();
      this.pending();
      const el = this.thread()?.nativeElement;
      if (el) queueMicrotask(() => (el.scrollTop = el.scrollHeight));
    });
  }

  onProviderChange(id: string): void {
    if (!this.providers().some((p) => p.id === id && p.available)) return;
    this.provider.set(id);
    saveProvider(id);
  }

  providerLabel(id: string): string {
    return this.providers().find((p) => p.id === id)?.label ?? id;
  }

  /** Tên các trường còn thiếu của nháp (đã dịch). */
  missingOf(draft: OrderDraft): string[] {
    return prepareOrderDraft(draft).missingFields.map(missingLabel);
  }

  canOpen(draft: OrderDraft): boolean {
    return prepareOrderDraft(draft).canOpen;
  }

  /**
   * Lưu nháp vào sessionStorage rồi mở form tạo đơn. URL chỉ mang contractId; dòng hàng, giá, số lượng không đi qua URL.
   * Không ghi nội dung nháp vào log.
   */
  openDraft(draft: OrderDraft): void {
    const { prefill } = prepareOrderDraft(draft);
    if (!prefill || !this.canCreateOrder()) return;
    try {
      sessionStorage.setItem(ORDER_DRAFT_STORAGE_KEY, JSON.stringify(prefill));
    } catch {
      this.error.set(xnkT('Không mở được nháp. Trình duyệt chặn lưu tạm.'));
      return;
    }
    const discard = (): void => sessionStorage.removeItem(ORDER_DRAFT_STORAGE_KEY);
    this.router
      .navigate(['/orders/new'], { queryParams: { contractId: prefill.contractId } })
      .then((ok) => {
        if (!ok) discard(); // điều hướng bị chặn: không để nháp rơi lại cho lần mở form sau
      }, discard);
  }

  /** Enter gửi, Shift+Enter xuống dòng. */
  onEnter(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) return; // Shift+Enter xuống dòng; Enter khi đang gõ IME chỉ chốt chữ
    this.submit(event);
  }

  /** Gửi ngay một câu mẫu, không cần gõ lại. */
  ask(question: string): void {
    this.text.set(question);
    this.submit(new Event('submit'));
  }

  submit(event: Event): void {
    event.preventDefault();
    const provider = this.provider();
    if (this.pending() || !provider) return;
    const typed = this.text();
    const next = appendUserMessage(this.messages(), typed);
    if (next === this.messages()) return; // rỗng/chỉ khoảng trắng
    this.messages.set(next);
    this.text.set('');
    this.error.set(null);
    this.pending.set(true);
    this.api
      .assistantChat(next, provider)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (answer) => {
          this.messages.update((h) => appendAnswer(h, answer.reply, answer.provider, answer.draft));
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
