import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { XnkI18n } from 'shared-ui';
import { flowIssueMessage, flowPhaseMessage } from '../documents/partner-document-flow.logic';
import type { FlowIssue } from '../documents/partner-document-flow.logic';
import { confirmationLabel, noteProblemMessage } from '../orders/order-confirmation.logic';
import { scanDetailLabel } from '../partner-api/labels';
import { partnerErrorMessage } from '../partner-api/partner-error.logic';
import type { PartnerErrorKind } from '../partner-api/partner-error.logic';

const ERROR_KINDS: PartnerErrorKind[] = [
  'forbidden', 'notFound', 'conflict', 'inProgress', 'invalid', 'tooLarge', 'fileType', 'rateLimited', 'network', 'unknown',
];
const ISSUE_KINDS: FlowIssue['kind'][] = [...ERROR_KINDS, 'needsFile', 'blocked', 'scanSlow'];

describe('XnkI18n', () => {
  let i18n: XnkI18n;

  beforeEach(() => {
    TestBed.inject(XnkI18n).setLocale('en');
    i18n = TestBed.inject(XnkI18n);
  });
  afterEach(() => TestBed.inject(XnkI18n).setLocale('vi'));

  it('mọi chuỗi do các hàm logic trả về đều có bản tiếng Anh', () => {
    const keys = [
      ...ERROR_KINDS.map(partnerErrorMessage),
      ...ISSUE_KINDS.flatMap((kind) =>
        (['create', 'upload', 'submit'] as const).flatMap((step) => [
          flowIssueMessage({ step, kind, fields: [] }),
          flowIssueMessage({ step, kind, fields: ['orderId'] }),
        ]),
      ),
      ...(['creating', 'uploading', 'scanning', 'submitting'] as const).map(flowPhaseMessage),
      ...(['PENDING', 'CONFIRMED', 'CHANGE_REQUESTED'] as const).map(confirmationLabel),
      ...(['required', 'tooLong'] as const).map(noteProblemMessage),
      ...['CLEAN', 'PENDING', 'INFECTED'].map(scanDetailLabel),
    ];
    expect(keys.filter((key) => i18n.t(key) === key)).toEqual([]);
  });

  it('thay tham số, dùng bảng chung khi cổng không có, và giữ tiếng Việt khi chọn vi', () => {
    expect(i18n.t('Xác nhận đơn {no}?', { no: 'DH-1' })).toBe('Confirm order DH-1?');
    expect(i18n.t('Đơn hàng')).toBe('Orders');
    TestBed.inject(XnkI18n).setLocale('vi');
    expect(i18n.t('Xác nhận đơn {no}?', { no: 'DH-1' })).toBe('Xác nhận đơn DH-1?');
  });
});
