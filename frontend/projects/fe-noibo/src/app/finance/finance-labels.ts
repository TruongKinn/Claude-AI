import { tradeErrorMessage } from '../trade/trade-labels';
import type { AccountItemStatus, AccountKind, JobStatus, TaxStage, TaxType } from './finance.models';

export type FinanceTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

export function accountKindLabel(kind: AccountKind): string {
  return kind === 'AR' ? $localize`Phải thu` : $localize`Phải trả`;
}

export function accountStatusLabel(status: AccountItemStatus): string {
  switch (status) {
    case 'OPEN':
      return $localize`Chưa thanh toán`;
    case 'PARTIAL':
      return $localize`Thanh toán một phần`;
    case 'SETTLED':
      return $localize`Đã thanh toán đủ`;
    case 'CANCELLED':
      return $localize`Đã hủy`;
  }
}

export function accountStatusTone(status: AccountItemStatus): FinanceTone {
  switch (status) {
    case 'OPEN':
      return 'pending';
    case 'PARTIAL':
      return 'pending';
    case 'SETTLED':
      return 'approved';
    case 'CANCELLED':
      return 'cancelled';
  }
}

export function jobStatusLabel(status: JobStatus): string {
  switch (status) {
    case 'QUEUED':
      return $localize`Đang chờ xử lý`;
    case 'RUNNING':
      return $localize`Đang xử lý`;
    case 'DONE':
      return $localize`Hoàn tất`;
    case 'FAILED':
      return $localize`Lỗi`;
  }
}

export function jobStatusTone(status: JobStatus): FinanceTone {
  switch (status) {
    case 'QUEUED':
    case 'RUNNING':
      return 'pending';
    case 'DONE':
      return 'approved';
    case 'FAILED':
      return 'rejected';
  }
}

export function taxTypeLabel(type: TaxType): string {
  return type === 'IMPORT_DUTY' ? $localize`Thuế nhập khẩu` : $localize`Thuế GTGT (VAT)`;
}

/** Nhãn giai đoạn thuế: ước tính khi duyệt đơn, đã chốt khi thông quan. */
export function taxStageLabel(stage: TaxStage): string {
  return stage === 'ESTIMATE' ? $localize`Ước tính` : $localize`Đã chốt`;
}

/** Tiêu đề khối tiền thuế: chỉ gọi là "đã chốt" khi có bản FINAL. */
export function taxHeadline(stage: TaxStage | null): string {
  if (stage === 'FINAL') {
    return $localize`Thuế đã chốt`;
  }
  return $localize`Thuế ước tính`;
}

/** Ghi chú dưới tiêu đề thuế: ước tính có thể đổi; đã chốt là số dùng để nộp thuế. */
export function taxStageNote(stage: TaxStage | null): string {
  if (stage === 'FINAL') {
    return $localize`Đã chốt khi thông quan. Biểu thuế dùng để chốt được lưu theo từng dòng.`;
  }
  if (stage === 'ESTIMATE') {
    return $localize`Số ước tính khi duyệt đơn, sẽ chốt lại khi thông quan. Chưa phải số thuế phải nộp.`;
  }
  return $localize`Chưa có số thuế cho đơn này.`;
}

export function financeErrorMessage(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  switch (code) {
    case 'RATE_NOT_FOUND':
      return $localize`Chưa có tỷ giá cho đồng tiền và ngày này.`;
    case 'ALLOCATION_EXCEEDS_PAYMENT':
      return $localize`Tổng phân bổ vượt số tiền thanh toán.`;
    case 'ALLOCATION_EXCEEDS_OUTSTANDING':
      return $localize`Số phân bổ vượt số còn lại của khoản công nợ.`;
    case 'TAX_RATE_OVERLAP':
      return $localize`Khoảng ngày hiệu lực của biểu thuế này chồng lên biểu thuế đã có.`;
    case 'REVALUATION_RUNNING':
      return $localize`Đang có lượt tính lại công nợ chạy. Thử lại sau.`;
    case 'RECON_FILE_INVALID':
      return $localize`Tệp đối soát không đúng định dạng.`;
    default:
      return tradeErrorMessage(err);
  }
}
