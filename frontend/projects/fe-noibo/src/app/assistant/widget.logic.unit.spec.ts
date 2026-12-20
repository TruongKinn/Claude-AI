import { describe, expect, it } from 'vitest';
import { clampPosition, defaultPosition, isDrag, parseWidgetState, serializeWidgetState, shouldCloseOnEscape } from './widget.logic';

const vp = { width: 1000, height: 800 };
const size = { width: 100, height: 50 };

describe('clampPosition', () => {
  it('giữ nguyên khi nằm trong khung nhìn', () => {
    expect(clampPosition({ x: 300, y: 200 }, size, vp, 8)).toEqual({ x: 300, y: 200 });
  });
  it('kẹp ở cả bốn cạnh theo lề', () => {
    expect(clampPosition({ x: -50, y: -50 }, size, vp, 8)).toEqual({ x: 8, y: 8 });
    expect(clampPosition({ x: 5000, y: 5000 }, size, vp, 8)).toEqual({ x: 892, y: 742 });
  });
  it('phần tử lớn hơn khung nhìn thì neo về lề trái/trên', () => {
    expect(clampPosition({ x: 300, y: 300 }, { width: 2000, height: 2000 }, vp, 8)).toEqual({ x: 8, y: 8 });
  });
  it('số không hữu hạn rơi về lề', () => {
    expect(clampPosition({ x: Number.NaN, y: Infinity }, size, vp, 8)).toEqual({ x: 8, y: 742 });
  });
});

describe('defaultPosition', () => {
  it('góc dưới phải cách lề', () => {
    expect(defaultPosition(size, vp, 24)).toEqual({ x: 876, y: 726 });
  });
  it('khung nhìn nhỏ hơn phần tử thì kẹp về lề', () => {
    expect(defaultPosition({ width: 500, height: 500 }, { width: 300, height: 300 }, 24)).toEqual({ x: 24, y: 24 });
  });
});

describe('isDrag', () => {
  it('dưới ngưỡng là click', () => {
    expect(isDrag(3, 0)).toBe(false);
    expect(isDrag(2, 2)).toBe(false);
  });
  it('từ ngưỡng trở lên là kéo', () => {
    expect(isDrag(4, 0)).toBe(true);
    expect(isDrag(0, -5)).toBe(true);
    expect(isDrag(3, 3)).toBe(true);
  });
  it('ngưỡng tùy chỉnh', () => {
    expect(isDrag(5, 0, 10)).toBe(false);
  });
});

describe('parseWidgetState', () => {
  const def = defaultPosition(size, vp, 24);
  it('null, rỗng, JSON hỏng hoặc không phải object: mặc định và đóng', () => {
    for (const raw of [null, '', '{oops', '42', 'null', '"x"', '[]']) {
      expect(parseWidgetState(raw, size, vp)).toEqual({ ...def, open: false });
    }
  });
  it('đọc được trạng thái hợp lệ', () => {
    expect(parseWidgetState('{"x":100,"y":120,"open":true}', size, vp)).toEqual({ x: 100, y: 120, open: true });
  });
  it('số ngoài phạm vi bị kẹp', () => {
    expect(parseWidgetState('{"x":99999,"y":-40,"open":false}', size, vp)).toEqual({ x: 892, y: 8, open: false });
  });
  it('thiếu hoặc sai kiểu: dùng mặc định cho phần đó', () => {
    expect(parseWidgetState('{"x":100}', size, vp)).toEqual({ x: 100, y: def.y, open: false });
    expect(parseWidgetState('{"x":"a","y":null,"open":"yes"}', size, vp)).toEqual({ ...def, open: false });
  });
  it('thu nhỏ cửa sổ: kẹp lại vào khung nhìn mới', () => {
    const small = { width: 400, height: 300 };
    expect(parseWidgetState('{"x":900,"y":700,"open":true}', size, small)).toEqual({ x: 292, y: 242, open: true });
  });
});

describe('serializeWidgetState', () => {
  it('khứ hồi', () => {
    const s = { x: 10, y: 20, open: true };
    expect(parseWidgetState(serializeWidgetState(s), size, vp)).toEqual(s);
  });
});

describe('shouldCloseOnEscape', () => {
  it('đóng khi Esc bình thường', () => {
    expect(shouldCloseOnEscape({ defaultPrevented: false, isComposing: false }, false)).toBe(true);
  });
  it('không đóng khi đã bị chặn, đang gõ IME hoặc có lớp phủ mở', () => {
    expect(shouldCloseOnEscape({ defaultPrevented: true, isComposing: false }, false)).toBe(false);
    expect(shouldCloseOnEscape({ defaultPrevented: false, isComposing: true }, false)).toBe(false);
    expect(shouldCloseOnEscape({ defaultPrevented: false, isComposing: false }, true)).toBe(false);
  });
});
