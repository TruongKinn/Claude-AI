/** Phân loại lỗi API của cổng đối tác để chọn cách xử lý và lời báo. Không phụ thuộc Angular. */

export type PartnerErrorKind =
  | 'forbidden'
  | 'notFound'
  | 'conflict'
  | 'inProgress'
  | 'invalid'
  | 'tooLarge'
  | 'fileType'
  | 'rateLimited'
  | 'network'
  | 'unknown';

interface ErrorLike {
  /** ApiProblemError. */
  httpStatus?: number;
  code?: string;
  fieldErrors?: { field: string }[];
  /** HttpErrorResponse (thân không phải problem+json). */
  status?: number;
}

function asErrorLike(err: unknown): ErrorLike {
  return typeof err === 'object' && err !== null ? (err as ErrorLike) : {};
}

export function partnerErrorKind(err: unknown): PartnerErrorKind {
  const e = asErrorLike(err);
  const status = e.httpStatus ?? e.status;
  if (e.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS') {
    return 'inProgress';
  }
  switch (status) {
    case 0:
      return 'network';
    case 403:
      return 'forbidden';
    case 404:
      return 'notFound';
    case 409:
      return 'conflict';
    case 413:
      return 'tooLarge';
    case 415:
      return 'fileType';
    case 400:
    case 422:
      return 'invalid';
    case 429:
      return 'rateLimited';
    default:
      return 'unknown';
  }
}

/** Tên các trường bị báo lỗi (422). */
export function invalidFields(err: unknown): string[] {
  return (asErrorLike(err).fieldErrors ?? []).map((f) => f.field);
}

/** Lời báo chung theo loại lỗi (khóa dịch là chuỗi tiếng Việt). */
export function partnerErrorMessage(kind: PartnerErrorKind): string {
  switch (kind) {
    case 'forbidden':
      return 'Tài khoản của bạn không có quyền thực hiện thao tác này. Hãy liên hệ đầu mối tại Việt Nam.';
    case 'notFound':
      return 'Không tìm thấy dữ liệu này, hoặc nó không còn thuộc công ty bạn.';
    case 'conflict':
      return 'Dữ liệu vừa được thay đổi nên chúng tôi đã tải lại. Hãy xem lại trước khi tiếp tục.';
    case 'inProgress':
      return 'Yêu cầu trước vẫn đang được xử lý. Vui lòng thử lại sau vài giây.';
    case 'invalid':
      return 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.';
    case 'tooLarge':
      return 'Tệp lớn hơn 20 MB. Hãy chọn tệp nhỏ hơn.';
    case 'fileType':
      return 'Chỉ nhận tệp PDF, XLSX, PNG hoặc JPEG.';
    case 'rateLimited':
      return 'Có quá nhiều yêu cầu. Vui lòng đợi một phút rồi thử lại.';
    case 'network':
      return 'Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.';
    default:
      return 'Đã có lỗi xảy ra. Vui lòng thử lại.';
  }
}
