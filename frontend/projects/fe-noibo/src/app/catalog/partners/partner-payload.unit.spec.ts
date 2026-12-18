import { describe, expect, it } from 'vitest';
import { isMaskedValue, sensitiveToSend, toPartnerWrite } from './partner-payload';

const base = {
  code: ' DT-A ',
  name: 'Shenzhen Lotus Trading',
  country: 'cn',
  type: 'SUPPLIER' as const,
  contacts: [],
};

describe('isMaskedValue', () => {
  it('recognises the masked form returned by the API', () => {
    expect(isMaskedValue('****1234')).toBe(true);
    expect(isMaskedValue('  **9876')).toBe(true);
  });

  it('does not treat real values or empty values as masked', () => {
    expect(isMaskedValue('0312345678')).toBe(false);
    expect(isMaskedValue('')).toBe(false);
    expect(isMaskedValue(null)).toBe(false);
    expect(isMaskedValue(undefined)).toBe(false);
  });
});

describe('sensitiveToSend', () => {
  it('omits an unchanged masked value so the stored value is not overwritten', () => {
    expect(sensitiveToSend('****1234')).toBeUndefined();
  });

  it('omits a blank value', () => {
    expect(sensitiveToSend('')).toBeUndefined();
    expect(sensitiveToSend('   ')).toBeUndefined();
    expect(sensitiveToSend(undefined)).toBeUndefined();
  });

  it('sends a newly typed value, trimmed', () => {
    expect(sensitiveToSend('  0312345678 ')).toBe('0312345678');
  });
});

describe('toPartnerWrite', () => {
  it('normalises code, name and country and leaves masked taxNo and bankAccount out of the body', () => {
    const body = toPartnerWrite({ ...base, taxNo: '****1234', bankAccount: '****5678' });
    expect(body).toEqual({
      code: 'DT-A',
      name: 'Shenzhen Lotus Trading',
      country: 'CN',
      type: 'SUPPLIER',
      contacts: [],
    });
    expect('taxNo' in body).toBe(false);
    expect('bankAccount' in body).toBe(false);
  });

  it('includes sensitive fields only when the user entered a new value', () => {
    const body = toPartnerWrite({ ...base, taxNo: '0312345678', bankAccount: '****5678' });
    expect(body.taxNo).toBe('0312345678');
    expect('bankAccount' in body).toBe(false);
  });

  it('drops empty optional fields', () => {
    const body = toPartnerWrite({ ...base, address: '  ', defaultCurrency: '' });
    expect('address' in body).toBe(false);
    expect('defaultCurrency' in body).toBe(false);
  });
});
