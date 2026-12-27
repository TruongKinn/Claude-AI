import { describe, expect, it } from 'vitest';
import { LogisticsService, TradeService } from 'api-client';
import type { PartnerDocument } from '../partner-api/partner.api';
import {
  MAX_FILE_BYTES,
  PARTNER_DOCUMENT_TYPES,
  acceptsDocuments,
  canContinueDocument,
  checkFile,
  submissionState,
} from './partner-document.logic';

const S = LogisticsService.DocumentStatus;
const PERMISSIONS = ['document:read', 'document:partner_submit'];

function doc(status: LogisticsService.DocumentStatus, files: [number, string][] = []): PartnerDocument {
  return {
    id: 'd1',
    no: 'CT-1',
    type: LogisticsService.DocumentType.PackingList,
    orderId: 'o1',
    status,
    source: 'PARTNER',
    currentVersion: 1,
    files: files.map(([version, scanStatus], i) => ({ id: `f${i}`, version, scanStatus })),
  };
}

describe('checkFile', () => {
  it('nhận PDF, XLSX, PNG, JPEG không phân biệt hoa thường', () => {
    for (const name of ['a.pdf', 'a.XLSX', 'a.png', 'a.jpg', 'a.b.JPEG']) {
      expect(checkFile({ name, size: MAX_FILE_BYTES })).toBeNull();
    }
  });

  it('từ chối loại khác, tệp rỗng và tệp quá 20 MB', () => {
    expect(checkFile({ name: 'a.exe', size: 1 })).toBe('fileType');
    expect(checkFile({ name: 'pdf', size: 1 })).toBe('fileType');
    expect(checkFile({ name: 'a.pdf', size: 0 })).toBe('empty');
    expect(checkFile({ name: 'a.pdf', size: MAX_FILE_BYTES + 1 })).toBe('tooLarge');
  });
});

describe('submissionState', () => {
  it('chứng từ nháp: theo tệp của phiên bản hiện tại', () => {
    expect(submissionState(doc(S.Draft))).toBe('needsFile');
    expect(submissionState(doc(S.Draft, [[1, 'PENDING']]))).toBe('scanning');
    expect(submissionState(doc(S.Draft, [[1, 'CLEAN']]))).toBe('ready');
    expect(submissionState(doc(S.Draft, [[1, 'CLEAN'], [1, 'INFECTED']]))).toBe('blocked');
    expect(submissionState(doc(S.Draft, [[1, 'LẠ']]))).toBe('blocked');
  });

  it('chứng từ bị từ chối: tệp cũ không được tính, cần tệp ở phiên bản kế tiếp', () => {
    expect(submissionState(doc(S.Rejected, [[1, 'CLEAN']]))).toBe('needsFile');
    expect(submissionState(doc(S.Rejected, [[1, 'CLEAN'], [2, 'CLEAN']]))).toBe('ready');
  });
});

describe('quyền làm tiếp', () => {
  it('chỉ với chứng từ do đối tác tạo, còn nháp hoặc bị từ chối, và có quyền', () => {
    expect(canContinueDocument(doc(S.Draft), PERMISSIONS)).toBe(true);
    expect(canContinueDocument(doc(S.Rejected), PERMISSIONS)).toBe(true);
    expect(canContinueDocument(doc(S.Submitted), PERMISSIONS)).toBe(false);
    expect(canContinueDocument(doc(S.Draft), ['document:read'])).toBe(false);
    expect(canContinueDocument({ ...doc(S.Draft), source: 'INTERNAL' }, PERMISSIONS)).toBe(false);
    expect(canContinueDocument({ ...doc(S.Draft), source: undefined }, PERMISSIONS)).toBe(false);
  });
});

it('không cho chọn tờ khai hải quan', () => {
  expect(PARTNER_DOCUMENT_TYPES).not.toContain('CUSTOMS_DECLARATION');
});

it('đơn chưa duyệt hoặc đã hủy không nhận chứng từ', () => {
  const O = TradeService.OrderStatus;
  expect([O.Approved, O.InFulfillment, O.Completed].every((status) => acceptsDocuments({ status }))).toBe(true);
  expect([O.Draft, O.Submitted, O.Rejected, O.Cancelled].some((status) => acceptsDocuments({ status }))).toBe(false);
});
