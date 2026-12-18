import { describe, expect, it } from 'vitest';
import { checkUploadFile, documentActions, scanSummary, type DocumentActor } from './document.logic';

const MAKER: DocumentActor = { id: 'u-maker', permissions: ['document:read', 'document:update', 'document:submit', 'document:approve'] };
const APPROVER: DocumentActor = { id: 'u-approver', permissions: ['document:read', 'document:approve'] };
const CLEAN_FILE = { id: 'f1', version: 1, scanStatus: 'CLEAN' as const };

describe('documentActions', () => {
  it('lets a maker submit a draft once its files are clean', () => {
    const actions = documentActions(
      { status: 'DRAFT', createdBy: 'u-maker', submittedBy: null, files: [CLEAN_FILE], currentVersion: 1 },
      MAKER,
    );
    expect(actions.canSubmit).toBe(true);
    expect(actions.canEdit).toBe(true);
    expect(actions.canApprove).toBe(false);
  });

  it('blocks submit while a file is still scanning or infected', () => {
    const pending = documentActions(
      { status: 'DRAFT', createdBy: 'u-maker', files: [{ id: 'f1', version: 1, scanStatus: 'PENDING' }], currentVersion: 1 },
      MAKER,
    );
    const infected = documentActions(
      { status: 'DRAFT', createdBy: 'u-maker', files: [{ id: 'f1', version: 1, scanStatus: 'INFECTED' }], currentVersion: 1 },
      MAKER,
    );
    expect(pending.canSubmit).toBe(false);
    expect(infected.canSubmit).toBe(false);
  });

  it('hides approve and reject from the maker and shows the self-approval notice', () => {
    const actions = documentActions(
      { status: 'SUBMITTED', createdBy: 'u-maker', submittedBy: 'u-maker', files: [CLEAN_FILE], currentVersion: 1 },
      MAKER,
    );
    expect(actions.isMaker).toBe(true);
    expect(actions.selfApprovalBlocked).toBe(true);
    expect(actions.canApprove).toBe(false);
    expect(actions.canReject).toBe(false);
  });

  it('lets a different approver approve and reject a submitted document', () => {
    const actions = documentActions(
      { status: 'SUBMITTED', createdBy: 'u-maker', submittedBy: 'u-maker', files: [CLEAN_FILE], currentVersion: 1 },
      APPROVER,
    );
    expect(actions.isMaker).toBe(false);
    expect(actions.selfApprovalBlocked).toBe(false);
    expect(actions.canApprove).toBe(true);
    expect(actions.canReject).toBe(true);
  });

  it('gives no approve action without the document:approve permission', () => {
    const viewer: DocumentActor = { id: 'u-viewer', permissions: ['document:read'] };
    const actions = documentActions(
      { status: 'SUBMITTED', createdBy: 'u-maker', submittedBy: 'u-maker', files: [CLEAN_FILE], currentVersion: 1 },
      viewer,
    );
    expect(actions.canApprove).toBe(false);
    expect(actions.selfApprovalBlocked).toBe(false);
  });

  it('allows editing only in DRAFT or REJECTED', () => {
    const approved = documentActions({ status: 'APPROVED', createdBy: 'u-maker', files: [], currentVersion: 1 }, MAKER);
    const rejected = documentActions({ status: 'REJECTED', createdBy: 'u-maker', files: [CLEAN_FILE], currentVersion: 1 }, MAKER);
    expect(approved.canEdit).toBe(false);
    expect(rejected.canEdit).toBe(true);
  });
});

describe('scanSummary and checkUploadFile', () => {
  it('prioritises infected over pending over clean', () => {
    expect(scanSummary([])).toBe('empty');
    expect(scanSummary([CLEAN_FILE])).toBe('clean');
    expect(scanSummary([CLEAN_FILE, { id: 'f2', scanStatus: 'PENDING' }])).toBe('pending');
    expect(scanSummary([{ id: 'f2', scanStatus: 'PENDING' }, { id: 'f3', scanStatus: 'INFECTED' }])).toBe('infected');
  });

  it('rejects empty, oversized and disallowed file types', () => {
    expect(checkUploadFile({ name: 'a.pdf', size: 0 })).toBe('EMPTY');
    expect(checkUploadFile({ name: 'a.pdf', size: 21 * 1024 * 1024 })).toBe('TOO_LARGE');
    expect(checkUploadFile({ name: 'a.exe', size: 100 })).toBe('TYPE_NOT_ALLOWED');
    expect(checkUploadFile({ name: 'a.pdf', size: 100 })).toBeNull();
  });
});
