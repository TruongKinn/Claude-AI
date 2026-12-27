import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import type { OrderCostItem } from '../finance.models';
import { activeCostTotal, isLoss, landedIncompleteText, profitIncompleteText } from './cost.logic';

const cost = (baseAmount: string, voided = false): OrderCostItem => ({
  id: baseAmount, orderId: 'o', costType: 'FREIGHT', currency: 'USD', amount: '1', baseAmount, costDate: '2026-12-01', voided, createdAt: '',
});

describe('cost.logic', () => {
  it('tổng chi phí bỏ khoản đã hủy', () => {
    expect(activeCostTotal([cost('0.1'), cost('0.2'), cost('99', true)])).toBe('0.3000');
    expect(activeCostTotal([])).toBe('0.0000');
  });

  it('nhận ra lỗ, kể cả khoản lỗ dưới một đồng', () => {
    expect(isLoss('-0.0001')).toBe(true);
    expect(isLoss('0')).toBe(false);
    expect(isLoss(null)).toBe(false);
  });

  it('giải thích giá vốn chưa đầy đủ', () => {
    const line = { lineNo: 1, productId: 'p', quantity: '1', goodsValue: '1', allocatedCost: '0', importDuty: '0', landedTotal: '1', landedUnitCost: '1' };
    expect(landedIncompleteText({ complete: true, lines: [line], taxStage: 'FINAL' })).toBeNull();
    expect(landedIncompleteText({ complete: false, lines: [], taxStage: 'NONE' })).toContain('thiếu dữ liệu dòng hàng');
    expect(landedIncompleteText({ complete: false, lines: [line], taxStage: 'NONE' })).toContain('chưa có thuế nhập khẩu');
  });

  it('giải thích lãi/lỗ chưa tính được', () => {
    expect(profitIncompleteText({ complete: true, missingCostProductIds: [] })).toBeNull();
    expect(profitIncompleteText({ complete: false, missingCostProductIds: ['a', 'b'] })).toContain('2 sản phẩm');
    expect(profitIncompleteText({ complete: false, missingCostProductIds: [] })).toContain('duyệt trước khi có chức năng này');
  });
});
