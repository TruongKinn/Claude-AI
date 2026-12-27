import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { Component, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { OverlayModule, type ConnectedPosition } from '@angular/cdk/overlay';
import { Router } from '@angular/router';
import { XnkIconComponent, xnkT, XnkI18n } from 'shared-ui';
import { notificationKind, notificationRoute } from './notification.logic';
import { NotificationService } from './notification.service';
import { NzButtonModule } from 'ng-zorro-antd/button';

/**
 * Chuông thông báo trên thanh bên (xnkSidebarTools). Số đếm chưa đọc, danh sách gần đây,
 * đánh dấu đã đọc, mở đường dẫn liên quan. Trạng thái kết nối hiện khi đang nối lại.
 */
@Component({
  selector: 'xnk-notification-bell',
  imports: [NgbTooltip, NzButtonModule, XnkIconComponent, OverlayModule],
  styles: `
    :host {
      position: relative;
      display: inline-flex;
    }
    .bell__btn {
      position: relative;
      display: inline-grid;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--xnk-text-muted);
      cursor: pointer;
    }
    .bell__btn:hover,
    .bell__btn[aria-expanded='true'] {
      background: var(--xnk-hover);
      color: var(--xnk-text);
    }
    .bell__btn:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: -2px;
    }
    .bell__count {
      position: absolute;
      top: 2px;
      right: 1px;
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      border-radius: 999px;
      background: var(--xnk-badge);
      color: #ffffff;
      font-size: 10px;
      font-weight: 600;
      line-height: 16px;
      text-align: center;
    }
    .panel {
      width: min(380px, calc(100vw - 32px));
      max-height: min(480px, calc(100vh - 80px));
      display: flex;
      flex-direction: column;
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.12);
    }
    .panel__head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      border-bottom: 1px solid var(--xnk-rule);
    }
    .panel__title {
      margin: 0;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .link-btn {
      border: 0;
      background: none;
      padding: 0;
      color: var(--xnk-harbor);
      font: inherit;
      font-size: var(--xnk-text-sm);
      font-weight: 500;
      cursor: pointer;
    }
    .link-btn:disabled {
      color: var(--xnk-text-muted);
      cursor: default;
    }
    .note {
      margin: 0;
      padding: 8px 16px;
      background: var(--xnk-status-pending-bg);
      color: var(--xnk-status-pending-fg);
      font-size: var(--xnk-text-sm);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      overflow-y: auto;
    }
    .item {
      display: grid;
      grid-template-columns: 8px minmax(0, 1fr);
      gap: 8px;
      width: 100%;
      padding: 12px 16px;
      border: 0;
      border-top: 1px solid var(--xnk-rule);
      background: none;
      text-align: left;
      font: inherit;
      color: var(--xnk-text);
      cursor: pointer;
    }
    .item:first-child {
      border-top: 0;
    }
    .item:hover {
      background: var(--xnk-hover);
    }
    .item:focus-visible {
      outline: 2px solid var(--xnk-focus);
      outline-offset: -2px;
    }
    .dot {
      width: 8px;
      height: 8px;
      margin-top: 6px;
      border-radius: 50%;
      background: transparent;
    }
    .dot--unread {
      background: var(--xnk-harbor);
    }
    .item__kind {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-bottom: 2px;
      font-size: var(--xnk-text-xs);
      font-weight: 500;
      color: var(--xnk-text-muted);
    }
    .item__kind--warn {
      color: var(--xnk-status-pending-fg);
    }
    .item__kind--danger {
      color: var(--xnk-status-rejected-fg);
    }
    .item__title {
      font-weight: 600;
      font-size: var(--xnk-text-base);
    }
    .item__body {
      margin-top: 2px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .item__time {
      margin-top: 4px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-xs);
    }
    .empty {
      padding: 24px 16px;
      color: var(--xnk-text-muted);
      text-align: center;
    }
  `,
  template: `
    <button
      type="button"
      class="bell__btn"
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="label()"
      [ngbTooltip]="i18n.t('Thông báo')"
     i18n-title
      (click)="toggle($event)"
    >
      <xnk-icon name="bell" />
      @if (service.unreadCount() > 0) {
        <span class="bell__count" aria-hidden="true">{{ badge() }}</span>
      }
    </button>

    <ng-template cdkConnectedOverlay [cdkConnectedOverlayOrigin]="origin" [cdkConnectedOverlayOpen]="open()" [cdkConnectedOverlayPositions]="positions" [cdkConnectedOverlayPush]="true">
      <section #panel class="panel" role="dialog" [attr.aria-label]="i18n.t('Thông báo')" i18n-aria-label>
        <header class="panel__head">
          <h2 class="panel__title" i18n>{{ i18n.t('Thông báo') }}</h2>
          <button type="button" nz-button nzType="link" [disabled]="service.unreadCount() === 0" (click)="service.markAllRead()" i18n>{{ i18n.t('Đánh dấu tất cả đã đọc') }}</button>
        </header>

        @if (service.connection() === 'retrying') {
          <p class="note" role="status" i18n>{{ i18n.t('Mất kết nối. Đang kết nối lại…') }}</p>
        }

        <ul>
          @for (n of service.items(); track n.id) {
            <li>
              <button type="button" class="item" (click)="select(n.id, n.link, n.type)">
                <span class="dot" [class.dot--unread]="!n.readAt" aria-hidden="true"></span>
                <span>
                  @if (kind(n.type); as k) {
                    <span [class]="'item__kind item__kind--' + k.tone"><xnk-icon [name]="k.icon" />{{ k.label() }}</span>
                  }
                  <span class="item__title">{{ n.title }}</span>
                  @if (n.body) {
                    <span class="item__body">{{ n.body }}</span>
                  }
                  <span class="item__time">{{ timeText(n.createdAt) }}</span>
                </span>
              </button>
            </li>
          } @empty {
            <li class="empty" i18n>{{ i18n.t('Chưa có thông báo.') }}</li>
          }
        </ul>
      </section>
    </ng-template>
  `,
})
export class NotificationBellComponent {
  protected readonly i18n = inject(XnkI18n);
  protected readonly kind = notificationKind;
  readonly service = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);

  /** Panel nằm trong lớp phủ của CDK (gắn vào body) để không bị nội dung trang che. */
  readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 8 },
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 8 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -8 },
  ];
  @ViewChild('panel') private panelRef?: ElementRef<HTMLElement>;

  readonly open = signal(false);
  readonly badge = computed(() => {
    const n = this.service.unreadCount();
    return n > 99 ? '99+' : String(n);
  });
  readonly label = computed(() => {
    const n = this.service.unreadCount();
    return n > 0 ? xnkT('Thông báo, {count} chưa đọc', { count: n }) : xnkT('Thông báo');
  });

  toggle(event: Event): void {
    event.stopPropagation();
    this.open.update((v) => !v);
  }

  /** Mở thông báo: đánh dấu đã đọc, rồi đến đường dẫn liên quan nếu nhận ra. */
  select(id: string, link: string | null | undefined, type?: string): void {
    this.service.markRead(id);
    const route = notificationRoute(link, type);
    if (route) {
      this.open.set(false);
      void this.router.navigateByUrl(route);
    }
  }

  timeText(iso: string): string {
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as Node;
    const inside = this.host.nativeElement.contains(target) || !!this.panelRef?.nativeElement.contains(target);
    if (this.open() && !inside) this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.open.set(false);
  }
}
