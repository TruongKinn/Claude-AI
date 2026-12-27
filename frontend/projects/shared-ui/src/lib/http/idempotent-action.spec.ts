import { describe, expect, it } from 'vitest';
import { IdempotentAction, isUncertain } from './idempotent-action';
import { ApiProblemError } from './problem-details';

const problem = (status: number, code = `HTTP_${status}`) => new ApiProblemError({ code }, status);

function action(): IdempotentAction {
  let n = 0;
  return new IdempotentAction(() => `key-${++n}`);
}

describe('IdempotentAction', () => {
  it.each([[0], [429], [500], [503]])('giữ khóa khi thử lại sau lỗi chưa rõ kết quả (%i)', (status) => {
    const a = action();
    const first = a.keyFor('A');
    a.failed(problem(status));
    expect(a.keyFor('A')).toBe(first);
  });

  it('giữ khóa khi yêu cầu trước còn đang xử lý, dù mã là 409', () => {
    const a = action();
    const first = a.keyFor('A');
    a.failed(problem(409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS'));
    expect(a.keyFor('A')).toBe(first);
  });

  it.each([[403], [404], [409], [422]])('đổi khóa sau lỗi dứt khoát (%i), vì backend phát lại lỗi đã lưu theo khóa', (status) => {
    const a = action();
    const first = a.keyFor('A');
    a.failed(problem(status));
    expect(a.keyFor('A')).not.toBe(first);
  });

  it('nội dung khác hoặc thao tác mới sau khi thành công thì dùng khóa mới', () => {
    const a = action();
    const first = a.keyFor('A');
    const other = a.keyFor('B');
    expect(other).not.toBe(first);
    a.succeeded();
    expect(a.keyFor('B')).not.toBe(other);
  });
});

describe('isUncertain', () => {
  it('đọc được HttpErrorResponse; lỗi lạ coi là chưa rõ kết quả', () => {
    expect(isUncertain({ status: 422 })).toBe(false);
    expect(isUncertain({ status: 502 })).toBe(true);
    expect(isUncertain(new Error('x'))).toBe(true);
  });
});
