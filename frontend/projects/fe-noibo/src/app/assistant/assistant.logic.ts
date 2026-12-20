/** Hàm thuần của khung chat "Trợ lý XNK": quản lý lịch sử tin nhắn và ánh xạ lỗi HTTP. */

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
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
export function appendAnswer(history: readonly ChatMessage[], reply: string): ChatMessage[] {
  return limit([...history, { role: 'assistant', content: reply }]);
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
