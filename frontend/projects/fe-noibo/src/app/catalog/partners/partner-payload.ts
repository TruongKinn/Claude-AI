import type { PartnerContact, PartnerWriteBody } from '../../master-data/models';

/**
 * API trả taxNo và bankAccount đã che (ví dụ ****1234) với người không có partner:manage,
 * và cũng trả dạng che cho người có quyền. Giá trị che không phải dữ liệu thật: không được gửi lại.
 */
export function isMaskedValue(value: string | null | undefined): boolean {
  return value != null && /^\*{2,}/.test(value.trim());
}

export interface PartnerFormValue {
  code: string;
  name: string;
  country: string;
  type: PartnerWriteBody['type'];
  address?: string;
  defaultCurrency?: string;
  /** Giá trị trong ô nhập. Nếu còn nguyên giá trị che ban đầu thì không gửi. */
  taxNo?: string;
  bankAccount?: string;
  contacts: PartnerContact[];
}

/**
 * Dựng body PATCH/POST cho đối tác.
 * - taxNo, bankAccount: chỉ gửi khi người dùng nhập giá trị mới (không phải giá trị che và không rỗng).
 *   Gửi lại giá trị che sẽ ghi đè dữ liệu thật trên máy chủ.
 * - Xóa hẳn taxNo, bankAccount chưa có thao tác riêng trong contract: rỗng nghĩa là không đổi.
 */
export function toPartnerWrite(value: PartnerFormValue): PartnerWriteBody {
  const body: PartnerWriteBody = {
    code: value.code.trim(),
    name: value.name.trim(),
    country: value.country.trim().toUpperCase(),
    type: value.type,
    contacts: value.contacts,
  };
  const address = value.address?.trim();
  if (address) {
    body.address = address;
  }
  if (value.defaultCurrency) {
    body.defaultCurrency = value.defaultCurrency;
  }
  const taxNo = sensitiveToSend(value.taxNo);
  if (taxNo !== undefined) {
    body.taxNo = taxNo;
  }
  const bankAccount = sensitiveToSend(value.bankAccount);
  if (bankAccount !== undefined) {
    body.bankAccount = bankAccount;
  }
  return body;
}

/**
 * Giá trị cần gửi cho trường nhạy cảm, hoặc undefined nếu không gửi.
 * Rỗng hoặc còn là dạng che (kể cả khi người dùng dán lại) thì không gửi.
 */
export function sensitiveToSend(input: string | undefined): string | undefined {
  const trimmed = input?.trim() ?? '';
  if (trimmed === '' || isMaskedValue(trimmed)) {
    return undefined;
  }
  return trimmed;
}
