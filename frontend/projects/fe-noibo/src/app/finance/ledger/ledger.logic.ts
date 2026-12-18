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

export type AllocationError = 'NO_LINES' | 'NON_POSITIVE' | 'INVALID_AMOUNT' | 'EXCEEDS_PAYMENT' | 'EXCEEDS_OUTSTANDING';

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
