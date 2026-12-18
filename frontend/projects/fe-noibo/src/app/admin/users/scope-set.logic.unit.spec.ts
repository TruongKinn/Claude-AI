import { describe, expect, it } from 'vitest';
import { cleanScopeSet, isEmptyScopeSet, toggleId, upsertValueLimit } from './scope-set.logic';

describe('toggleId', () => {
  it('adds a missing id and removes an existing one', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('upsertValueLimit', () => {
  it('adds a limit for a currency', () => {
    const result = upsertValueLimit([], 'USD', '150000', 2);
    expect(result).toEqual({ ok: true, list: [{ currency: 'USD', maxContractValue: '150000' }] });
  });

  it('replaces the existing limit of the same currency instead of duplicating it', () => {
    const first = upsertValueLimit([], 'USD', '100', 2);
    if (!first.ok) throw new Error('setup failed');
    const second = upsertValueLimit(first.list, 'USD', '250.50', 2);
    expect(second).toEqual({ ok: true, list: [{ currency: 'USD', maxContractValue: '250.50' }] });
  });

  it('rejects a missing currency', () => {
    expect(upsertValueLimit([], '', '100', 2)).toEqual({ ok: false, error: 'CURRENCY_REQUIRED' });
  });

  it('rejects an amount that is not a plain decimal', () => {
    expect(upsertValueLimit([], 'USD', '1,000', 2)).toEqual({ ok: false, error: 'AMOUNT_INVALID' });
    expect(upsertValueLimit([], 'USD', '-5', 2)).toEqual({ ok: false, error: 'AMOUNT_INVALID' });
  });

  it('rejects zero and amounts with more decimals than the currency scale', () => {
    expect(upsertValueLimit([], 'USD', '0', 2)).toEqual({ ok: false, error: 'AMOUNT_NOT_POSITIVE' });
    expect(upsertValueLimit([], 'JPY', '10.5', 0)).toEqual({ ok: false, error: 'AMOUNT_SCALE' });
  });
});

describe('cleanScopeSet', () => {
  it('removes duplicate ids and omits empty lists', () => {
    expect(
      cleanScopeSet({ branchIds: ['hn', 'hn', 'hcm'], partnerIds: [], currencies: ['USD'], contractValueLimits: [] }),
    ).toEqual({ branchIds: ['hn', 'hcm'], currencies: ['USD'] });
  });

  it('returns an empty object when nothing is selected', () => {
    expect(cleanScopeSet({})).toEqual({});
    expect(isEmptyScopeSet(cleanScopeSet({ branchIds: [] }))).toBe(true);
  });

  it('keeps the representation the scope rule needs: BRANCH and CURRENCY are AND-ed across types', () => {
    const scope = cleanScopeSet({ branchIds: ['hn', 'hcm'], currencies: ['USD', 'EUR'] });
    expect(scope.branchIds).toEqual(['hn', 'hcm']);
    expect(scope.currencies).toEqual(['USD', 'EUR']);
  });
});
