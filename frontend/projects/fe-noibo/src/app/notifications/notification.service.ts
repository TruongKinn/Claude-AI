import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { AuthService } from 'shared-ui';
import { PLATFORM_API, PLATFORM_REALTIME, type NotificationItem } from '../platform/platform.api';
import {
  NOTIFICATION_QUEUE,
  encodeStompFrame,
  mergeNotifications,
  notificationSocketUrl,
  parseStompFrames,
  reconnectDelayMs,
} from './notification.logic';

export type NotificationConnection = 'off' | 'connecting' | 'open' | 'retrying';

const PAGE_LIMIT = 50;
const HEARTBEAT_MS = 10_000;
/** Không nhận gì từ server trong 30 giây thì coi kết nối đã chết và nối lại. */
const DEAD_AFTER_MS = 30_000;

/**
 * Thông báo thời gian thực qua STOMP trên WebSocket (events.md mục 7).
 * - Xác thực bằng JWT ở khung CONNECT (trình duyệt không gửi được header Authorization cho WebSocket).
 * - Mất kết nối: tự nối lại với thời gian chờ tăng dần (reconnectDelayMs).
 * - Mỗi lần kết nối được xác nhận, gọi GET /notifications?unread=true để bù thông báo bị lỡ.
 * - Chế độ fixture (PLATFORM_REALTIME = false): không mở socket, chỉ nạp danh sách mẫu.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  private readonly api = inject(PLATFORM_API);
  private readonly realtime = inject(PLATFORM_REALTIME);
  private readonly auth = inject(AuthService);

  private readonly _items = signal<NotificationItem[]>([]);
  private readonly _unread = signal(0);
  private readonly _connection = signal<NotificationConnection>('off');
  readonly items = this._items.asReadonly();
  readonly unreadCount = this._unread.asReadonly();
  readonly connection = this._connection.asReadonly();

  private running = false;
  private socket: WebSocket | null = null;
  private attempt = 0;
  private buffer = '';
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastReceived = 0;

  /** Bắt đầu nhận thông báo sau khi đăng nhập. Gọi nhiều lần không mở thêm kết nối. */
  start(): void {
    if (this.running) return;
    this.running = true;
    if (!this.realtime) {
      this.catchUp();
      return;
    }
    void this.connect();
  }

  /** Dừng khi đăng xuất: đóng socket, bỏ hết thông báo của phiên cũ. */
  stop(): void {
    this.running = false;
    this.clearTimers();
    const ws = this.socket;
    this.socket = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.close();
    }
    this.attempt = 0;
    this.buffer = '';
    this._connection.set('off');
    this._items.set([]);
    this._unread.set(0);
  }

  ngOnDestroy(): void {
    this.stop();
  }

  /** Lấy thông báo chưa đọc và số đếm từ server, gộp vào danh sách hiện có. */
  catchUp(): void {
    this.api.listNotifications({ unread: true, limit: PAGE_LIMIT }).subscribe({
      next: (page) => {
        this._items.update((cur) => mergeNotifications(cur, page.items));
        this._unread.set(page.unreadCount);
      },
      error: () => {
        // Im lặng: thanh thông báo vẫn dùng được; lần kết nối sau sẽ bù lại.
      },
    });
  }

  markRead(id: string): void {
    const item = this._items().find((n) => n.id === id);
    if (!item || item.readAt) return;
    const now = new Date().toISOString();
    this._items.update((cur) => cur.map((n) => (n.id === id ? { ...n, readAt: now } : n)));
    this._unread.update((n) => Math.max(0, n - 1));
    this.api.markNotificationRead(id).subscribe({ error: () => this.catchUp() });
  }

  markAllRead(): void {
    const now = new Date().toISOString();
    this._items.update((cur) => cur.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    this._unread.set(0);
    this.api.markAllNotificationsRead().subscribe({ error: () => this.catchUp() });
  }

  private async connect(): Promise<void> {
    if (!this.running) return;
    this._connection.set(this.attempt === 0 ? 'connecting' : 'retrying');
    let token: string | null = null;
    try {
      token = await this.auth.getAccessToken();
    } catch {
      token = null;
    }
    if (!this.running) return;
    if (!token) {
      this.scheduleRetry();
      return;
    }

    this.buffer = '';
    const ws = new WebSocket(notificationSocketUrl(window.location.href));
    this.socket = ws;
    ws.onopen = () =>
      ws.send(
        encodeStompFrame('CONNECT', {
          'accept-version': '1.2',
          host: window.location.host,
          'heart-beat': `${HEARTBEAT_MS},${HEARTBEAT_MS}`,
          Authorization: `Bearer ${token}`,
        }),
      );
    ws.onmessage = (ev: MessageEvent) => this.onData(ws, String(ev.data));
    ws.onclose = () => this.onSocketClosed(ws);
    ws.onerror = () => {
      // onclose xử lý việc nối lại.
    };
  }

  private onData(ws: WebSocket, data: string): void {
    if (ws !== this.socket) return;
    this.lastReceived = Date.now();
    const { frames, rest } = parseStompFrames(this.buffer + data);
    this.buffer = rest;
    for (const frame of frames) {
      if (frame.command === 'CONNECTED') {
        this.attempt = 0;
        this._connection.set('open');
        ws.send(encodeStompFrame('SUBSCRIBE', { id: 'sub-notifications', destination: NOTIFICATION_QUEUE }));
        this.startHeartbeat(ws);
        this.catchUp();
      } else if (frame.command === 'MESSAGE') {
        this.onMessage(frame.body);
      } else if (frame.command === 'ERROR') {
        // Token sai hoặc hết hạn: đóng để nối lại với token mới.
        ws.close();
      }
    }
  }

  private onMessage(body: string): void {
    let item: NotificationItem;
    try {
      item = JSON.parse(body) as NotificationItem;
    } catch {
      return;
    }
    if (!item?.id) return;
    const existed = this._items().some((n) => n.id === item.id);
    this._items.update((cur) => mergeNotifications(cur, [item]));
    if (!existed && !item.readAt) this._unread.update((n) => n + 1);
  }

  private onSocketClosed(ws: WebSocket): void {
    if (ws !== this.socket) return;
    this.socket = null;
    this.clearHeartbeat();
    if (this.running) this.scheduleRetry();
  }

  private scheduleRetry(): void {
    this._connection.set('retrying');
    const delay = reconnectDelayMs(this.attempt);
    this.attempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.connect();
    }, delay);
  }

  private startHeartbeat(ws: WebSocket): void {
    this.clearHeartbeat();
    this.lastReceived = Date.now();
    this.heartbeatTimer = setInterval(() => {
      if (ws !== this.socket) return;
      if (Date.now() - this.lastReceived > DEAD_AFTER_MS) {
        ws.close();
        return;
      }
      ws.send('\n');
    }, HEARTBEAT_MS);
  }

  private clearHeartbeat(): void {
    if (this.heartbeatTimer !== null) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  private clearTimers(): void {
    this.clearHeartbeat();
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }
}
