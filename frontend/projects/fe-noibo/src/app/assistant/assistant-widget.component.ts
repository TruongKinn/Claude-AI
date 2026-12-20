import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { AccessContextStore, XnkI18n, XnkIconComponent } from 'shared-ui';
import { AssistantChatComponent } from './assistant-chat.component';
import { clampPosition, isDrag, parseWidgetState, serializeWidgetState, shouldCloseOnEscape, type Point, type Size } from './widget.logic';

/** Khóa localStorage lưu {x, y, open} của widget. */
const WIDGET_STORAGE_KEY = 'xnk.assistant.widget';
const LAUNCHER: Size = { width: 56, height: 56 };
const PANEL: Size = { width: 380, height: 520 };
const MARGIN = 8;

function viewport(): Size {
  return { width: window.innerWidth, height: window.innerHeight };
}

function readStored(): string | null {
  try {
    return localStorage.getItem(WIDGET_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStored(value: string): void {
  try {
    localStorage.setItem(WIDGET_STORAGE_KEY, value);
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất việc nhớ vị trí.
  }
}

/**
 * Widget nổi "Trợ lý XNK" trên mọi màn hình nội bộ (quyền report:view): nút tròn mở khung chat,
 * kéo thả tự do bằng Pointer Events. Nút và khung dùng chung một tọa độ neo (góc trên-trái).
 */
@Component({
  selector: 'xnk-assistant-widget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AssistantChatComponent, XnkIconComponent],
  host: { '(window:resize)': 'onResize()' },
  styles: `
    .launcher {
      position: fixed;
      z-index: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 56px;
      height: 56px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: var(--xnk-ink);
      color: #ffffff;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
      cursor: grab;
      touch-action: none;
      user-select: none;
    }
    .launcher[hidden],
    .panel[hidden] {
      display: none;
    }
    .panel {
      position: fixed;
      z-index: 900;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border: 1px solid var(--xnk-rule);
      border-radius: 10px;
      background: var(--xnk-paper);
      color: inherit;
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.3);
    }
    .panel-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--xnk-rule);
      cursor: grab;
      touch-action: none;
      user-select: none;
    }
    .dragging,
    .dragging .panel-head {
      cursor: grabbing;
    }
    .panel-title {
      margin: 0;
      font-size: var(--xnk-text-md, 1rem);
      font-weight: 600;
    }
    .close-btn {
      padding: 2px 10px;
      border: 1px solid var(--xnk-rule);
      border-radius: 6px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 1.25rem;
      line-height: 1.2;
      cursor: pointer;
    }
    .panel-body {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      min-height: 0;
      padding: 12px;
    }
    .panel-body xnk-assistant-chat {
      flex: 1 1 auto;
      min-height: 0;
    }
    .launcher:focus-visible,
    .close-btn:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: 2px;
    }
  `,
  template: `
    @if (allowed()) {
      <button
        #launcher
        type="button"
        class="launcher"
        [hidden]="open()"
        [class.dragging]="dragging()"
        [attr.aria-label]="i18n.t('Mở Trợ lý XNK')"
        i18n-aria-label
        aria-haspopup="dialog"
        [attr.aria-expanded]="open()"
        [style.left.px]="position().x"
        [style.top.px]="position().y"
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerEnd($event)"
        (pointercancel)="onPointerEnd($event)"
        (lostpointercapture)="onPointerEnd($event)"
        (click)="onLauncherClick()"
      >
        <xnk-icon name="chart" />
      </button>
      @if (everOpened()) {
        <section
          #panel
          class="panel"
          role="dialog"
          [hidden]="!open()"
          [class.dragging]="dragging()"
          [attr.aria-label]="i18n.t('Trợ lý XNK')"
          i18n-aria-label
          [style.left.px]="position().x"
          [style.top.px]="position().y"
          [style.width.px]="panelSize().width"
          [style.height.px]="panelSize().height"
          (keydown.escape)="onEscape($event)"
        >
          <div
            class="panel-head"
            (pointerdown)="onPointerDown($event)"
            (pointermove)="onPointerMove($event)"
            (pointerup)="onPointerEnd($event)"
            (pointercancel)="onPointerEnd($event)"
            (lostpointercapture)="onPointerEnd($event)"
          >
            <h2 class="panel-title" i18n>{{ i18n.t('Trợ lý XNK') }}</h2>
            <button type="button" class="close-btn" [attr.aria-label]="i18n.t('Đóng Trợ lý XNK')" i18n-aria-label (click)="close()">×</button>
          </div>
          <div class="panel-body">
            <xnk-assistant-chat [fill]="true" />
          </div>
        </section>
      }
    }
  `,
})
export class AssistantWidgetComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly access = inject(AccessContextStore);

  private readonly viewport = signal<Size>(viewport());
  private readonly initial = parseWidgetState(readStored(), LAUNCHER, viewport());
  /** Tọa độ neo (góc trên-trái) dùng chung cho nút và khung; chưa kẹp theo kích thước hiện tại. */
  private readonly anchor = signal<Point>({ x: this.initial.x, y: this.initial.y });
  readonly open = signal(this.initial.open);
  /** Đã từng mở: giữ khung chat được dựng sau lần mở đầu để không mất hội thoại khi đóng. */
  readonly everOpened = signal(this.initial.open);
  readonly dragging = signal(false);

  readonly allowed = computed(() => this.access.hasPermission('report:view'));
  /** Khung co lại trên màn hình nhỏ để luôn nằm trọn trong khung nhìn. */
  readonly panelSize = computed<Size>(() => {
    const vp = this.viewport();
    return { width: Math.min(PANEL.width, vp.width - 2 * MARGIN), height: Math.min(PANEL.height, vp.height - 2 * MARGIN) };
  });
  /** Vị trí hiển thị: neo đã kẹp theo kích thước của trạng thái hiện tại. */
  readonly position = computed(() => clampPosition(this.anchor(), this.open() ? this.panelSize() : LAUNCHER, this.viewport(), MARGIN));

  private readonly injector = inject(Injector);
  private readonly launcher = viewChild<ElementRef<HTMLElement>>('launcher');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private drag: { id: number; startX: number; startY: number; origin: Point; moved: boolean } | null = null;
  private suppressClick = false;

  private persist(): void {
    const { x, y } = this.anchor();
    writeStored(serializeWidgetState({ x, y, open: this.open() }));
  }

  onResize(): void {
    if (!this.allowed()) return;
    this.viewport.set(viewport());
  }

  /** Esc khi tiêu điểm trong khung: đóng khung (trừ khi đã bị xử lý, đang gõ IME hoặc có lớp phủ mở). */
  onEscape(event: Event): void {
    if (!this.allowed() || !this.open()) return;
    const overlay = document.querySelector('.cdk-overlay-container .ant-modal, .cdk-overlay-container .ant-dropdown, .cdk-overlay-container .ant-select-dropdown') !== null;
    if (!shouldCloseOnEscape(event as KeyboardEvent, overlay)) return;
    event.stopPropagation();
    this.close();
  }

  close(): void {
    this.drag = null;
    this.dragging.set(false);
    this.open.set(false);
    this.persist();
    afterNextRender(() => this.launcher()?.nativeElement.focus(), { injector: this.injector });
  }

  onLauncherClick(): void {
    if (this.suppressClick) return; // vừa kéo xong: không mở
    this.anchor.set(this.position());
    this.everOpened.set(true);
    this.open.set(true);
    this.persist();
    afterNextRender(() => this.panel()?.nativeElement.querySelector<HTMLElement>('textarea')?.focus(), { injector: this.injector });
  }

  onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    if (this.drag || (event.target as Element).closest('.close-btn')) return;
    this.suppressClick = false;
    this.drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, origin: this.position(), moved: false };
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  }

  onPointerMove(event: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.startX;
    const dy = event.clientY - d.startY;
    if (!d.moved && !isDrag(dx, dy)) return;
    d.moved = true;
    this.dragging.set(true);
    const size = this.open() ? this.panelSize() : LAUNCHER;
    this.anchor.set(clampPosition({ x: d.origin.x + dx, y: d.origin.y + dy }, size, this.viewport(), MARGIN));
  }

  onPointerEnd(event: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== event.pointerId) return;
    this.drag = null;
    this.dragging.set(false);
    const target = event.currentTarget as Element;
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    if (d.moved) {
      // Sự kiện click đến ngay sau pointerup: chặn nó, rồi bỏ chặn để bàn phím vẫn mở được.
      this.suppressClick = true;
      setTimeout(() => (this.suppressClick = false));
      this.persist();
    }
  }
}
