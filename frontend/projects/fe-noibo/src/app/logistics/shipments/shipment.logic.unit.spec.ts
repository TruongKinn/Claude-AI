import { describe, expect, it } from 'vitest';
import { toShipmentWriteBody } from './shipment.logic';

const FORM = { orderId: 'o1', mode: 'SEA' as const, carrier: ' MSC ', blNo: 'BL-9', awbNo: '176-1', etd: '2026-12-26', eta: '' };

describe('toShipmentWriteBody', () => {
  it('đường biển chỉ gửi số B/L, bỏ khoảng trắng và ô trống', () => {
    expect(toShipmentWriteBody(FORM)).toEqual({
      orderId: 'o1', mode: 'SEA', carrier: 'MSC', blNo: 'BL-9', awbNo: undefined, etd: '2026-12-26T00:00:00Z', eta: undefined,
    });
  });

  it('đường hàng không chỉ gửi số AWB', () => {
    const body = toShipmentWriteBody({ ...FORM, mode: 'AIR' });
    expect(body.awbNo).toBe('176-1');
    expect(body.blNo).toBeUndefined();
  });
});
