import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import {
  CRYPTO_SERVICES,
  cryptoErrorDetail,
  encryptedPercent,
  fieldTotals,
  hasPlaintext,
  keyStorageLabel,
  serviceLabelOf,
  totalPlaintext,
} from './crypto.logic';
import type { CryptoFieldStatus } from './crypto.logic';

function field(overrides: Partial<CryptoFieldStatus>): CryptoFieldStatus {
  return {
    entity: 'AccountItem',
    table: 'account_item',
    column: 'outstanding_amount',
    rows: 10,
    withValue: 10,
    encrypted: 10,
    plaintext: 0,
    ...overrides,
  };
}

describe('crypto.logic', () => {
  it('reports the encrypted percentage and treats an empty column as complete', () => {
    expect(encryptedPercent(field({ withValue: 4, encrypted: 3, plaintext: 1 }))).toBe(75);
    expect(encryptedPercent(field({ withValue: 0, encrypted: 0, plaintext: 0 }))).toBe(100);
  });

  it('flags columns that still hold plaintext', () => {
    expect(hasPlaintext(field({ plaintext: 2 }))).toBe(true);
    expect(hasPlaintext(field({ plaintext: 0 }))).toBe(false);
    expect(totalPlaintext([field({ plaintext: 2 }), field({ plaintext: 3 })])).toBe(5);
  });

  it('sums encrypted and populated values across columns', () => {
    expect(fieldTotals([])).toEqual({ encrypted: 0, withValue: 0 });
    expect(
      fieldTotals([field({ withValue: 4, encrypted: 3 }), field({ withValue: 0, encrypted: 0 }), field({ withValue: 6, encrypted: 6 })]),
    ).toEqual({ encrypted: 9, withValue: 10 });
  });

  it('lists exactly the three services that hold money columns', () => {
    expect(CRYPTO_SERVICES.map((s) => s.code)).toEqual(['finance', 'trade', 'master']);
    for (const service of CRYPTO_SERVICES) {
      expect(service.base).toBe(`/api/${service.code}/v1/admin/crypto`);
    }
    expect(serviceLabelOf('finance')).toBe('Tài chính');
    expect(serviceLabelOf('unknown')).toBe('unknown');
  });

  it('shows where the key material is kept without exposing it', () => {
    expect(keyStorageLabel('kek')).toContain('KEK');
    expect(keyStorageLabel('raw')).toContain('chưa có KEK');
  });

  it('reads the problem-detail message when one is present', () => {
    expect(cryptoErrorDetail({ error: { detail: '  Sai khóa  ' } })).toBe('Sai khóa');
    expect(cryptoErrorDetail({ error: {} })).toBeNull();
    expect(cryptoErrorDetail(null)).toBeNull();
  });
});
