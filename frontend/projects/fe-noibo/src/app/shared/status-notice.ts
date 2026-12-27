import { effect, inject, untracked, type Signal } from '@angular/core';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { xnkT } from 'shared-ui';

export type StatusNoticeType = 'success' | 'info' | 'warning' | 'error';

export interface StatusNotice {
  type: StatusNoticeType;
  /** Nội dung đã dịch (qua i18n) trước khi truyền vào. */
  text: string;
  /** Tiêu đề đã dịch; mặc định "Thông báo". */
  title?: string;
}

/**
 * Hiện thông báo góc màn hình mỗi khi `source` chuyển sang giá trị khác null.
 * Thay cho banner nội tuyến trên màn hình: thông báo không chiếm chỗ trong bố cục.
 * - Cảnh báo và lỗi giữ đến khi người dùng đóng; thành công và thông tin tự tắt.
 * - Chỉ báo khi giá trị đổi: một trạng thái đang đúng không báo lặp mỗi lần đổi dữ liệu khác.
 * Gọi trong constructor hoặc field initializer (cần injection context).
 */
export function showStatusNotice<T>(
  source: Signal<T | null>,
  toNotice: (value: T) => StatusNotice,
): void {
  const notification = inject(NzNotificationService);
  effect(() => {
    const value = source();
    if (value === null) {
      return;
    }
    const notice = untracked(() => toNotice(value));
    const sticky = notice.type === 'warning' || notice.type === 'error';
    notification.create(notice.type, notice.title ?? xnkT('Thông báo'), notice.text, {
      nzDuration: sticky ? 0 : 4500,
    });
  });
}
