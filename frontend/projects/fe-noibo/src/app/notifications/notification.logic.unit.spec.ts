import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { XNK_ICON_NAMES } from 'shared-ui';
import type { NotificationItem } from '../platform/platform.api';
import {
  encodeStompFrame,
  mergeNotifications,
  notificationKind,
  notificationRoute,
  notificationSocketUrl,
  parseStompFrames,
  reconnectDelayMs,
} from './notification.logic';

function item(id: string, createdAt: string, readAt: string | null = null): NotificationItem {
  return { id, type: 'document.rejected', title: `T${id}`, createdAt, readAt };
}

describe('reconnectDelayMs', () => {
  it('tăng gấp đôi từ 1 giây và dừng ở 30 giây', () => {
    expect(reconnectDelayMs(0)).toBe(1_000);
    expect(reconnectDelayMs(1)).toBe(2_000);
    expect(reconnectDelayMs(2)).toBe(4_000);
    expect(reconnectDelayMs(5)).toBe(30_000);
    expect(reconnectDelayMs(50)).toBe(30_000);
  });

  it('bỏ qua giá trị âm', () => {
    expect(reconnectDelayMs(-3)).toBe(1_000);
  });
});

describe('notificationSocketUrl', () => {
  it('đổi https sang wss và giữ máy chủ', () => {
    expect(notificationSocketUrl('https://noibo.localhost/vi/documents')).toBe('wss://noibo.localhost/api/platform/v1/ws');
  });

  it('đổi http sang ws', () => {
    expect(notificationSocketUrl('http://localhost:4200/en/')).toBe('ws://localhost:4200/api/platform/v1/ws');
  });
});

describe('khung STOMP', () => {
  it('mã hóa header có dấu hai chấm theo STOMP 1.2', () => {
    const frame = encodeStompFrame('CONNECT', { 'accept-version': '1.2', Authorization: 'Bearer a:b' });
    expect(frame).toBe('CONNECT\naccept-version:1.2\nAuthorization:Bearer a\\cb\n\n\u0000');
  });

  it('đọc lại khung đã mã hóa, kể cả header có xuống dòng', () => {
    const encoded = encodeStompFrame('MESSAGE', { destination: '/user/queue/notifications', note: 'a\nb' }, '{"id":"1"}');
    const { frames, rest } = parseStompFrames(encoded);
    expect(rest).toBe('');
    expect(frames).toEqual([
      { command: 'MESSAGE', headers: { destination: '/user/queue/notifications', note: 'a\nb' }, body: '{"id":"1"}' },
    ]);
  });

  it('bỏ qua nhịp tim (xuống dòng đứng riêng) trước khung', () => {
    const { frames } = parseStompFrames('\n\n' + encodeStompFrame('CONNECTED', { version: '1.2' }));
    expect(frames.map((f) => f.command)).toEqual(['CONNECTED']);
  });

  it('giữ khung chưa đủ trong phần còn lại để ghép với dữ liệu tới sau', () => {
    const full = encodeStompFrame('MESSAGE', { destination: '/q' }, '{"id":"2"}');
    const cut = full.slice(0, 25);
    const first = parseStompFrames(cut);
    expect(first.frames).toEqual([]);
    const second = parseStompFrames(first.rest + full.slice(25));
    expect(second.frames).toHaveLength(1);
    expect(second.frames[0]?.body).toBe('{"id":"2"}');
  });

  it('tách nhiều khung trong cùng một đoạn dữ liệu', () => {
    const data = encodeStompFrame('MESSAGE', { id: '1' }, 'a') + encodeStompFrame('MESSAGE', { id: '2' }, 'b');
    const { frames } = parseStompFrames(data);
    expect(frames.map((f) => f.headers['id'])).toEqual(['1', '2']);
  });
});

describe('notificationRoute', () => {
  it('chuyển đường dẫn sự kiện của backend sang màn hình của fe-noibo', () => {
    expect(notificationRoute('/documents/abc')).toBe('/documents/abc');
    expect(notificationRoute('/orders/abc?tab=2')).toBe('/orders/abc');
    expect(notificationRoute('/partners/p1')).toBe('/partners/p1');
  });

  it('trả về null khi không có liên kết hoặc không nhận ra', () => {
    expect(notificationRoute(null)).toBeNull();
    expect(notificationRoute('')).toBeNull();
    expect(notificationRoute('/unknown/1')).toBeNull();
  });
});

describe('loại thông báo mới', () => {
  it('đủ nhãn và icon cho chín sự kiện trong events.md', () => {
    const types = [
      'order.partner_responded',
      'lc.deadline_approaching',
      'account_item.due_soon',
      'account_item.due_today',
      'account_item.overdue',
      'shipment.document_missing',
      'shipment.overdue_documents',
      'shipment.free_time_expiring',
      'shipment.free_time_exceeded',
    ];
    for (const type of types) {
      const kind = notificationKind(type);
      expect(kind?.label(), type).toBeTruthy();
      expect(XNK_ICON_NAMES, type).toContain(kind?.icon);
      expect(notificationRoute(null, type), type).toMatch(/^\//);
    }
    expect(new Set(types.map((t) => notificationKind(t)?.label())).size).toBe(types.length);
  });

  it('ưu tiên liên kết cụ thể; loại cũ hoặc lạ không có nhãn', () => {
    expect(notificationRoute('/shipments/s1', 'shipment.free_time_exceeded')).toBe('/shipments/s1');
    expect(notificationRoute('/letters-of-credit/l1', 'lc.deadline_approaching')).toBe('/letters-of-credit/l1');
    expect(notificationKind('order.approved')).toBeNull();
    expect(notificationKind('constructor')).toBeNull();
    expect(notificationRoute(null, 'order.approved')).toBeNull();
  });
});

describe('mergeNotifications', () => {
  it('bỏ trùng theo id, ưu tiên bản mới từ máy chủ, mới nhất lên đầu', () => {
    const current = [item('a', '2026-12-17T08:00:00Z'), item('b', '2026-12-16T08:00:00Z')];
    const incoming = [item('a', '2026-12-17T08:00:00Z', '2026-12-17T09:00:00Z'), item('c', '2026-12-18T08:00:00Z')];
    const merged = mergeNotifications(current, incoming);
    expect(merged.map((n) => n.id)).toEqual(['c', 'a', 'b']);
    expect(merged.find((n) => n.id === 'a')?.readAt).toBe('2026-12-17T09:00:00Z');
  });
});
