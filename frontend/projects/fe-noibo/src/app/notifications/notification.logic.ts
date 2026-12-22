import type { NotificationItem } from '../platform/platform.api';

/** Đường dẫn WebSocket của platform-service (events.md mục 7). */
export const NOTIFICATION_WS_PATH = '/api/platform/v1/ws';
export const NOTIFICATION_QUEUE = '/user/queue/notifications';

/** Thời gian chờ giữa hai lần nối lại: 1 giây, nhân đôi mỗi lần, tối đa 30 giây. */
export function reconnectDelayMs(attempt: number): number {
  const safe = Math.max(0, Math.floor(attempt));
  return Math.min(30_000, 1_000 * 2 ** Math.min(safe, 10));
}

/** Chuyển địa chỉ trang sang địa chỉ WebSocket (wss khi trang là https). */
export function notificationSocketUrl(pageHref: string): string {
  const url = new URL(NOTIFICATION_WS_PATH, pageHref);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

export interface StompFrame {
  command: string;
  headers: Record<string, string>;
  body: string;
}

/** Escape giá trị header theo STOMP 1.2 (\\, \n, \r, :). */
function escapeHeader(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/:/g, '\\c');
}

function unescapeHeader(value: string): string {
  return value.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c === 'r' ? '\r' : c === 'c' ? ':' : c));
}

/** Dựng một khung STOMP. Khung kết thúc bằng NUL. */
export function encodeStompFrame(command: string, headers: Record<string, string>, body = ''): string {
  const lines = Object.entries(headers).map(([k, v]) => `${escapeHeader(k)}:${escapeHeader(v)}`);
  return `${command}\n${lines.join('\n')}\n\n${body}\u0000`;
}

/**
 * Tách các khung đã đầy đủ khỏi buffer. Ký tự xuống dòng đứng riêng là nhịp tim (heart-beat) và bị bỏ qua.
 * Phần còn lại (khung chưa đủ) trả về trong rest để ghép với dữ liệu tới sau.
 */
export function parseStompFrames(buffer: string): { frames: StompFrame[]; rest: string } {
  const frames: StompFrame[] = [];
  let rest = buffer;
  for (;;) {
    rest = rest.replace(/^\n+/, '');
    const end = rest.indexOf('\u0000');
    if (end < 0) break;
    const raw = rest.slice(0, end);
    rest = rest.slice(end + 1);
    const headerEnd = raw.indexOf('\n\n');
    const head = headerEnd < 0 ? raw : raw.slice(0, headerEnd);
    const body = headerEnd < 0 ? '' : raw.slice(headerEnd + 2);
    const [command = '', ...headerLines] = head.split('\n');
    const headers: Record<string, string> = {};
    for (const line of headerLines) {
      const sep = line.indexOf(':');
      if (sep <= 0) continue;
      // STOMP: header đầu tiên có tên trùng được giữ nguyên, các bản sau bị bỏ.
      const key = unescapeHeader(line.slice(0, sep));
      headers[key] ??= unescapeHeader(line.slice(sep + 1));
    }
    frames.push({ command, headers, body });
  }
  return { frames, rest };
}

/**
 * Chuyển đường dẫn thông báo của backend (ví dụ /documents/{id}) sang đường dẫn màn hình của fe-noibo.
 * Đường dẫn không nhận ra trả về null: khi đó thông báo không có liên kết.
 */
export function notificationRoute(link: string | null | undefined): string | null {
  if (!link) return null;
  const map: [RegExp, string][] = [
    [/^\/documents\/([^/?#]+)/, '/documents/$1'],
    [/^\/orders\/([^/?#]+)\/workflow/, '/orders/$1/workflow'],
    [/^\/orders\/([^/?#]+)/, '/orders/$1'],
    [/^\/contracts\/([^/?#]+)/, '/contracts/$1'],
    [/^\/shipments\/([^/?#]+)/, '/shipments/$1'],
    [/^\/partners\/([^/?#]+)/, '/partners/$1'],
  ];
  for (const [pattern, target] of map) {
    const match = pattern.exec(link);
    if (match) return target.replace('$1', match[1] ?? '');
  }
  return null;
}

/** Gộp thông báo mới vào danh sách hiện có: bỏ trùng theo id, mới nhất lên đầu. */
export function mergeNotifications(current: readonly NotificationItem[], incoming: readonly NotificationItem[]): NotificationItem[] {
  const byId = new Map<string, NotificationItem>();
  for (const n of [...incoming, ...current]) {
    if (!byId.has(n.id)) byId.set(n.id, n);
  }
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
