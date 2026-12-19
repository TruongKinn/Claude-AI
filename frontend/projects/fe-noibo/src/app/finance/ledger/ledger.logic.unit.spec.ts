import { describe, expect, it } from 'vitest';
import { checkAllocations, checkPaymentHeader, normalizeCurrency } from './ledger.logic';

const header = { partnerId: 'p1', branchId: 'b1', currency: 'USD', amount: '100', paidAt: '2026-12-19' };

describe('normalizeCurrency', () => {
  it('upper-cases and trims what the user typed', () => {
    expect(normalizeCurrency('usd')).toBe('USD');
    expect(normalizeCurrency(' vnd ')).toBe('VND');
    expect(normalizeCurrency('')).toBe('');
  });
});

describe('checkPaymentHeader', () => {
  it('accepts a complete header', () => {
    expect(checkPaymentHeader(header)).toBeNull();
  });

  it('rejects a lower-case currency instead of failing silently', () => {
    expect(checkPaymentHeader({ ...header, currency: 'usd' })).toBe('CURRENCY_INVALID');
  });

  it('reports the first missing field in form order', () => {
    expect(checkPaymentHeader({ ...header, partnerId: '', branchId: '' })).toBe('PARTNER_REQUIRED');
    expect(checkPaymentHeader({ ...header, branchId: '' })).toBe('BRANCH_REQUIRED');
    expect(checkPaymentHeader({ ...header, amount: '' })).toBe('AMOUNT_INVALID');
    expect(checkPaymentHeader({ ...header, amount: '1.23456' })).toBe('AMOUNT_INVALID');
    expect(checkPaymentHeader({ ...header, paidAt: '' })).toBe('PAID_AT_REQUIRED');
  });
});

describe('checkAllocations', () => {
  it('rejects a line with an amount but no receivable selected', () => {
    expect(checkAllocations('11111111', [{ accountItemId: '', amount: '11111111' }], {})).toBe('MISSING_ACCOUNT');
  });

  it('accepts a line within the payment and the outstanding amount', () => {
    expect(checkAllocations('100', [{ accountItemId: 'a1', amount: '60' }], { a1: '80' })).toBeNull();
  });

  it('rejects a line above the outstanding amount', () => {
    expect(checkAllocations('100', [{ accountItemId: 'a1', amount: '90' }], { a1: '80' })).toBe('EXCEEDS_OUTSTANDING');
  });

  it('rejects a total above the payment amount', () => {
    expect(checkAllocations('50', [{ accountItemId: 'a1', amount: '60' }], { a1: '80' })).toBe('EXCEEDS_PAYMENT');
  });

  it('requires at least one line', () => {
    expect(checkAllocations('100', [], {})).toBe('NO_LINES');
  });
});
