import { serverValidationDetail, xnkT } from 'shared-ui';
import type { DocumentCheckFinding, DocumentCheckFindingCode, DocumentCheckResult } from '../../platform/platform.api';
import type { DocumentFileItem, DocumentType } from '../logistics.models';
import type { LogisticsTone } from '../logistics-labels';

/** Logic thuần của khối AI đối chiếu chứng từ. Kết quả chỉ để tham khảo, không đổi trạng thái chứng từ. */

/** AI chỉ đọc hóa đơn thương mại và phiếu đóng gói. */
export function supportsAiCheck(type: DocumentType): boolean {
  return type === 'COMMERCIAL_INVOICE' || type === 'PACKING_LIST';
}

/** Nút đối chiếu cần quyền tải tệp và ít nhất một tệp đã quét sạch của phiên bản hiện tại. */
export function canRunAiCheck(permissions: readonly string[], files: readonly DocumentFileItem[]): boolean {
  return permissions.includes('document:download') && files.some((f) => f.scanStatus === 'CLEAN');
}

export function checkResultLabel(result: DocumentCheckResult): string {
  switch (result) {
    case 'MATCHED':
      return xnkT('Không thấy điểm lệch');
    case 'MISMATCHED':
      return xnkT('Có điểm lệch');
    case 'INCONCLUSIVE':
      return xnkT('Chưa đủ dữ liệu để kết luận');
  }
}

export function checkResultTone(result: DocumentCheckResult): LogisticsTone {
  switch (result) {
    case 'MATCHED':
      return 'approved';
    case 'MISMATCHED':
      return 'rejected';
    case 'INCONCLUSIVE':
      return 'pending';
  }
}

export function findingCodeLabel(code: DocumentCheckFindingCode): string {
  switch (code) {
    case 'CURRENCY':
      return xnkT('Đồng tiền');
    case 'TOTAL':
      return xnkT('Tổng tiền');
    case 'LINE_MISSING':
      return xnkT('Thiếu dòng hàng');
    case 'LINE_EXTRA':
      return xnkT('Thừa dòng hàng');
    case 'QUANTITY':
      return xnkT('Số lượng');
    case 'UNIT_PRICE':
      return xnkT('Đơn giá');
    case 'LINE_TOTAL':
      return xnkT('Thành tiền');
    case 'CROSS_DOCUMENT_QUANTITY':
      return xnkT('Số lượng giữa hóa đơn và phiếu đóng gói');
    case 'UNREADABLE':
      return xnkT('Không đọc được');
  }
}

export function findingSeverityLabel(severity: DocumentCheckFinding['severity']): string {
  return severity === 'MISMATCH' ? xnkT('Lệch') : xnkT('Cảnh báo');
}

export function findingSeverityTone(severity: DocumentCheckFinding['severity']): LogisticsTone {
  return severity === 'MISMATCH' ? 'rejected' : 'pending';
}

/** Thông báo lỗi của lần đối chiếu, theo mã HTTP trong platform-service.yaml. */
export function aiCheckErrorMessage(err: unknown): string {
  const e = err as { httpStatus?: number; status?: number; problem?: { detail?: string } } | null;
  switch (e?.httpStatus ?? e?.status) {
    case 403:
      return xnkT('Bạn không có quyền dùng AI đối chiếu chứng từ này.');
    case 404:
      return xnkT('Không tìm thấy dữ liệu, có thể đã bị ẩn theo phạm vi của bạn.');
    case 422:
      return (
        // Backend nêu lý do cụ thể (tệp quá lớn, chưa có đơn, ...) trong errors[] hoặc detail.
        serverValidationDetail(err) ??
        e?.problem?.detail ??
        xnkT('Không đối chiếu được chứng từ này. Kiểm tra loại chứng từ và tệp đính kèm đã quét sạch.')
      );
    case 429:
      return xnkT('Bạn đã đối chiếu quá nhiều lần. Chờ một phút rồi thử lại.');
    case 503:
      return xnkT('Dịch vụ AI đang tắt hoặc tạm thời không dùng được. Thử lại sau hoặc kiểm tra thủ công.');
    default:
      return xnkT('Không đối chiếu được. Thử lại sau hoặc kiểm tra thủ công.');
  }
}
