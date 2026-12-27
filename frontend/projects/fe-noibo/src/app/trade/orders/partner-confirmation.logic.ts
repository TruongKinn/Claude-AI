import { xnkT } from 'shared-ui';
import type { OrderItem, PartnerConfirmationStatus } from '../models';
import type { TradeTone } from '../trade-labels';

/** Phản hồi của đối tác trên cổng: chỉ để biết, không chặn luồng nội bộ. */

export function partnerConfirmationLabel(status: PartnerConfirmationStatus): string {
  switch (status) {
    case 'PENDING':
      return xnkT('Đối tác chưa phản hồi');
    case 'CONFIRMED':
      return xnkT('Đối tác đã xác nhận');
    case 'CHANGE_REQUESTED':
      return xnkT('Đối tác yêu cầu sửa');
  }
}

export function partnerConfirmationTone(status: PartnerConfirmationStatus): TradeTone {
  switch (status) {
    case 'PENDING':
      return 'cancelled';
    case 'CONFIRMED':
      return 'approved';
    case 'CHANGE_REQUESTED':
      return 'pending';
  }
}

/**
 * Phản hồi cần hiện ở chi tiết đơn. Đối tác chỉ phản hồi được khi đơn đã duyệt hoặc đang thực hiện,
 * nên "chưa phản hồi" ở trạng thái khác là vô nghĩa và bị ẩn; phản hồi đã có thì luôn hiện.
 */
export function visiblePartnerConfirmation(
  order: Pick<OrderItem, 'status' | 'partnerConfirmation'>,
): PartnerConfirmationStatus | null {
  const value = order.partnerConfirmation ?? null;
  if (value === 'PENDING') {
    return order.status === 'APPROVED' || order.status === 'IN_FULFILLMENT' ? value : null;
  }
  return value;
}

/** Nhãn phụ trong danh sách đơn: chỉ khi đối tác đã phản hồi, để danh sách không rối. */
export function listPartnerConfirmation(
  order: Pick<OrderItem, 'partnerConfirmation'>,
): PartnerConfirmationStatus | null {
  return order.partnerConfirmation && order.partnerConfirmation !== 'PENDING' ? order.partnerConfirmation : null;
}
