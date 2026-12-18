import { describe, expect, it } from 'vitest';
import {
  ChecklistTask,
  checklistPercent,
  openChecklistTaskId,
  visibleChecklistTasks,
} from './task-checklist.component';

const tasks: ChecklistTask[] = [
  { id: 'contract', title: 'Ký hợp đồng', done: true },
  { id: 'bl', title: 'Tải lên vận đơn' },
  { id: 'customs', title: 'Khai báo hải quan' },
];

describe('visibleChecklistTasks', () => {
  it('ẩn việc đã xong mặc định', () => {
    expect(visibleChecklistTasks(tasks, false).map((t) => t.id)).toEqual(['bl', 'customs']);
  });

  it('hiện cả việc đã xong khi được yêu cầu', () => {
    expect(visibleChecklistTasks(tasks, true)).toHaveLength(3);
  });
});

describe('openChecklistTaskId', () => {
  it('mở sẵn việc chưa xong đầu tiên', () => {
    expect(openChecklistTaskId(tasks, null)).toBe('bl');
  });

  it('mở việc người dùng chọn', () => {
    expect(openChecklistTaskId(tasks, 'customs')).toBe('customs');
  });

  it('việc đã chọn bị ẩn thì quay về việc chưa xong đầu tiên', () => {
    expect(openChecklistTaskId(visibleChecklistTasks(tasks, false), 'contract')).toBe('bl');
  });

  it('không còn việc nào thì không mở gì', () => {
    expect(openChecklistTaskId([], null)).toBeNull();
  });
});

describe('checklistPercent', () => {
  it('tính phần trăm đã xong', () => {
    expect(checklistPercent(tasks)).toBe(33);
    expect(checklistPercent([])).toBe(0);
  });
});
