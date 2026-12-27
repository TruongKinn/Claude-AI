import { PARTNER_PERMISSIONS } from '../access/partner-access';
import type { PartnerDocument, PartnerDocumentFile, PartnerDocumentType, PartnerOrder } from '../partner-api/partner.api';

/** Logic thuần của chứng từ phía đối tác. Backend vẫn là nơi quyết định. */

/** Không có CUSTOMS_DECLARATION: đối tác không nộp tờ khai hải quan. */
export const PARTNER_DOCUMENT_TYPES: readonly PartnerDocumentType[] = [
  'COMMERCIAL_INVOICE',
  'PACKING_LIST',
  'BILL_OF_LADING',
  'AIR_WAYBILL',
  'CERTIFICATE_OF_ORIGIN',
];

/** Đơn nhận chứng từ: đã duyệt và chưa hủy. Đơn hoàn tất vẫn nhận, ví dụ chứng nhận xuất xứ gửi sau. */
export const ORDER_STATUSES_ACCEPTING_DOCUMENTS = ['APPROVED', 'IN_FULFILLMENT', 'COMPLETED'] as const;

export function acceptsDocuments(order: Pick<PartnerOrder, 'status'>): boolean {
  return (ORDER_STATUSES_ACCEPTING_DOCUMENTS as readonly string[]).includes(order.status);
}

export const DOCUMENT_NOTE_MAX = 1000;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const FILE_EXTENSIONS: readonly string[] = ['pdf', 'xlsx', 'png', 'jpg', 'jpeg'];
export const FILE_ACCEPT = FILE_EXTENSIONS.map((e) => `.${e}`).join(',');

export type FileProblem = 'empty' | 'tooLarge' | 'fileType';

/** Kiểm nhanh theo đuôi và cỡ tệp để báo sớm. Backend kiểm lại theo nội dung tệp. */
export function checkFile(file: { name: string; size: number }): FileProblem | null {
  const dot = file.name.lastIndexOf('.');
  if (dot < 0 || !FILE_EXTENSIONS.includes(file.name.slice(dot + 1).toLowerCase())) {
    return 'fileType';
  }
  if (file.size <= 0) {
    return 'empty';
  }
  return file.size > MAX_FILE_BYTES ? 'tooLarge' : null;
}

export function isEditable(doc: Pick<PartnerDocument, 'status'>): boolean {
  return doc.status === 'DRAFT' || doc.status === 'REJECTED';
}

/**
 * Tệp sẽ đi cùng lần nộp tới. Chứng từ bị từ chối: tệp mới nằm ở phiên bản kế tiếp,
 * tệp của lần nộp trước không được tính.
 */
export function filesToSubmit(doc: Pick<PartnerDocument, 'status' | 'files' | 'currentVersion'>): PartnerDocumentFile[] {
  const current = doc.currentVersion ?? 1;
  const target = doc.status === 'REJECTED' ? current + 1 : current;
  return (doc.files ?? []).filter((f) => (f.version ?? 1) === target);
}

/**
 * - 'needsFile': chưa có tệp cho lần nộp này.
 * - 'scanning': còn tệp đang quét.
 * - 'blocked': có tệp nhiễm mã độc. Backend đòi mọi tệp của phiên bản đều sạch và không có cách gỡ tệp,
 *   nên chứng từ này không nộp được nữa; cần tạo chứng từ mới.
 * - 'ready': nộp được.
 */
export type SubmissionState = 'needsFile' | 'scanning' | 'blocked' | 'ready';

export function submissionState(doc: Pick<PartnerDocument, 'status' | 'files' | 'currentVersion'>): SubmissionState {
  const files = filesToSubmit(doc);
  if (files.length === 0) {
    return 'needsFile';
  }
  if (files.some((f) => f.scanStatus !== 'CLEAN' && f.scanStatus !== 'PENDING')) {
    return 'blocked';
  }
  return files.some((f) => f.scanStatus === 'PENDING') ? 'scanning' : 'ready';
}

/** Đối tác được tiếp tục chứng từ này: có quyền, do phía mình tạo, còn nháp hoặc bị từ chối. */
export function canContinueDocument(
  doc: Pick<PartnerDocument, 'source' | 'status'>,
  permissions: readonly string[],
): boolean {
  return permissions.includes(PARTNER_PERMISSIONS.documentSubmit) && doc.source === 'PARTNER' && isEditable(doc);
}

/** Chứng từ do đối tác nộp và bị trả lại, cần sửa. */
export function isReturnedToPartner(doc: Pick<PartnerDocument, 'source' | 'status'>): boolean {
  return doc.source === 'PARTNER' && doc.status === 'REJECTED';
}

/** Việc cần làm tiếp với một chứng từ chưa nộp xong (khóa dịch). */
export function nextStepMessage(doc: Pick<PartnerDocument, 'status' | 'files' | 'currentVersion'>): string {
  switch (submissionState(doc)) {
    case 'needsFile':
      return doc.status === 'REJECTED' ? 'Cần tệp đã sửa để nộp lại' : 'Chưa có tệp';
    case 'scanning':
      return 'Tệp đang được quét mã độc';
    case 'blocked':
      return 'Tệp bị chặn do nhiễm mã độc';
    default:
      return 'Tệp đã sạch, sẵn sàng nộp';
  }
}
