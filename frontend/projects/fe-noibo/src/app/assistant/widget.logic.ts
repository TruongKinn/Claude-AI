/** Hàm thuần của widget "Trợ lý XNK" nổi: kẹp vị trí trong khung nhìn, phân biệt kéo/click, đọc-ghi trạng thái. */

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface WidgetState extends Point {
  open: boolean;
}

function clampAxis(value: number, extent: number, viewport: number, margin: number): number {
  const min = margin;
  const max = Math.max(min, viewport - extent - margin); // phần tử lớn hơn khung nhìn: neo về lề trên/trái
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Kẹp góc trên-trái để phần tử nằm trọn trong khung nhìn, cách mép `margin`. */
export function clampPosition(pos: Point, size: Size, viewport: Size, margin: number): Point {
  return {
    x: clampAxis(pos.x, size.width, viewport.width, margin),
    y: clampAxis(pos.y, size.height, viewport.height, margin),
  };
}

/** Vị trí mặc định: góc dưới phải, cách mép `margin`. */
export function defaultPosition(size: Size, viewport: Size, margin: number): Point {
  return clampPosition({ x: viewport.width - size.width - margin, y: viewport.height - size.height - margin }, size, viewport, margin);
}

/** Dịch chuyển từ ngưỡng trở lên là kéo; dưới ngưỡng là click. */
export function isDrag(dx: number, dy: number, threshold = 4): boolean {
  return Math.hypot(dx, dy) >= threshold;
}

/** Lề kẹp dùng khi đọc trạng thái đã lưu. */
const STORED_MARGIN = 8;
const DEFAULT_MARGIN = 24;

/** Đọc trạng thái đã lưu; chịu được thiếu/hỏng JSON và số ngoài phạm vi (rơi về mặc định hoặc kẹp lại). */
export function parseWidgetState(raw: string | null, size: Size, viewport: Size): WidgetState {
  const def = defaultPosition(size, viewport, DEFAULT_MARGIN);
  let data: unknown = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }
  const obj = data !== null && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const pos = clampPosition({ x: num(obj['x'], def.x), y: num(obj['y'], def.y) }, size, viewport, STORED_MARGIN);
  return { ...pos, open: obj['open'] === true };
}

export function serializeWidgetState(state: WidgetState): string {
  return JSON.stringify({ x: state.x, y: state.y, open: state.open });
}

/** Esc có dành cho widget không: bỏ qua khi đã bị xử lý nơi khác, đang gõ IME hoặc có lớp phủ (modal/dropdown) đang mở. */
export function shouldCloseOnEscape(e: { defaultPrevented: boolean; isComposing: boolean }, overlayOpen: boolean): boolean {
  return !e.defaultPrevented && !e.isComposing && !overlayOpen;
}
