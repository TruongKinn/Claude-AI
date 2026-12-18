import { describe, expect, it } from 'vitest';
import { CursorPager } from './cursor-pager';

describe('CursorPager', () => {
  it('starts on the first page with a null cursor and no previous page', () => {
    const pager = new CursorPager();
    expect(pager.cursor).toBeNull();
    expect(pager.hasPrevious).toBe(false);
  });

  it('walks forward and back through the stored cursors', () => {
    const pager = new CursorPager();
    expect(pager.next('c1')).toBe('c1');
    expect(pager.next('c2')).toBe('c2');
    expect(pager.cursor).toBe('c2');
    expect(pager.hasPrevious).toBe(true);

    expect(pager.previous()).toBe('c1');
    expect(pager.previous()).toBeNull();
    expect(pager.hasPrevious).toBe(false);
  });

  it('does not go below the first page', () => {
    const pager = new CursorPager();
    expect(pager.previous()).toBeNull();
    expect(pager.cursor).toBeNull();
  });

  it('resets to the first page when filters change', () => {
    const pager = new CursorPager();
    pager.next('c1');
    pager.next('c2');
    pager.reset();
    expect(pager.cursor).toBeNull();
    expect(pager.hasPrevious).toBe(false);
  });
});
