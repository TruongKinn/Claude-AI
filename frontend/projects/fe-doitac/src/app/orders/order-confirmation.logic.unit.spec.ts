import { describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { TradeService } from 'api-client';
import { ApiProblemError } from 'shared-ui';
import type { PartnerConfirmation, PartnerOrder } from '../partner-api/partner.api';
import {
  OrderResponder,
  canRespondToOrder,
  checkChangeNote,
  confirmationToShow,
  isAwaitingConfirmation,
} from './order-confirmation.logic';

const PERMISSIONS = ['order:read', 'order:confirm'];
const S = TradeService.OrderStatus;

function order(status: TradeService.OrderStatus, partnerConfirmation?: PartnerConfirmation): PartnerOrder {
  return {
    id: 'o1',
    no: 'DH-1',
    contractId: 'c1',
    partnerId: 'p1',
    branchId: 'b1',
    direction: TradeService.Direction.Export,
    currency: 'USD',
    status,
    partnerConfirmation,
    lines: [{ productId: 'x', quantity: '1', unitPrice: '1' }],
    version: 1,
  };
}

describe('quyền phản hồi đơn', () => {
  it.each([S.Approved, S.InFulfillment])('cho phép ở %s khi chưa xác nhận, kể cả đã yêu cầu sửa', (status) => {
    expect(canRespondToOrder(order(status), PERMISSIONS)).toBe(true);
    expect(canRespondToOrder(order(status, 'PENDING'), PERMISSIONS)).toBe(true);
    expect(canRespondToOrder(order(status, 'CHANGE_REQUESTED'), PERMISSIONS)).toBe(true);
    expect(canRespondToOrder(order(status, 'CONFIRMED'), PERMISSIONS)).toBe(false);
  });

  it.each([S.Draft, S.Submitted, S.Rejected, S.Completed, S.Cancelled])('không cho ở %s', (status) => {
    expect(canRespondToOrder(order(status, 'PENDING'), PERMISSIONS)).toBe(false);
  });

  it('không cho khi thiếu order:confirm', () => {
    expect(canRespondToOrder(order(S.Approved), ['order:read'])).toBe(false);
  });
});

describe('trạng thái hiển thị', () => {
  it('chỉ báo chờ khi đơn đang nhận phản hồi, và luôn hiện phản hồi đã gửi', () => {
    expect(confirmationToShow(order(S.Approved))).toBe('PENDING');
    expect(confirmationToShow(order(S.Submitted, 'PENDING'))).toBeNull();
    expect(confirmationToShow(order(S.Completed, 'PENDING'))).toBeNull();
    expect(confirmationToShow(order(S.Completed, 'CONFIRMED'))).toBe('CONFIRMED');
  });

  it('đơn đã yêu cầu sửa không còn tính là chờ đối tác', () => {
    expect(isAwaitingConfirmation(order(S.Approved, 'PENDING'))).toBe(true);
    expect(isAwaitingConfirmation(order(S.Approved, 'CHANGE_REQUESTED'))).toBe(false);
  });
});

describe('checkChangeNote', () => {
  it('bắt buộc và tối đa 1000 ký tự', () => {
    expect(checkChangeNote('  \n ')).toBe('required');
    expect(checkChangeNote('a'.repeat(1000))).toBeNull();
    expect(checkChangeNote('a'.repeat(1001))).toBe('tooLong');
  });
});

describe('OrderResponder', () => {
  function setup(respondToOrder = vi.fn(), getOrder = vi.fn()) {
    let n = 0;
    const responder = new OrderResponder({ respondToOrder, getOrder }, () => `key-${++n}`);
    responder.order.set(order(S.Approved, 'PENDING'));
    return { responder, respondToOrder, getOrder };
  }

  it('gửi yêu cầu sửa kèm nội dung đã cắt khoảng trắng và giữ dòng hàng khi phản hồi không có', async () => {
    const { lines: _lines, ...reply } = order(S.Approved, 'CHANGE_REQUESTED');
    const { responder, respondToOrder } = setup(vi.fn(() => of({ ...reply, partnerNote: 'sửa' })));
    expect(await responder.respond('CHANGE_REQUESTED', ' sửa ')).toBe(true);
    expect(respondToOrder).toHaveBeenCalledWith('o1', { decision: 'CHANGE_REQUESTED', note: 'sửa' }, 'key-1');
    expect(responder.order()?.partnerConfirmation).toBe('CHANGE_REQUESTED');
    expect(responder.order()?.lines).toHaveLength(1);
  });

  it('mất mạng rồi bấm lại: cùng khóa', async () => {
    const respond = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new ApiProblemError({ code: 'NETWORK_ERROR' }, 0)))
      .mockReturnValueOnce(of(order(S.Approved, 'CONFIRMED')));
    const { responder } = setup(respond);
    expect(await responder.respond('CONFIRMED')).toBe(false);
    expect(responder.error()).not.toBeNull();
    expect(await responder.respond('CONFIRMED')).toBe(true);
    expect(respond.mock.calls.map((c) => c[2])).toEqual(['key-1', 'key-1']);
    expect(responder.error()).toBeNull();
  });

  it('409: tải lại đơn, báo cho người dùng, lần sau dùng khóa mới', async () => {
    const respond = vi.fn(() => throwError(() => new ApiProblemError({ code: 'INVALID_STATE_TRANSITION' }, 409)));
    const { responder, getOrder } = setup(respond, vi.fn(() => of(order(S.Cancelled, 'PENDING'))));
    expect(await responder.respond('CONFIRMED')).toBe(false);
    expect(getOrder).toHaveBeenCalledWith('o1');
    expect(responder.order()?.status).toBe(S.Cancelled);
    expect(responder.error()).toContain('vừa thay đổi');
    await responder.respond('CONFIRMED');
    expect(respond.mock.calls.map((c) => (c as unknown[])[2])).toEqual(['key-1', 'key-2']);
  });
});
