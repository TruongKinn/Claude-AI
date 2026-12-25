import { describe, expect, it } from 'vitest';
import { movementSign, projectStock, signedQuantity } from './stock.logic';

describe('projectStock', () => {
  it('adds an inbound quantity with decimal precision', () => {
    expect(projectStock('10.5000', 'IN', '0.2500')).toEqual({ ok: true, next: '10.7500' });
  });

  it('subtracts an outbound quantity', () => {
    expect(projectStock('10.0000', 'OUT', '4.0000')).toEqual({ ok: true, next: '6.0000' });
  });

  it('refuses an outbound quantity above the balance', () => {
    expect(projectStock('3.0000', 'OUT', '3.0001')).toEqual({ ok: false, error: 'INSUFFICIENT_STOCK' });
  });

  it('allows an adjustment in either direction but never a negative balance', () => {
    expect(projectStock('5.0000', 'ADJUST', '-2.0000')).toEqual({ ok: true, next: '3.0000' });
    expect(projectStock('5.0000', 'ADJUST', '-6.0000')).toEqual({ ok: false, error: 'NEGATIVE_BALANCE' });
  });

  it('rejects zero, negative inbound and malformed quantities', () => {
    expect(projectStock('5.0000', 'IN', '0')).toEqual({ ok: false, error: 'ZERO_NOT_ALLOWED' });
    expect(projectStock('5.0000', 'IN', '-1')).toEqual({ ok: false, error: 'NEGATIVE_NOT_ALLOWED' });
    expect(projectStock('5.0000', 'IN', '1.00001')).toEqual({ ok: false, error: 'INVALID_QUANTITY' });
  });

  it('computes the movement sign for display', () => {
    expect(movementSign('IN', '2')).toBe('+');
    expect(movementSign('OUT', '2')).toBe('-');
  });

  it('hiện đúng một dấu cho số lượng', () => {
    expect(signedQuantity('ADJUST', '-5')).toBe('-5');
    expect(signedQuantity('ADJUST', '5')).toBe('+5');
    expect(signedQuantity('OUT', '2')).toBe('-2');
  });
});
