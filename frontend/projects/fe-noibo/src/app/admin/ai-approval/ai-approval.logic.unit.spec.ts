import { describe, expect, it } from 'vitest';
import {
  EMPTY_BAND_DRAFT,
  bandDraftError,
  canRevoke,
  checkLabel,
  configDraftError,
  configToDraft,
  failedChecks,
  outcomeLabel,
  outcomeTone,
  statusLine,
  toBandWrite,
  toConfigWrite,
} from './ai-approval.logic';
import type { BranchConfig, Decision, Overview } from './ai-approval.logic';

const BRANCH: BranchConfig = {
  branchId: 'b1',
  enabled: false,
  maxOrderAmount: null,
  dailyCap: 20,
  approvedToday: 0,
  updatedAt: null,
  updatedBy: null,
};

function decision(partial: Partial<Decision>): Decision {
  return {
    id: 'd',
    orderId: 'o1',
    orderNo: 'DH-1',
    branchId: 'b1',
    outcome: 'APPROVED',
    summary: '',
    checks: [],
    decidedBy: 'svc-ai-approver',
    decidedAt: '2026-12-20T01:00:00Z',
    ...partial,
  };
}

describe('outcome presentation', () => {
  it('labels and tones each outcome', () => {
    expect(outcomeLabel('APPROVED')).toBe('AI đã duyệt');
    expect(outcomeLabel('SKIPPED')).toBe('Chuyển người duyệt');
    expect(outcomeLabel('REVOKED')).toBe('Đã hủy duyệt');
    expect(outcomeTone('APPROVED')).toBe('approved');
    expect(outcomeTone('SKIPPED')).toBe('pending');
    expect(outcomeTone('REVOKED')).toBe('rejected');
  });

  it('falls back to the raw code for an unknown check', () => {
    expect(checkLabel('D_PRICE')).toBe('Đơn giá trong khung giá');
    expect(checkLabel('Z_NEW')).toBe('Z_NEW');
  });

  it('lists only failed checks', () => {
    const d = decision({
      checks: [
        { code: 'A_STATUS', ok: true, detail: 'ok' },
        { code: 'D_PRICE', ok: false, detail: 'ngoài khung' },
      ],
    });
    expect(failedChecks(d).map((c) => c.code)).toEqual(['D_PRICE']);
  });
});

describe('canRevoke', () => {
  const approved = decision({ id: 'a', decidedAt: '2026-12-20T01:00:00Z' });

  it('needs the manage permission', () => {
    expect(canRevoke(approved, [approved], false)).toBe(false);
    expect(canRevoke(approved, [approved], true)).toBe(true);
  });

  it('is only for approved decisions', () => {
    expect(canRevoke(decision({ outcome: 'SKIPPED' }), [], true)).toBe(false);
    expect(canRevoke(decision({ outcome: 'REVOKED' }), [], true)).toBe(false);
  });

  it('hides the button once the order was revoked later', () => {
    const revoked = decision({ id: 'r', outcome: 'REVOKED', decidedAt: '2026-12-20T02:00:00Z' });
    expect(canRevoke(approved, [revoked, approved], true)).toBe(false);
    const other = decision({
      id: 'r2',
      orderId: 'o2',
      outcome: 'REVOKED',
      decidedAt: '2026-12-20T02:00:00Z',
    });
    expect(canRevoke(approved, [other, approved], true)).toBe(true);
  });
});

describe('config draft', () => {
  it('requires a per-order cap before enabling', () => {
    const draft = { ...configToDraft(BRANCH), enabled: true };
    expect(configDraftError(draft)).toContain('trần tiền');
    expect(configDraftError({ ...draft, maxOrderAmount: '50000' })).toBeNull();
  });

  it('accepts a disabled branch without a cap', () => {
    expect(configDraftError(configToDraft(BRANCH))).toBeNull();
  });

  it('rejects bad amounts and caps', () => {
    const base = { ...configToDraft(BRANCH), enabled: true };
    expect(configDraftError({ ...base, maxOrderAmount: '-5' })).not.toBeNull();
    expect(configDraftError({ ...base, maxOrderAmount: '1.23456' })).not.toBeNull();
    expect(configDraftError({ ...base, maxOrderAmount: '0' })).not.toBeNull();
    expect(configDraftError({ ...base, maxOrderAmount: '10', dailyCap: '1001' })).not.toBeNull();
    expect(configDraftError({ ...base, maxOrderAmount: '10', dailyCap: '' })).not.toBeNull();
    expect(configDraftError({ ...base, maxOrderAmount: '10', dailyCap: '0' })).toBeNull();
  });

  it('builds the request body, mapping an empty cap to null', () => {
    expect(toConfigWrite({ enabled: false, maxOrderAmount: ' ', dailyCap: ' 7 ' })).toEqual({
      enabled: false,
      maxOrderAmount: null,
      dailyCap: 7,
    });
    expect(
      toConfigWrite({ enabled: true, maxOrderAmount: '1500.5', dailyCap: '20' }).maxOrderAmount,
    ).toBe('1500.5');
  });
});

describe('price band draft', () => {
  const ok = {
    productId: '0196f000-0000-7000-8000-0000000000c1',
    currency: 'USD',
    minPrice: '5',
    maxPrice: '9.5',
  };

  it('accepts a valid band', () => {
    expect(bandDraftError(ok)).toBeNull();
    expect(toBandWrite({ ...ok, currency: ' USD ' }).currency).toBe('USD');
  });

  it('rejects a bad id, currency, price or range', () => {
    expect(bandDraftError({ ...ok, productId: 'abc' })).not.toBeNull();
    expect(bandDraftError({ ...ok, currency: 'usd' })).not.toBeNull();
    expect(bandDraftError({ ...ok, minPrice: 'x' })).not.toBeNull();
    expect(bandDraftError({ ...ok, minPrice: '10', maxPrice: '9' })).not.toBeNull();
    expect(bandDraftError(EMPTY_BAND_DRAFT)).not.toBeNull();
  });
});

describe('statusLine', () => {
  it('warns when the global switch is off', () => {
    const ov: Overview = { globalEnabled: false, branches: [{ ...BRANCH, enabled: true }] };
    expect(statusLine(ov).tone).toBe('error');
  });

  it('counts enabled branches when the global switch is on', () => {
    const none: Overview = { globalEnabled: true, branches: [BRANCH] };
    expect(statusLine(none).text).toContain('chưa chi nhánh nào');
    const two: Overview = {
      globalEnabled: true,
      branches: [
        { ...BRANCH, enabled: true },
        { ...BRANCH, branchId: 'b2', enabled: true },
        BRANCH,
      ],
    };
    expect(statusLine(two).text).toContain('2 chi nhánh');
  });
});
