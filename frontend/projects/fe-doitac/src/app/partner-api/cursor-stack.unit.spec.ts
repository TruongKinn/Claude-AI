import { describe, expect, it } from 'vitest';
import { CursorStack } from './cursor-stack';

describe('CursorStack', () => {
  it('starts at the first page with no cursor and nothing to go back to', () => {
    const stack = new CursorStack();
    expect(stack.cursor).toBeNull();
    expect(stack.canGoBack).toBe(false);
  });

  it('moves forward and back through pages', () => {
    const stack = new CursorStack();
    stack.next('c1');
    stack.next('c2');
    expect(stack.cursor).toBe('c2');
    stack.back();
    expect(stack.cursor).toBe('c1');
    stack.back();
    expect(stack.cursor).toBeNull();
    expect(stack.canGoBack).toBe(false);
  });

  it('resets to the first page when a filter changes', () => {
    const stack = new CursorStack();
    stack.next('c1');
    stack.reset();
    expect(stack.cursor).toBeNull();
    expect(stack.canGoBack).toBe(false);
  });
});
