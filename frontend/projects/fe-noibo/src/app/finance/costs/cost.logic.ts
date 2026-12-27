import { xnkT } from 'shared-ui';
import { parseDecimal, sumDecimal } from '../../trade/trade.logic';
import type { CostType, LandedCostItem, OrderCostItem, OrderProfitItem } from '../finance.models';

export const COST_TYPES: readonly CostType[] = ['FREIGHT', 'INSURANCE', 'PORT', 'CUSTOMS_FEE', 'TRUCKING', 'STORAGE', 'OTHER'];

export function costTypeLabel(type: CostType): string {
  switch (type) {
    case 'FREIGHT':
      return xnkT('Cước vận chuyển quốc tế');
    case 'INSURANCE':
      return xnkT('Bảo hiểm');
    case 'PORT':
      return xnkT('Phí cảng');
    case 'CUSTOMS_FEE':
      return xnkT('Phí hải quan');
    case 'TRUCKING':
      return xnkT('Vận chuyển nội địa');
    case 'STORAGE':
      return xnkT('Lưu kho, lưu bãi');
    case 'OTHER':
      return xnkT('Khác');
  }
}

/** Tổng quy đổi VND của các khoản còn hiệu lực. Null khi có số sai định dạng. */
export function activeCostTotal(costs: readonly OrderCostItem[]): string | null {
  return sumDecimal(costs.filter((c) => !c.voided).map((c) => c.baseAmount));
}

export function isLoss(profit: string | null | undefined): boolean {
  const value = parseDecimal(profit);
  return value !== null && value < 0n;
}

/** Vì sao giá vốn chưa đầy đủ, bằng lời; null khi đã đầy đủ. */
export function landedIncompleteText(landed: Pick<LandedCostItem, 'complete' | 'lines' | 'taxStage'>): string | null {
  if (landed.complete) {
    return null;
  }
  if (landed.lines.length === 0) {
    return xnkT('Chưa tính được giá vốn: đơn được duyệt trước khi có chức năng này nên thiếu dữ liệu dòng hàng.');
  }
  return landed.taxStage === 'NONE'
    ? xnkT('Giá vốn chưa đầy đủ: chưa có thuế nhập khẩu của đơn. Số dưới đây sẽ tăng khi có thuế.')
    : xnkT('Giá vốn chưa đầy đủ: còn thiếu dữ liệu dòng hàng hoặc thuế nhập khẩu.');
}

/** Vì sao chưa tính được lãi/lỗ, bằng lời; null khi đã đầy đủ. */
export function profitIncompleteText(profit: Pick<OrderProfitItem, 'complete' | 'missingCostProductIds'>): string | null {
  if (profit.complete) {
    return null;
  }
  const count = profit.missingCostProductIds.length;
  return count > 0
    ? xnkT('Chưa tính được lãi/lỗ: {count} sản phẩm chưa có giá nhập ở chi nhánh này tính đến ngày đơn.', { count })
    : xnkT('Chưa tính được lãi/lỗ: đơn được duyệt trước khi có chức năng này nên thiếu dữ liệu dòng hàng.');
}

/** Câu nhắc bắt buộc đi kèm mọi số lãi/lỗ và giá vốn. */
export function managementEstimateNote(): string {
  return xnkT('Đây là ước tính quản trị, không phải số liệu kế toán.');
}
