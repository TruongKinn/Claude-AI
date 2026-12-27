import { xnkT } from 'shared-ui';
import type { LcDeadlineType, LcItem, LcStatus, LcWriteBody } from '../models';
import { parseDecimal } from '../trade.logic';

/** Logic thuần của L/C (F6): chuyển trạng thái, hạn và kiểm tra form. Backend vẫn là nơi quyết định. */

export const LC_STATUSES: readonly LcStatus[] = [
  'DRAFT', 'ISSUED', 'PRESENTED', 'DISCREPANT', 'ACCEPTED', 'PAID', 'CANCELLED',
];

export const LC_TRANSITIONS: Readonly<Record<LcStatus, readonly LcStatus[]>> = {
  DRAFT: ['ISSUED', 'CANCELLED'],
  ISSUED: ['PRESENTED', 'CANCELLED'],
  PRESENTED: ['ACCEPTED', 'DISCREPANT'],
  DISCREPANT: ['PRESENTED'],
  ACCEPTED: ['PAID'],
  PAID: [],
  CANCELLED: [],
};

export function canTransitionLc(from: LcStatus, to: LcStatus): boolean {
  return LC_TRANSITIONS[from].includes(to);
}

/** Bộ chứng từ có sai biệt và hủy L/C bắt buộc ghi lý do. */
export function lcNoteRequired(to: LcStatus): boolean {
  return to === 'DISCREPANT' || to === 'CANCELLED';
}

export function canEditLc(status: LcStatus): boolean {
  return status === 'DRAFT' || status === 'ISSUED';
}

/** Số ngày còn lại từ mức này trở xuống là sắp đến hạn; trùng mốc nhắc đầu tiên của hệ thống. */
export const LC_NEAR_DAYS = 7;

export type LcDeadlineState = 'none' | 'ok' | 'near' | 'overdue';

export function lcDeadlineState(lc: Pick<LcItem, 'nextDeadline' | 'daysLeft'>): LcDeadlineState {
  if (!lc.nextDeadline || lc.daysLeft === null || lc.daysLeft === undefined) {
    return 'none';
  }
  if (lc.daysLeft < 0) {
    return 'overdue';
  }
  return lc.daysLeft <= LC_NEAR_DAYS ? 'near' : 'ok';
}

export function daysLeftText(daysLeft: number): string {
  if (daysLeft < 0) {
    return xnkT('Quá hạn {days} ngày', { days: -daysLeft });
  }
  return daysLeft === 0 ? xnkT('Đến hạn hôm nay') : xnkT('Còn {days} ngày', { days: daysLeft });
}

/** Cộng ngày trên chuỗi yyyy-MM-dd, tính theo UTC nên không lệch múi giờ. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Ngày sớm hơn giữa ngày hết hạn và ngày giao hàng + số ngày xuất trình; null khi chưa giao. */
export function presentationDeadline(
  lc: Pick<LcItem, 'expiryDate' | 'shippedDate' | 'presentationDays'>,
): string | null {
  if (!lc.shippedDate) {
    return null;
  }
  const byShipment = addDays(lc.shippedDate, lc.presentationDays);
  return byShipment < lc.expiryDate ? byShipment : lc.expiryDate;
}

/** Hạn gần nhất còn phải theo dõi. Chỉ dùng cho dữ liệu mẫu; dữ liệu thật lấy từ backend. */
export function nextLcDeadline(
  lc: Pick<LcItem, 'status' | 'expiryDate' | 'shippedDate' | 'presentationDays' | 'latestShipmentDate'>,
): { type: LcDeadlineType; date: string } | null {
  const candidates: { type: LcDeadlineType; date: string }[] = [];
  const presentation = presentationDeadline(lc);
  if (lc.status === 'ISSUED' && !lc.shippedDate) {
    candidates.push({ type: 'LATEST_SHIPMENT', date: lc.latestShipmentDate });
  }
  if (lc.status === 'ISSUED' || lc.status === 'DISCREPANT') {
    if (presentation) {
      candidates.push({ type: 'PRESENTATION', date: presentation });
    }
    candidates.push({ type: 'EXPIRY', date: lc.expiryDate });
  }
  return candidates.reduce<{ type: LcDeadlineType; date: string } | null>(
    (best, c) => (best === null || c.date < best.date ? c : best),
    null,
  );
}

export interface LcFormValue {
  lcNo: string;
  contractId: string;
  orderId: string;
  issuingBank: string;
  advisingBank: string;
  amount: string;
  tolerancePercent: string;
  issueDate: string;
  expiryDate: string;
  latestShipmentDate: string;
  presentationDays: string;
  shippedDate: string;
  note: string;
}

export function isLcAmountValid(value: string): boolean {
  const amount = parseDecimal(value);
  return amount !== null && amount > 0n;
}

export type LcDateProblem = 'EXPIRY_BEFORE_ISSUE' | 'SHIPMENT_AFTER_EXPIRY';

/** Ngày hết hạn không trước ngày phát hành; hạn giao hàng không sau ngày hết hạn. */
export function lcDateProblem(v: Pick<LcFormValue, 'issueDate' | 'expiryDate' | 'latestShipmentDate'>): LcDateProblem | null {
  if (v.issueDate && v.expiryDate && v.expiryDate < v.issueDate) {
    return 'EXPIRY_BEFORE_ISSUE';
  }
  return v.latestShipmentDate && v.expiryDate && v.latestShipmentDate > v.expiryDate ? 'SHIPMENT_AFTER_EXPIRY' : null;
}

/** PUT thay toàn bộ, nên trường để trống được gửi null để xóa giá trị cũ. */
export function toLcWriteBody(v: LcFormValue): LcWriteBody {
  return {
    lcNo: v.lcNo.trim(),
    contractId: v.contractId,
    orderId: v.orderId || null,
    issuingBank: v.issuingBank.trim(),
    advisingBank: v.advisingBank.trim() || null,
    amount: v.amount.trim(),
    tolerancePercent: v.tolerancePercent.trim() || null,
    issueDate: v.issueDate,
    expiryDate: v.expiryDate,
    latestShipmentDate: v.latestShipmentDate,
    presentationDays: Number(v.presentationDays.trim()),
    shippedDate: v.shippedDate || null,
    note: v.note.trim() || null,
  };
}
