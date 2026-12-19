import { describe, expect, it } from 'vitest';
import { evaluateDocumentCheck } from './document-check.logic';

const ok = (type: 'COMMERCIAL_INVOICE' | 'PACKING_LIST' | 'BILL_OF_LADING', no: string) => ({ type, status: 'APPROVED' as const, no });

describe('evaluateDocumentCheck', () => {
  it('is not ready when a sea shipment has no documents', () => {
    const r = evaluateDocumentCheck('SEA', 'BOOKED', []);
    expect(r.ready).toBe(false);
    expect(r.issues.map((i) => i.code)).toContain('REQUIRED_MISSING');
  });

  it('is ready with approved required documents; missing C/O is only a warning', () => {
    const r = evaluateDocumentCheck('SEA', 'IN_TRANSIT', [
      ok('COMMERCIAL_INVOICE', 'CI1'), ok('PACKING_LIST', 'PL1'), ok('BILL_OF_LADING', 'BL1'),
    ]);
    expect(r.ready).toBe(true);
    expect(r.issues).toEqual([expect.objectContaining({ severity: 'WARNING', code: 'OPTIONAL_MISSING' })]);
  });

  it('requires customs declaration from clearance onward', () => {
    const docs = [ok('COMMERCIAL_INVOICE', 'CI1'), ok('PACKING_LIST', 'PL1'), ok('BILL_OF_LADING', 'BL1')];
    expect(evaluateDocumentCheck('SEA', 'ARRIVED', docs).ready).toBe(true);
    expect(evaluateDocumentCheck('SEA', 'CUSTOMS_CLEARANCE', docs).ready).toBe(false);
  });
});
