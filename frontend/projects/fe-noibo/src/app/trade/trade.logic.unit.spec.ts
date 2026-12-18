import '@angular/localize/init';
import { describe, expect, it } from 'vitest';
import type { ApprovalThreshold, ContractItem } from './models';
import {
  DIRECTOR_ROLE,
  activeThreshold,
  approvalInboxSections,
  canTransitionContract,
  canTransitionOrder,
  compareDecimal,
  contractActions,
  directorCheck,
  lineTotal,
  orderActions,
  parseDecimal,
  sumDecimal,
  type Actor,
} from './trade.logic';

const THRESHOLDS: ApprovalThreshold[] = [
  { currency: 'USD', amount: '100000.0000', effectiveFrom: '2026-01-01' },
  { currency: 'USD', amount: '200000.0000', effectiveFrom: '2027-01-01' },
];

const KD: Actor = {
  id: 'user-kd',
  permissions: ['contract:read', 'contract:create', 'contract:update', 'contract:submit', 'order:read', 'order:create', 'order:update', 'order:submit'],
  roles: ['NV_KINH_DOANH'],
};

const GD: Actor = {
  id: 'user-gd',
  permissions: ['contract:read', 'contract:approve', 'order:read', 'order:approve'],
  roles: [DIRECTOR_ROLE],
};

/** Người duyệt không có vai trò Giám đốc (vd. quyền được cấp riêng). */
const APPROVER_NO_DIRECTOR: Actor = {
  id: 'user-x',
  permissions: ['contract:approve'],
  roles: [],
};

function contract(over: Partial<ContractItem>): Pick<ContractItem, 'status' | 'submittedBy' | 'requiresDirectorApproval'> {
  return { status: 'DRAFT', submittedBy: null, requiresDirectorApproval: false, ...over };
}

describe('parseDecimal and compareDecimal', () => {
  it('accepts up to four decimal places and rejects anything else', () => {
    expect(parseDecimal('12.3456')).not.toBeNull();
    expect(parseDecimal('12.34567')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('')).toBeNull();
  });

  it('compares by value, not by text', () => {
    expect(compareDecimal('100000', '100000.0000')).toBe(0);
    expect(compareDecimal('99999.9999', '100000')).toBe(-1);
    expect(compareDecimal('100000.0001', '100000')).toBe(1);
    expect(compareDecimal('x', '1')).toBeNull();
  });
});

describe('sumDecimal', () => {
  it('adds exactly, without floating point drift', () => {
    expect(sumDecimal(['0.1', '0.2'])).toBe('0.3000');
    expect(sumDecimal(['4550.00', '2400.00'])).toBe('6950.0000');
  });

  it('returns null when any value is invalid', () => {
    expect(sumDecimal(['1', 'x'])).toBeNull();
  });
});

describe('lineTotal', () => {
  it('multiplies quantity by unit price and rounds to the currency scale', () => {
    expect(lineTotal('100', '45.5', 2)).toBe('4550.00');
    expect(lineTotal('3', '0.335', 2)).toBe('1.01'); // 1.005 làm tròn nửa lên
    expect(lineTotal('2.5', '1.0001', 2)).toBe('2.50');
  });

  it('uses no decimals for zero-scale currencies such as JPY', () => {
    expect(lineTotal('3', '1234.5', 0)).toBe('3704');
    expect(lineTotal('1', '0.5', 0)).toBe('1');
  });

  it('returns null for invalid input instead of guessing', () => {
    expect(lineTotal('x', '1', 2)).toBeNull();
    expect(lineTotal('1', '1.123456', 2)).toBeNull();
  });
});

describe('threshold warning (directorCheck)', () => {
  it('uses the threshold in force on the given date', () => {
    expect(activeThreshold(THRESHOLDS, 'USD', '2026-06-01')?.amount).toBe('100000.0000');
    expect(activeThreshold(THRESHOLDS, 'USD', '2027-06-01')?.amount).toBe('200000.0000');
    expect(activeThreshold(THRESHOLDS, 'USD', '2025-12-31')).toBeNull();
    expect(activeThreshold(THRESHOLDS, 'EUR', '2026-06-01')).toBeNull();
  });

  it('requires the General Director at and above the threshold, not below it', () => {
    expect(directorCheck('150000', 'USD', '2026-12-18', THRESHOLDS).required).toBe(true);
    expect(directorCheck('100000', 'USD', '2026-12-18', THRESHOLDS).required).toBe(true);
    expect(directorCheck('99999.99', 'USD', '2026-12-18', THRESHOLDS).required).toBe(false);
  });

  it('does not require approval when no threshold exists or the amount is unreadable', () => {
    expect(directorCheck('500000', 'JPY', '2026-12-18', THRESHOLDS)).toEqual({ required: false, threshold: null });
    expect(directorCheck('abc', 'USD', '2026-12-18', THRESHOLDS).required).toBe(false);
  });
});

describe('contract buttons for maker and approver', () => {
  it('shows submit, edit and cancel to the maker on a draft', () => {
    const a = contractActions(contract({ status: 'DRAFT' }), KD);
    expect(a.canSubmit).toBe(true);
    expect(a.canEdit).toBe(true);
    expect(a.canApprove).toBe(false);
    expect(a.canReject).toBe(false);
    expect(a.canCancel).toBe(true);
  });

  it('shows approve and reject to the approver of a pending contract', () => {
    const a = contractActions(contract({ status: 'PENDING_APPROVAL', submittedBy: 'user-kd', requiresDirectorApproval: false }), GD);
    expect(a.canApprove).toBe(true);
    expect(a.canReject).toBe(true);
    expect(a.canSubmit).toBe(false);
    expect(a.directorBlocked).toBe(false);
  });

  it('never lets the submitter approve their own contract', () => {
    const selfApprover: Actor = { ...GD, id: 'user-kd' };
    const a = contractActions(contract({ status: 'PENDING_APPROVAL', submittedBy: 'user-kd' }), selfApprover);
    expect(a.isSubmitter).toBe(true);
    expect(a.canApprove).toBe(false);
    expect(a.canReject).toBe(false);
  });

  it('blocks approval above threshold for a user without the General Director role', () => {
    const a = contractActions(contract({ status: 'PENDING_APPROVAL', submittedBy: 'user-kd', requiresDirectorApproval: true }), APPROVER_NO_DIRECTOR);
    expect(a.canApprove).toBe(false);
    expect(a.directorBlocked).toBe(true);
    expect(a.canReject).toBe(true);
  });

  it('lets the General Director approve a contract above threshold', () => {
    const a = contractActions(contract({ status: 'PENDING_APPROVAL', submittedBy: 'user-kd', requiresDirectorApproval: true }), GD);
    expect(a.canApprove).toBe(true);
    expect(a.directorBlocked).toBe(false);
  });

  it('hides all approval buttons from a user without contract:approve', () => {
    const a = contractActions(contract({ status: 'PENDING_APPROVAL', submittedBy: 'user-kd' }), KD);
    expect(a.canApprove).toBe(false);
    expect(a.canReject).toBe(false);
    expect(a.directorBlocked).toBe(false);
  });

  it('allows editing an approved contract, which sends it back for approval', () => {
    expect(contractActions(contract({ status: 'APPROVED' }), KD).canEdit).toBe(true);
    expect(contractActions(contract({ status: 'APPROVED' }), KD).canSubmit).toBe(false);
  });
});

describe('order buttons', () => {
  it('lets the maker submit a draft and re-submit a rejected order', () => {
    expect(orderActions({ status: 'DRAFT' }, KD).canSubmit).toBe(true);
    expect(orderActions({ status: 'REJECTED' }, KD)).toMatchObject({ canEdit: true, canSubmit: true, canApprove: false });
  });

  it('shows approve and reject only on a submitted order and only to order:approve', () => {
    expect(orderActions({ status: 'SUBMITTED' }, GD)).toMatchObject({ canApprove: true, canReject: true });
    expect(orderActions({ status: 'SUBMITTED' }, KD)).toMatchObject({ canApprove: false, canReject: false });
    expect(orderActions({ status: 'DRAFT' }, GD).canApprove).toBe(false);
  });

  it('allows cancel only from approved', () => {
    const withoutUpdate: Actor = { ...KD, permissions: KD.permissions.filter((p) => p !== 'order:update') };
    expect(orderActions({ status: 'APPROVED' }, withoutUpdate).canCancel).toBe(false);
    expect(orderActions({ status: 'APPROVED' }, KD).canCancel).toBe(true);
    expect(orderActions({ status: 'SUBMITTED' }, KD).canCancel).toBe(false);
  });
});

describe('status transitions', () => {
  it('follows the contract state machine', () => {
    expect(canTransitionContract('DRAFT', 'PENDING_APPROVAL')).toBe(true);
    expect(canTransitionContract('PENDING_APPROVAL', 'APPROVED')).toBe(true);
    expect(canTransitionContract('PENDING_APPROVAL', 'DRAFT')).toBe(true); // từ chối
    expect(canTransitionContract('DRAFT', 'APPROVED')).toBe(false);
    expect(canTransitionContract('CLOSED', 'DRAFT')).toBe(false);
  });

  it('follows the order state machine', () => {
    expect(canTransitionOrder('DRAFT', 'SUBMITTED')).toBe(true);
    expect(canTransitionOrder('SUBMITTED', 'APPROVED')).toBe(true);
    expect(canTransitionOrder('SUBMITTED', 'REJECTED')).toBe(true);
    expect(canTransitionOrder('DRAFT', 'APPROVED')).toBe(false);
    expect(canTransitionOrder('COMPLETED', 'CANCELLED')).toBe(false);
  });
});

describe('approvalInboxSections', () => {
  it('shows a section only for the matching approval permission', () => {
    expect(approvalInboxSections(GD)).toEqual({ contracts: true, orders: true });
    expect(approvalInboxSections(KD)).toEqual({ contracts: false, orders: false });
  });
});
