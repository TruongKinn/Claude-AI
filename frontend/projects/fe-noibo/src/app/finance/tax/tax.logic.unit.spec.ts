import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import type { TaxCalculationItem } from '../finance.models';
import { taxHeadline, taxStageLabel, taxStageNote } from '../finance-labels';
import { effectiveTaxCalculations, estimateDelta, taxRangesOverlap, taxStageOfOrder, taxTotal } from './tax.logic';

function calc(partial: Partial<TaxCalculationItem> & Pick<TaxCalculationItem, 'stage' | 'taxAmount'>): TaxCalculationItem {
  return {
    orderLineId: 'line-1',
    hsCode: '8471',
    taxType: 'IMPORT_DUTY',
    taxRateId: 'r1',
    rate: '0.1',
    basisAmount: '100.0000',
    currency: 'VND',
    ...partial,
  } as TaxCalculationItem;
}

describe('tax estimate versus final', () => {
  const estimate = calc({ stage: 'ESTIMATE', taxAmount: '10.0000' });
  const final = calc({ stage: 'FINAL', taxAmount: '12.0000' });

  it('lets a FINAL line replace the ESTIMATE line for the same line and tax type', () => {
    const effective = effectiveTaxCalculations([estimate, final]);
    expect(effective).toHaveLength(1);
    expect(effective[0].stage).toBe('FINAL');
  });

  it('reports the order stage as FINAL once any line is finalised', () => {
    expect(taxStageOfOrder([estimate])).toBe('ESTIMATE');
    expect(taxStageOfOrder([estimate, final])).toBe('FINAL');
    expect(taxStageOfOrder([])).toBeNull();
  });

  it('computes the change from estimate to final as a 4-digit decimal', () => {
    expect(estimateDelta([estimate, final], 'IMPORT_DUTY')).toBe('2.0000');
    expect(estimateDelta([estimate], 'IMPORT_DUTY')).toBe('-10.0000');
  });

  it('sums a tax type by integer arithmetic', () => {
    expect(taxTotal([estimate, calc({ stage: 'ESTIMATE', taxAmount: '0.1000', orderLineId: 'line-2' })], 'IMPORT_DUTY')).toBe(
      '10.1000',
    );
  });

  it('labels estimated and final tax differently', () => {
    expect(taxHeadline('ESTIMATE')).toBe('Thuế ước tính');
    expect(taxHeadline('FINAL')).toBe('Thuế đã chốt');
    expect(taxStageLabel('ESTIMATE')).not.toBe(taxStageLabel('FINAL'));
    expect(taxStageNote('FINAL')).not.toBe(taxStageNote('ESTIMATE'));
  });
});

describe('taxRangesOverlap', () => {
  it('treats an open end date as overlapping any later range', () => {
    expect(taxRangesOverlap({ effectiveFrom: '2026-01-01', effectiveTo: null }, { effectiveFrom: '2030-01-01', effectiveTo: '2030-12-31' })).toBe(true);
  });

  it('accepts adjacent non-overlapping ranges', () => {
    expect(taxRangesOverlap({ effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30' }, { effectiveFrom: '2026-07-01', effectiveTo: null })).toBe(false);
  });
});
