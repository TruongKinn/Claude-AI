import type { OrderImportError, OrderImportJob, OrderImportStatus } from '../models';

/** Giới hạn của POST /order-imports: tệp XLSX tối đa 20 MB. */
export const IMPORT_MAX_BYTES = 20 * 1024 * 1024;
export const IMPORT_EXTENSION = '.xlsx';

export type ImportFileProblem = 'type' | 'size' | 'empty';

/** Kiểm tra nhanh phía trình duyệt trước khi tải lên. Backend vẫn kiểm tra lại (415, 413). */
export function validateImportFile(file: { name: string; size: number }): ImportFileProblem | null {
  if (!file.name.toLowerCase().endsWith(IMPORT_EXTENSION)) return 'type';
  if (file.size <= 0) return 'empty';
  if (file.size > IMPORT_MAX_BYTES) return 'size';
  return null;
}

export function importFileMessage(problem: ImportFileProblem): string {
  switch (problem) {
    case 'type':
      return $localize`Chỉ nhận tệp .xlsx. Lưu tệp Excel dưới định dạng Excel Workbook rồi thử lại.`;
    case 'size':
      return $localize`Tệp vượt quá 20 MB. Chia tệp thành nhiều phần nhỏ hơn.`;
    case 'empty':
      return $localize`Tệp trống. Chọn tệp khác.`;
  }
}

/** Thông báo lỗi khi tải lên, theo mã HTTP của backend. */
export function importUploadMessage(httpStatus: number | undefined): string {
  switch (httpStatus) {
    case 413:
      return $localize`Tệp vượt quá 20 MB. Chia tệp thành nhiều phần nhỏ hơn.`;
    case 415:
      return $localize`Chỉ nhận tệp .xlsx.`;
    case 429:
      return $localize`Đang có quá nhiều lượt nhập. Thử lại sau ít phút.`;
    default:
      return $localize`Không tải được tệp lên. Thử lại sau.`;
  }
}

export function isImportTerminal(status: OrderImportStatus): boolean {
  return status === 'DONE' || status === 'FAILED';
}

/** Tiến độ theo số dòng đã xử lý (hợp lệ cộng lỗi) trên tổng số dòng. Job đã xong luôn là 100%. */
export function importProgressPercent(job: Pick<OrderImportJob, 'status' | 'totalRows' | 'okRows' | 'errorRows'>): number {
  if (job.status === 'DONE') return 100;
  const total = job.totalRows ?? 0;
  if (total <= 0) return 0;
  const processed = (job.okRows ?? 0) + (job.errorRows ?? 0);
  return Math.min(100, Math.round((processed / total) * 100));
}

export function importStatusLabel(status: OrderImportStatus): string {
  switch (status) {
    case 'QUEUED':
      return $localize`Đang chờ`;
    case 'RUNNING':
      return $localize`Đang nhập`;
    case 'DONE':
      return $localize`Hoàn tất`;
    case 'FAILED':
      return $localize`Thất bại`;
  }
}

export function importStatusTone(status: OrderImportStatus): 'pending' | 'approved' | 'rejected' {
  switch (status) {
    case 'DONE':
      return 'approved';
    case 'FAILED':
      return 'rejected';
    default:
      return 'pending';
  }
}

/** Tên cột thân thiện cho các trường backend báo lỗi. Trường lạ hiện nguyên văn. */
export function importFieldLabel(field: string | undefined): string {
  switch (field) {
    case 'partnerCode':
      return $localize`Mã đối tác`;
    case 'productSku':
      return $localize`Mã sản phẩm`;
    case 'quantity':
      return $localize`Số lượng`;
    case 'orderDate':
      return $localize`Ngày đơn`;
    case undefined:
    case '':
      return '—';
    default:
      return field;
  }
}

export interface ImportErrorRow {
  key: string;
  rowNo: number;
  field: string;
  message: string;
}

/**
 * Dòng hiển thị của bảng lỗi: sắp theo số dòng trong tệp, thiếu trường hoặc thông điệp thì có chữ thay thế.
 * Số dòng là dòng trong XLSX (dòng tiêu đề là dòng 1), nên người dùng mở đúng dòng để sửa.
 */
export function errorRowsView(items: readonly OrderImportError[]): ImportErrorRow[] {
  return items
    .map((item, index) => ({
      key: `${item.rowNo}-${index}`,
      rowNo: item.rowNo,
      field: importFieldLabel(item.field),
      message: item.message?.trim() || $localize`Dòng không hợp lệ.`,
    }))
    .sort((a, b) => a.rowNo - b.rowNo);
}

/** Tóm tắt một dòng cho người dùng: số dòng lỗi trên tổng số dòng đã đọc. */
export function importSummaryText(job: Pick<OrderImportJob, 'totalRows' | 'okRows' | 'errorRows'>): string {
  const total = job.totalRows ?? 0;
  const ok = job.okRows ?? 0;
  const err = job.errorRows ?? 0;
  return $localize`Hợp lệ ${ok}:ok: · Lỗi ${err}:err: · Tổng ${total}:total:`;
}
