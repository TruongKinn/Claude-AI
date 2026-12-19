import type { NzMessageService } from 'ng-zorro-antd/message';
import type { NzModalService } from 'ng-zorro-antd/modal';

/** Hộp thoại xem một khóa: hiện đầy đủ và có nút sao chép. */
export function showSecret(
  modal: NzModalService,
  message: NzMessageService,
  title: string,
  secret: string | null,
  emptyHint: string,
): void {
  if (!secret) {
    modal.info({ nzTitle: title, nzContent: emptyHint, nzOkText: 'Đã hiểu' });
    return;
  }
  modal.confirm({
    nzTitle: title,
    nzContent: secret,
    nzClassName: 'xnk-secret-modal',
    nzOkText: 'Sao chép',
    nzCancelText: 'Đóng',
    nzOnOk: () =>
      navigator.clipboard.writeText(secret).then(
        () => message.success('Đã sao chép khóa.'),
        () => message.error('Không sao chép được, hãy chọn và sao chép thủ công.'),
      ),
  });
}
