import { xnkT } from 'shared-ui';
import { triggerMilestone } from '../../trade/contracts/payment-terms.logic';
import type { AccountItem } from '../finance.models';

/** "Đợt 1/2"; rỗng khi khoản không chia đợt. */
export function installmentText(item: Pick<AccountItem, 'installmentNo' | 'installmentCount'>): string {
  return item.installmentNo && item.installmentCount && item.installmentCount > 1
    ? xnkT('Đợt {no}/{count}', { no: item.installmentNo, count: item.installmentCount })
    : '';
}

export function isOpenItem(item: Pick<AccountItem, 'status'>): boolean {
  return item.status === 'OPEN' || item.status === 'PARTIAL';
}

/** Khoản chưa có hạn đang chờ gì. Rỗng khi đã có hạn hoặc khoản đã đóng. */
export function dueWaitingText(item: Pick<AccountItem, 'status' | 'dueDate' | 'dueTrigger' | 'dueDays'>): string {
  if (item.dueDate || !isOpenItem(item)) {
    return '';
  }
  if (!item.dueTrigger) {
    return xnkT('Chưa có điều khoản thanh toán');
  }
  const milestone = triggerMilestone(item.dueTrigger);
  return item.dueDays
    ? xnkT('Chờ {milestone}, cộng {days} ngày', { milestone, days: item.dueDays })
    : xnkT('Chờ {milestone}', { milestone });
}
