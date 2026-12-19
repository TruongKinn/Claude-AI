import { compareDecimal, parseDecimal, sumDecimal } from '../../trade/trade.logic';
import type { AccountKind } from '../finance.models';

/** Thanh toán theo hướng: phải thu (AR) nhận tiền (IN), phải trả (AP) trả tiền (OUT). */
export function paymentDirectionFor(kind: AccountKind): 'IN' | 'OUT' {
  return kind === 'AR' ? 'IN' : 'OUT';
}

export interface AllocationLine {
  accountItemId: string;
  amount: string;
}

export type AllocationError = 'NO_LINES' | 'MISSING_ACCOUNT' | 'NON_POSITIVE' | 'INVALID_AMOUNT' | 'EXCEEDS_PAYMENT' | 'EXCEEDS_OUTSTANDING';

/** Số tiền: tối đa 15 chữ số nguyên và 4 chữ số thập phân. */
export const AMOUNT_PATTERN = /^\d{1,15}(\.\d{1,4})?$/;
export const CURRENCY_PATTERN = /^[A-Z]{3}$/;

/** Chuẩn hóa đồng tiền người dùng gõ: bỏ khoảng trắng, viết hoa ("usd" thành "USD"). */
export function normalizeCurrency(raw: string): string {
  return raw.trim().toUpperCase();
}

export type PaymentHeaderError = 'PARTNER_REQUIRED' | 'BRANCH_REQUIRED' | 'CURRENCY_INVALID' | 'AMOUNT_INVALID' | 'PAID_AT_REQUIRED';

export interface PaymentHeader {
  partnerId: string;
  branchId: string;
  currency: string;
  amount: string;
  paidAt: string;
}

/** Kiểm tra phần đầu của phiếu thanh toán, trả lỗi đầu tiên theo thứ tự các ô trên form. */
export function checkPaymentHeader(header: PaymentHeader): PaymentHeaderError | null {
  if (!header.partnerId) {
    return 'PARTNER_REQUIRED';
  }
  if (!header.branchId) {
    return 'BRANCH_REQUIRED';
  }
  if (!CURRENCY_PATTERN.test(header.currency)) {
    return 'CURRENCY_INVALID';
  }
  if (!AMOUNT_PATTERN.test(header.amount.trim())) {
    return 'AMOUNT_INVALID';
  }
  if (!header.paidAt) {
    return 'PAID_AT_REQUIRED';
  }
  return null;
}

/**
 * Kiểm tra phân bổ thanh toán trước khi gửi: tổng phân bổ không vượt số tiền thanh toán (data-model.md mục 4),
 * mỗi dòng không vượt số còn lại của khoản công nợ. Backend vẫn kiểm tra lại.
 * outstandingById: số còn lại theo id khoản công nợ; thiếu id thì không kiểm tra dòng đó.
 */
export function checkAllocations(
  paymentAmount: string,
  lines: readonly AllocationLine[],
  outstandingById: Readonly<Record<string, string>> = {},
): AllocationError | null {
  if (lines.length === 0) {
    return 'NO_LINES';
  }
  const payment = parseDecimal(paymentAmount);
  if (payment === null) {
    return 'INVALID_AMOUNT';
  }
  for (const line of lines) {
    if (line.accountItemId === '') {
      return 'MISSING_ACCOUNT';
    }
    const amount = parseDecimal(line.amount);
    if (amount === null) {
      return 'INVALID_AMOUNT';
    }
    if (amount <= 0n) {
      return 'NON_POSITIVE';
    }
    const outstanding = outstandingById[line.accountItemId];
    if (outstanding !== undefined && compareDecimal(line.amount, outstanding) === 1) {
      return 'EXCEEDS_OUTSTANDING';
    }
  }
  const total = sumDecimal(lines.map((l) => l.amount));
  if (total === null || compareDecimal(total, paymentAmount) === 1) {
    return 'EXCEEDS_PAYMENT';
  }
  return null;
}

/** Tổng phân bổ (chuỗi 4 chữ số), null nếu có dòng sai định dạng. */
export function allocatedTotal(lines: readonly AllocationLine[]): string | null {
  return sumDecimal(lines.map((l) => l.amount));
}

/** Số còn lại sau khi phân bổ: tiền thanh toán trừ tổng phân bổ (không âm, dùng để hiện gợi ý). */
export function unallocatedRemainder(paymentAmount: string, lines: readonly AllocationLine[]): string | null {
  const total = allocatedTotal(lines);
  if (total === null) {
    return null;
  }
  const diff = sumDecimal([paymentAmount, `-${total}`]);
  return diff === null ? null : diff;
}
