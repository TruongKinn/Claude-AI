import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import {
  MAX_MESSAGES,
  ORDER_DRAFT_STORAGE_KEY,
  appendAnswer,
  appendUserMessage,
  dropLastUser,
  errorKey,
  parseStoredOrderPrefill,
  pickProvider,
  prepareOrderDraft,
  type ChatMessage,
  type OrderDraft,
  type ProviderInfo,
} from './assistant.logic';

function history(n: number): ChatMessage[] {
  return Array.from({ length: n }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `m${i}`,
  }));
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

describe('pickProvider', () => {
  const claude: ProviderInfo = { id: 'claude', label: 'Claude', model: 'm1', available: true };
  const gemini: ProviderInfo = { id: 'gemini', label: 'Gemini', model: 'm2', available: true };
  const geminiOff: ProviderInfo = { ...gemini, available: false };

  it('ưu tiên lựa chọn đã lưu nếu còn khả dụng', () => {
    expect(pickProvider([claude, gemini], 'claude', 'gemini')).toBe('gemini');
  });

  it('lựa chọn đã lưu không khả dụng: dùng mặc định của server', () => {
    expect(pickProvider([claude, geminiOff], 'claude', 'gemini')).toBe('claude');
  });

  it('lựa chọn đã lưu không còn trong danh sách: dùng mặc định', () => {
    expect(pickProvider([claude], 'claude', 'khac')).toBe('claude');
  });

  it('mặc định null: lấy nhà cung cấp khả dụng đầu tiên', () => {
    expect(pickProvider([{ ...claude, available: false }, gemini], null, null)).toBe('gemini');
  });

  it('mặc định không khả dụng: lấy nhà cung cấp khả dụng đầu tiên', () => {
    expect(pickProvider([claude, geminiOff], 'gemini', null)).toBe('claude');
  });

  it('không có nhà cung cấp khả dụng: null', () => {
    expect(pickProvider([{ ...claude, available: false }, geminiOff], null, 'claude')).toBeNull();
  });

  it('danh sách rỗng: null', () => {
    expect(pickProvider([], 'claude', 'claude')).toBeNull();
  });
});

describe('prepareOrderDraft', () => {
  const full: OrderDraft = {
    contractId: 'c1',
    contractNo: 'HD-01',
    orderDate: '2026-12-20',
    currency: 'USD',
    totalAmount: '100.00',
    missingFields: [],
    lines: [{ productId: 'p1', quantity: '10', unitPrice: '10', lineTotal: '100.00' }],
  };

  it('nháp đủ: payload hợp lệ và mở được', () => {
    const r = prepareOrderDraft(full);
    expect(r.canOpen).toBe(true);
    expect(r.missingFields).toEqual([]);
    expect(r.prefill).toEqual({ contractId: 'c1', orderDate: '2026-12-20', lines: [{ productId: 'p1', quantity: '10', unitPrice: '10' }] });
  });

  it('missingFields của server không rỗng: không mở được, liệt kê đủ', () => {
    const r = prepareOrderDraft({ ...full, missingFields: ['unitPrice'], lines: [{ productId: 'p1', quantity: '10', unitPrice: null }] });
    expect(r.canOpen).toBe(false);
    expect(r.missingFields).toEqual(['unitPrice']);
    expect(r.prefill).toBeNull();
  });

  it('tự tính thiếu dù server không báo: thiếu hợp đồng, dòng, giá', () => {
    expect(prepareOrderDraft({ ...full, contractId: '' }).missingFields).toContain('contractId');
    expect(prepareOrderDraft({ ...full, lines: [] }).missingFields).toContain('lines');
    const r = prepareOrderDraft({ ...full, lines: [{ productId: 'p1', quantity: '1', unitPrice: null }] });
    expect(r.missingFields).toContain('unitPrice');
    expect(r.canOpen).toBe(false);
  });

  it('không trùng khi server và client cùng báo một trường', () => {
    const r = prepareOrderDraft({ ...full, missingFields: ['unitPrice'], lines: [{ productId: 'p1', quantity: '1', unitPrice: null }] });
    expect(r.missingFields).toEqual(['unitPrice']);
  });
});

describe('parseStoredOrderPrefill', () => {
  const ok = { contractId: 'c1', orderDate: '2026-12-20', lines: [{ productId: 'p1', quantity: '10', unitPrice: '5' }] };

  it('khóa lưu trữ cố định', () => {
    expect(ORDER_DRAFT_STORAGE_KEY).toBe('xnk.order.draft');
  });

  it('chuỗi hợp lệ: trả về payload', () => {
    expect(parseStoredOrderPrefill(JSON.stringify(ok))).toEqual(ok);
  });

  it('null, rỗng, JSON hỏng, sai kiểu: bỏ qua (null)', () => {
    expect(parseStoredOrderPrefill(null)).toBeNull();
    expect(parseStoredOrderPrefill('')).toBeNull();
    expect(parseStoredOrderPrefill('{không phải json')).toBeNull();
    expect(parseStoredOrderPrefill('123')).toBeNull();
    expect(parseStoredOrderPrefill(JSON.stringify({ ...ok, contractId: 5 }))).toBeNull();
    expect(parseStoredOrderPrefill(JSON.stringify({ ...ok, lines: 'x' }))).toBeNull();
    expect(parseStoredOrderPrefill(JSON.stringify({ ...ok, lines: [{ productId: 'p1', quantity: 3, unitPrice: '1' }] }))).toBeNull();
  });

  it('ngày sai định dạng bị bỏ qua; quá 50 dòng bị bỏ qua', () => {
    expect(parseStoredOrderPrefill(JSON.stringify({ ...ok, orderDate: '20/12/2026' }))).toBeNull();
    const many = Array.from({ length: 51 }, () => ok.lines[0]);
    expect(parseStoredOrderPrefill(JSON.stringify({ ...ok, lines: many }))).toBeNull();
  });
});

describe('appendAnswer với nháp', () => {
  it('gắn nháp vào tin assistant', () => {
    const d: OrderDraft = { contractId: 'c1', orderDate: '2026-12-20', currency: 'USD', missingFields: [], lines: [] };
    const next = appendAnswer([{ role: 'user', content: 'q' }], 'ok', 'claude', d);
    expect(next[1].draft).toBe(d);
  });
});
