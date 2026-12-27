import { xnkT } from 'shared-ui';
import type { PaymentTerm, PaymentTermTrigger } from '../models';

/**
 * Logic thuần của điều khoản thanh toán (F1): 0 đến 10 dòng, tổng phần trăm đúng 100.
 * Phần trăm có tối đa 2 số lẻ nên cộng bằng số nguyên phần trăm của phần trăm (33.33 là 3333), không qua số thực.
 */

export const MAX_PAYMENT_TERMS = 10;
export const MAX_TERM_DAYS = 365;
const FULL_HUNDREDTHS = 10_000;

export const PAYMENT_TRIGGERS: readonly PaymentTermTrigger[] = ['ORDER_DATE', 'BL_DATE', 'ARRIVAL_DATE'];

/** Dòng đang nhập trên form: giữ nguyên chữ người dùng gõ. key chỉ để theo dõi dòng khi đổi thứ tự. */
export interface PaymentTermDraft {
  key: number;
  percent: string;
  trigger: PaymentTermTrigger;
  days: string;
}

export type PaymentTermsProblem = 'TOO_MANY' | 'PERCENT' | 'DAYS' | 'TOTAL';

/** "33.3" thành 3330. Null khi sai định dạng (quá 3 số nguyên hoặc quá 2 số lẻ). */
export function percentToHundredths(text: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) {
    return null;
  }
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

/** 3330 thành "33.3", 10000 thành "100". */
export function formatHundredths(value: number): string {
  const fraction = String(value % 100).padStart(2, '0').replace(/0+$/, '');
  const whole = String(Math.trunc(value / 100));
  return fraction ? `${whole}.${fraction}` : whole;
}

export function isPercentValid(text: string): boolean {
  const value = percentToHundredths(text);
  return value !== null && value > 0 && value <= FULL_HUNDREDTHS;
}

export function isDaysValid(text: string): boolean {
  const value = text.trim();
  return /^\d{1,3}$/.test(value) && Number(value) <= MAX_TERM_DAYS;
}

/** Tổng các dòng đã nhập đúng; dòng sai định dạng không cộng (đã có lỗi riêng ở dòng đó). */
export function termsTotal(drafts: readonly PaymentTermDraft[]): number {
  return drafts.reduce((sum, d) => sum + (percentToHundredths(d.percent) ?? 0), 0);
}

/** Lỗi đầu tiên của cả danh sách. Rỗng là hợp lệ: hợp đồng chưa thỏa thuận điều khoản. */
export function paymentTermsProblem(drafts: readonly PaymentTermDraft[]): PaymentTermsProblem | null {
  if (drafts.length === 0) {
    return null;
  }
  if (drafts.length > MAX_PAYMENT_TERMS) {
    return 'TOO_MANY';
  }
  if (drafts.some((d) => !isPercentValid(d.percent))) {
    return 'PERCENT';
  }
  if (drafts.some((d) => !isDaysValid(d.days))) {
    return 'DAYS';
  }
  return termsTotal(drafts) === FULL_HUNDREDTHS ? null : 'TOTAL';
}

/** Dòng mới: gợi ý phần còn thiếu để tổng đủ 100. */
export function newTermDraft(drafts: readonly PaymentTermDraft[]): PaymentTermDraft {
  const missing = FULL_HUNDREDTHS - termsTotal(drafts);
  return {
    key: nextKey(drafts),
    percent: missing > 0 ? formatHundredths(missing) : '',
    trigger: 'ORDER_DATE',
    days: '0',
  };
}

function nextKey(drafts: readonly PaymentTermDraft[]): number {
  return drafts.reduce((max, d) => Math.max(max, d.key), 0) + 1;
}

/** Đổi chỗ dòng với dòng liền trên (-1) hoặc liền dưới (1). Ra ngoài danh sách thì giữ nguyên. */
export function moveTerm(drafts: readonly PaymentTermDraft[], index: number, step: -1 | 1): PaymentTermDraft[] {
  const out = [...drafts];
  const from = out[index];
  const to = out[index + step];
  if (from && to) {
    out[index] = to;
    out[index + step] = from;
  }
  return out;
}

export function toTermDrafts(terms: readonly PaymentTerm[] | null | undefined): PaymentTermDraft[] {
  return (terms ?? []).map((t, i) => {
    const hundredths = percentToHundredths(t.percent);
    return {
      key: i + 1,
      percent: hundredths === null ? t.percent : formatHundredths(hundredths),
      trigger: t.trigger,
      days: String(t.days),
    };
  });
}

/** Nội dung gửi API. Chỉ gọi khi paymentTermsProblem trả null. */
export function toPaymentTerms(drafts: readonly PaymentTermDraft[]): PaymentTerm[] {
  return drafts.map((d) => ({ percent: d.percent.trim(), trigger: d.trigger, days: Number(d.days.trim()) }));
}

/** Tên mốc tính hạn, viết thường để ghép vào câu. */
export function triggerMilestone(trigger: PaymentTermTrigger): string {
  switch (trigger) {
    case 'ORDER_DATE':
      return xnkT('ngày đặt hàng');
    case 'BL_DATE':
      return xnkT('ngày vận đơn');
    case 'ARRIVAL_DATE':
      return xnkT('ngày hàng đến');
  }
}

/** Nhãn mốc trong ô chọn. */
export function triggerLabel(trigger: PaymentTermTrigger): string {
  switch (trigger) {
    case 'ORDER_DATE':
      return xnkT('Ngày đặt hàng');
    case 'BL_DATE':
      return xnkT('Ngày vận đơn');
    case 'ARRIVAL_DATE':
      return xnkT('Ngày hàng đến');
  }
}

/** "30% ngay ngày đặt hàng; 70% sau 30 ngày kể từ ngày vận đơn". Rỗng khi chưa có điều khoản. */
export function paymentTermsSummary(terms: readonly PaymentTerm[] | null | undefined): string {
  return (terms ?? [])
    .map((t) => {
      const hundredths = percentToHundredths(t.percent);
      const percent = hundredths === null ? t.percent : formatHundredths(hundredths);
      const milestone = triggerMilestone(t.trigger);
      return t.days === 0
        ? xnkT('{percent}% ngay {milestone}', { percent, milestone })
        : xnkT('{percent}% sau {days} ngày kể từ {milestone}', { percent, days: t.days, milestone });
    })
    .join('; ');
}

export function paymentTermsProblemText(problem: PaymentTermsProblem): string {
  switch (problem) {
    case 'TOO_MANY':
      return xnkT('Tối đa {max} đợt thanh toán.', { max: MAX_PAYMENT_TERMS });
    case 'PERCENT':
      return xnkT('Phần trăm phải lớn hơn 0, không quá 100 và tối đa 2 chữ số thập phân.');
    case 'DAYS':
      return xnkT('Số ngày phải là số nguyên từ 0 đến {max}.', { max: MAX_TERM_DAYS });
    case 'TOTAL':
      return xnkT('Tổng phần trăm các đợt phải đúng 100.');
  }
}
