import type { ContainerItem, ShipmentStatus } from '../logistics.models';

/**
 * Máy trạng thái lô hàng (data-model.md mục 3): chỉ đi tiến theo thứ tự, không nhảy cóc.
 * Hủy được trước IN_TRANSIT. Backend vẫn kiểm tra lại mọi lần chuyển.
 */
export const SHIPMENT_FLOW: readonly ShipmentStatus[] = [
  'PLANNED',
  'BOOKED',
  'IN_TRANSIT',
  'ARRIVED',
  'CUSTOMS_CLEARANCE',
  'DELIVERED',
  'CLOSED',
];

/** Trạng thái kế tiếp, hoặc null nếu đã đóng hoặc đã hủy. */
export function nextShipmentStatus(status: ShipmentStatus): ShipmentStatus | null {
  const i = SHIPMENT_FLOW.indexOf(status);
  if (i < 0 || i === SHIPMENT_FLOW.length - 1) {
    return null;
  }
  return SHIPMENT_FLOW[i + 1] ?? null;
}

export function canCancelShipment(status: ShipmentStatus): boolean {
  return status === 'PLANNED' || status === 'BOOKED';
}

/** Nhập kho chỉ cho lô hàng đã ARRIVED trở đi (FR-017). */
export function isInboundAllowed(status: ShipmentStatus): boolean {
  const i = SHIPMENT_FLOW.indexOf(status);
  return i >= SHIPMENT_FLOW.indexOf('ARRIVED');
}

/** Container trùng số (không phân biệt hoa thường, bỏ khoảng trắng thừa) trong một lô hàng. */
export function duplicateContainerNos(containers: readonly ContainerItem[]): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const c of containers) {
    const key = c.containerNo.trim().toUpperCase();
    if (key === '') {
      continue;
    }
    if (seen.has(key)) {
      dups.add(key);
    }
    seen.add(key);
  }
  return [...dups];
}
