import { describe, expect, it } from 'vitest';
import { listPartnerConfirmation, partnerConfirmationTone, visiblePartnerConfirmation } from './partner-confirmation.logic';

describe('phản hồi của đối tác', () => {
  it('"chưa phản hồi" chỉ hiện khi đối tác còn phản hồi được', () => {
    expect(visiblePartnerConfirmation({ status: 'APPROVED', partnerConfirmation: 'PENDING' })).toBe('PENDING');
    expect(visiblePartnerConfirmation({ status: 'IN_FULFILLMENT', partnerConfirmation: 'PENDING' })).toBe('PENDING');
    expect(visiblePartnerConfirmation({ status: 'DRAFT', partnerConfirmation: 'PENDING' })).toBeNull();
    expect(visiblePartnerConfirmation({ status: 'APPROVED' })).toBeNull();
  });

  it('phản hồi đã có thì luôn hiện, kể cả đơn đã hoàn tất', () => {
    expect(visiblePartnerConfirmation({ status: 'COMPLETED', partnerConfirmation: 'CONFIRMED' })).toBe('CONFIRMED');
  });

  it('danh sách chỉ gắn nhãn khi đã phản hồi', () => {
    expect(listPartnerConfirmation({ partnerConfirmation: 'PENDING' })).toBeNull();
    expect(listPartnerConfirmation({ partnerConfirmation: 'CHANGE_REQUESTED' })).toBe('CHANGE_REQUESTED');
    expect(partnerConfirmationTone('CHANGE_REQUESTED')).toBe('pending');
  });
});
