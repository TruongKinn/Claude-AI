import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import { MAX_MESSAGES, appendAnswer, appendUserMessage, dropLastUser, errorKey, type ChatMessage } from './assistant.logic';

function history(n: number): ChatMessage[] {
  return Array.from({ length: n }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: `m${i}` }));
}

describe('appendUserMessage', () => {
  it('không đổi mảng gốc và thêm tin user đã cắt khoảng trắng', () => {
    const base = history(2);
    const next = appendUserMessage(base, '  xin chào  ');
    expect(base).toHaveLength(2);
    expect(next).toHaveLength(3);
    expect(next[2]).toEqual({ role: 'user', content: 'xin chào' });
  });

  it('chuỗi chỉ toàn khoảng trắng bị từ chối: trả mảng cũ', () => {
    const base = history(2);
    expect(appendUserMessage(base, '   \n\t ')).toBe(base);
    expect(appendUserMessage(base, '')).toBe(base);
  });

  it('vượt giới hạn thì bỏ tin cũ nhất, vẫn giữ tin user cuối', () => {
    const next = appendUserMessage(history(MAX_MESSAGES), 'câu mới');
    expect(next.length).toBeLessThanOrEqual(MAX_MESSAGES);
    expect(next[next.length - 1]).toEqual({ role: 'user', content: 'câu mới' });
    expect(next.some((m) => m.content === 'm0')).toBe(false);
  });

  it('sau khi cắt, tin đầu tiên luôn là của user', () => {
    const next = appendUserMessage(history(MAX_MESSAGES), 'câu mới');
    expect(next[0].role).toBe('user');
  });
});

describe('appendAnswer', () => {
  it('thêm tin assistant, không đổi mảng gốc, và cũng giới hạn số tin', () => {
    const base = history(MAX_MESSAGES - 1);
    const next = appendAnswer(base, 'trả lời');
    expect(base).toHaveLength(MAX_MESSAGES - 1);
    expect(next[next.length - 1]).toEqual({ role: 'assistant', content: 'trả lời' });
    expect(next.length).toBeLessThanOrEqual(MAX_MESSAGES);
    expect(next[0].role).toBe('user');
  });
});

describe('dropLastUser', () => {
  it('bỏ tin user cuối, không đổi mảng gốc', () => {
    const base = history(3);
    const next = dropLastUser(base);
    expect(base).toHaveLength(3);
    expect(next).toEqual(base.slice(0, 2));
  });

  it('tin cuối là assistant hoặc mảng rỗng thì giữ nguyên', () => {
    const base = history(2);
    expect(dropLastUser(base)).toBe(base);
    const empty: ChatMessage[] = [];
    expect(dropLastUser(empty)).toBe(empty);
  });
});

describe('errorKey', () => {
  it('ánh xạ mã HTTP sang khóa', () => {
    expect(errorKey(400)).toBe('assistant.error.invalid');
    expect(errorKey(403)).toBe('assistant.error.forbidden');
    expect(errorKey(429)).toBe('assistant.error.rateLimited');
    expect(errorKey(503)).toBe('assistant.error.unavailable');
    expect(errorKey(500)).toBe('assistant.error.generic');
    expect(errorKey(0)).toBe('assistant.error.generic');
  });
});
