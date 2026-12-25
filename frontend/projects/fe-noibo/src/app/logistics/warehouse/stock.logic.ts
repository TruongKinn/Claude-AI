import { parseDecimal, sumDecimal } from '../../trade/trade.logic';
import type { MovementType } from '../logistics.models';

/**
 * Toán tồn kho (thuần, không phụ thuộc Angular). Số lượng là chuỗi thập phân tối đa 4 chữ số,
 * tính bằng số nguyên qua trade.logic (không qua số thực). Backend là nơi chặn xuất vượt tồn (INSUFFICIENT_STOCK).
 */

export type StockProjectionError =
  | 'INVALID_QUANTITY'
  | 'ZERO_NOT_ALLOWED'
  | 'NEGATIVE_NOT_ALLOWED'
  | 'INSUFFICIENT_STOCK'
  | 'NEGATIVE_BALANCE';

export type StockProjection = { ok: true; next: string } | { ok: false; error: StockProjectionError };

/**
 * Tồn sau khi ghi một lượt.
 * IN cộng, OUT trừ (không được vượt tồn), ADJUST cộng số dương hoặc âm nhưng tồn không được âm.
 * IN và OUT phải dương; ADJUST khác 0.
 */
export function projectStock(current: string, type: MovementType, quantity: string): StockProjection {
  const qty = parseDecimal(quantity);
  const balance = parseDecimal(current);
  if (qty === null || balance === null) {
    return { ok: false, error: 'INVALID_QUANTITY' };
  }
  if (qty === 0n) {
    return { ok: false, error: 'ZERO_NOT_ALLOWED' };
  }
  if (type !== 'ADJUST' && qty < 0n) {
    return { ok: false, error: 'NEGATIVE_NOT_ALLOWED' };
  }
  if (type === 'OUT') {
    if (qty > balance) {
      return { ok: false, error: 'INSUFFICIENT_STOCK' };
    }
    return { ok: true, next: sumDecimal([current, `-${quantity.trim().replace(/^-/, '')}`]) ?? '0.0000' };
  }
  const next = sumDecimal([current, quantity]);
  if (next === null) {
    return { ok: false, error: 'INVALID_QUANTITY' };
  }
  if ((parseDecimal(next) ?? 0n) < 0n) {
    return { ok: false, error: 'NEGATIVE_BALANCE' };
  }
  return { ok: true, next };
}

/** Dấu hiển thị của lượt ghi: + cho nhập, - cho xuất; điều chỉnh theo dấu của số lượng. */
export function movementSign(type: MovementType, quantity: string): '+' | '-' | '' {
  if (type === 'IN') {
    return '+';
  }
  if (type === 'OUT') {
    return '-';
  }
  const q = parseDecimal(quantity);
  if (q === null || q === 0n) {
    return '';
  }
  return q > 0n ? '+' : '-';
}

/** Số lượng kèm đúng một dấu: điều chỉnh giảm đã mang dấu trừ sẵn trong số lượng. */
export function signedQuantity(type: MovementType, quantity: string): string {
  return movementSign(type, quantity) + quantity.trim().replace(/^[+-]/, '');
}
