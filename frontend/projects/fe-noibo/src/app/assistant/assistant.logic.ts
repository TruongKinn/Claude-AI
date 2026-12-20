/** Hàm thuần của khung chat "Trợ lý XNK": quản lý lịch sử tin nhắn và ánh xạ lỗi HTTP. */

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
  /** Mã nhà cung cấp đã trả lời (chỉ có ở tin assistant; không gửi lên server). */
  provider?: string;
  /** Nháp đơn hàng do trợ lý soạn (chỉ có ở tin assistant; không gửi lên server). */
  draft?: OrderDraft;
}

/** Nháp đơn hàng từ server (khớp AssistantDraftOrder). Chỉ dùng cho hiển thị và điền sẵn form, không lưu ở backend. */
export interface OrderDraft {
  contractId: string;
  contractNo?: string;
  orderDate: string;
  currency: string;
  totalAmount?: string | null;
  missingFields: string[];
  lines: { productId?: string | null; quantity?: string | null; unitPrice?: string | null; lineTotal?: string | null }[];
}

/** Dữ liệu điền sẵn cho form tạo đơn (khớp OrderWrite). Chuỗi, không chứa trường thừa. */
export interface OrderPrefill {
  contractId: string;
  orderDate: string;
  lines: { productId: string; quantity: string; unitPrice: string }[];
}

/** Khóa sessionStorage chuyển nháp từ khung chat sang form tạo đơn (không đưa vào URL). */
export const ORDER_DRAFT_STORAGE_KEY = 'xnk.order.draft';

/** Số dòng hàng tối đa của một nháp (khớp giới hạn backend). */
export const MAX_DRAFT_LINES = 50;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const present = (v: string | null | undefined): v is string => typeof v === 'string' && v.trim() !== '';

export interface PreparedDraft {
  /** Payload cho form khi nháp đủ; null khi còn thiếu. */
  prefill: OrderPrefill | null;
  /** Tên trường còn thiếu (của server hợp với tự kiểm tra), không trùng. */
  missingFields: string[];
  canOpen: boolean;
}

/** Tạo payload form từ nháp và tính các trường còn thiếu. Nháp còn thiếu thì không mở được. */
export function prepareOrderDraft(draft: OrderDraft): PreparedDraft {
  const missing = new Set<string>(draft.missingFields);
  if (!present(draft.contractId)) missing.add('contractId');
  if (draft.lines.length === 0) missing.add('lines');
  if (draft.lines.length > MAX_DRAFT_LINES) missing.add('lines');
  for (const l of draft.lines) {
    if (!present(l.productId)) missing.add('productId');
    if (!present(l.quantity)) missing.add('quantity');
    if (!present(l.unitPrice)) missing.add('unitPrice');
  }
  const missingFields = [...missing];
  if (missingFields.length > 0) return { prefill: null, missingFields, canOpen: false };
  return {
    prefill: {
      contractId: draft.contractId,
      orderDate: draft.orderDate,
      lines: draft.lines.map((l) => ({ productId: l.productId as string, quantity: l.quantity as string, unitPrice: l.unitPrice as string })),
    },
    missingFields,
    canOpen: true,
  };
}

/** Đọc chuỗi đã lưu ở sessionStorage; sai hình dạng hoặc JSON hỏng thì trả null (bỏ qua). Chỉ giữ các trường cần thiết. */
export function parseStoredOrderPrefill(raw: string | null): OrderPrefill | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  if (typeof o['contractId'] !== 'string' || typeof o['orderDate'] !== 'string' || !ISO_DATE.test(o['orderDate'])) return null;
  const rawLines = o['lines'];
  if (!Array.isArray(rawLines) || rawLines.length > MAX_DRAFT_LINES) return null;
  const lines: OrderPrefill['lines'] = [];
  for (const l of rawLines) {
    if (typeof l !== 'object' || l === null) return null;
    const r = l as Record<string, unknown>;
    if (typeof r['productId'] !== 'string' || typeof r['quantity'] !== 'string' || typeof r['unitPrice'] !== 'string') return null;
    lines.push({ productId: r['productId'], quantity: r['quantity'], unitPrice: r['unitPrice'] });
  }
  return { contractId: o['contractId'], orderDate: o['orderDate'], lines };
}

/** Nhà cung cấp model của trợ lý; available=false khi chưa có khóa API ở server. */
export interface ProviderInfo {
  id: string;
  label: string;
  model: string;
  available: boolean;
}

/**
 * Chọn nhà cung cấp ban đầu: lựa chọn đã lưu nếu còn khả dụng, rồi mặc định của server (nếu khả dụng),
 * rồi nhà cung cấp khả dụng đầu tiên; không có cái nào khả dụng thì null.
 */
export function pickProvider(providers: readonly ProviderInfo[], defaultProvider: string | null, saved: string | null): string | null {
  const usable = (id: string | null): id is string => !!id && providers.some((p) => p.id === id && p.available);
  if (usable(saved)) return saved;
  if (usable(defaultProvider)) return defaultProvider;
  return providers.find((p) => p.available)?.id ?? null;
}

/** Số tin tối đa gửi/giữ trong một cuộc hội thoại (khớp giới hạn của backend). */
export const MAX_MESSAGES = 20;

/** Giữ tối đa MAX_MESSAGES tin mới nhất; tin đầu phải là của user nên bỏ các tin assistant đứng đầu. */
function limit(messages: ChatMessage[]): ChatMessage[] {
  let out = messages.length > MAX_MESSAGES ? messages.slice(messages.length - MAX_MESSAGES) : messages;
  let start = 0;
  while (start < out.length && out[start].role !== 'user') start++;
  if (start > 0) out = out.slice(start);
  return out;
}

/** Thêm tin của người dùng (đã cắt khoảng trắng). Chuỗi rỗng/chỉ khoảng trắng: trả nguyên mảng cũ. */
export function appendUserMessage(history: readonly ChatMessage[], text: string): ChatMessage[] {
  const content = text.trim();
  if (!content) return history as ChatMessage[];
  return limit([...history, { role: 'user', content }]);
}

/** Thêm câu trả lời của trợ lý. */
export function appendAnswer(history: readonly ChatMessage[], reply: string, provider?: string, draft?: OrderDraft): ChatMessage[] {
  const msg: ChatMessage = { role: 'assistant', content: reply };
  if (provider) msg.provider = provider;
  if (draft) msg.draft = draft;
  return limit([...history, msg]);
}

/** Bỏ tin cuối nếu là của user (hoàn tác khi gửi lỗi); ngược lại trả nguyên mảng. */
export function dropLastUser(history: readonly ChatMessage[]): ChatMessage[] {
  const last = history[history.length - 1];
  return last?.role === 'user' ? history.slice(0, -1) : (history as ChatMessage[]);
}

export type AssistantErrorKey =
  | 'assistant.error.invalid'
  | 'assistant.error.forbidden'
  | 'assistant.error.rateLimited'
  | 'assistant.error.unavailable'
  | 'assistant.error.generic';

/** Mã HTTP -> khóa lỗi. Văn bản hiển thị do component dịch theo khóa. */
export function errorKey(status: number): AssistantErrorKey {
  switch (status) {
    case 400:
      return 'assistant.error.invalid';
    case 403:
      return 'assistant.error.forbidden';
    case 429:
      return 'assistant.error.rateLimited';
    case 503:
      return 'assistant.error.unavailable';
    default:
      return 'assistant.error.generic';
  }
}
