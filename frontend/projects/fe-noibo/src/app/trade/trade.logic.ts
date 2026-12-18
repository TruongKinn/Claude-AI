import type { ApprovalThreshold, ContractItem, ContractStatus, OrderItem, OrderStatus } from './models';

/**
 * Logic thuần của màn hình hợp đồng và đơn hàng (không phụ thuộc Angular).
 * Backend vẫn là nơi quyết định; các hàm ở đây chỉ để hiển thị cảnh báo và nút đúng lúc.
 */

export const DIRECTOR_ROLE = 'GIAM_DOC_XNK';

/** Số tiền và số lượng: tối đa 4 chữ số thập phân (contracts/openapi/common.yaml, Money). */
const DECIMAL_PATTERN = /^-?\d{1,15}(\.\d{1,4})?$/;
const WORK_SCALE = 4;

/** Đổi chuỗi thập phân sang số nguyên có WORK_SCALE chữ số thập phân. Trả null nếu sai định dạng. */
export function parseDecimal(value: string | null | undefined): bigint | null {
  const text = (value ?? '').trim();
  if (!DECIMAL_PATTERN.test(text)) {
    return null;
  }
  const negative = text.startsWith('-');
  const [intPart = '', fracPart = ''] = text.replace('-', '').split('.');
  const scaled = BigInt(intPart) * 10n ** BigInt(WORK_SCALE) + BigInt((fracPart + '0000').slice(0, WORK_SCALE));
  return negative ? -scaled : scaled;
}

/** So sánh hai số thập phân: âm, 0 hoặc dương. Null nếu một trong hai không hợp lệ. */
export function compareDecimal(a: string, b: string): number | null {
  const x = parseDecimal(a);
  const y = parseDecimal(b);
  if (x === null || y === null) {
    return null;
  }
  return x === y ? 0 : x < y ? -1 : 1;
}

/**
 * Thành tiền = số lượng x đơn giá, làm tròn nửa lên theo số chữ số thập phân của đồng tiền (currency.scale).
 * Tích của hai số có WORK_SCALE chữ số thập phân có 2 x WORK_SCALE chữ số, nên làm tròn từ tích đầy đủ.
 * Trả null nếu đầu vào không hợp lệ.
 */
export function lineTotal(quantity: string, unitPrice: string, currencyScale: number): string | null {
  const q = parseDecimal(quantity);
  const p = parseDecimal(unitPrice);
  if (q === null || p === null || currencyScale < 0 || currencyScale > WORK_SCALE * 2) {
    return null;
  }
  const product = q * p; // có 2 x WORK_SCALE chữ số thập phân
  const dropDigits = WORK_SCALE * 2 - currencyScale;
  const negative = product < 0n;
  const abs = negative ? -product : product;
  const divisor = 10n ** BigInt(dropDigits);
  const rounded = (abs + divisor / 2n) / divisor; // số nguyên có currencyScale chữ số thập phân
  const digits = rounded.toString().padStart(currencyScale + 1, '0');
  const intPart = digits.slice(0, digits.length - currencyScale);
  const fracPart = digits.slice(digits.length - currencyScale);
  const body = currencyScale > 0 ? `${intPart}.${fracPart}` : intPart;
  return negative && rounded !== 0n ? `-${body}` : body;
}

/**
 * Tổng các số thập phân, cộng đúng bằng số nguyên (không qua số thực). Trả chuỗi có 4 chữ số thập phân.
 * Null nếu có giá trị không hợp lệ: không hiện tổng cộng dồn thiếu.
 */
export function sumDecimal(values: readonly string[]): string | null {
  let total = 0n;
  for (const v of values) {
    const scaled = parseDecimal(v);
    if (scaled === null) {
      return null;
    }
    total += scaled;
  }
  const negative = total < 0n;
  const abs = negative ? -total : total;
  const unit = 10n ** BigInt(WORK_SCALE);
  const intPart = abs / unit;
  const fracPart = (abs % unit).toString().padStart(WORK_SCALE, '0');
  return `${negative ? '-' : ''}${intPart}.${fracPart}`;
}

/** Ngày YYYY-MM-DD theo múi giờ Asia/Ho_Chi_Minh (ngày nghiệp vụ). */
export function todayInVietnam(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
}

/**
 * Ngưỡng đang hiệu lực cho đồng tiền vào ngày đó: ngưỡng có effectiveFrom muộn nhất không vượt quá ngày.
 * Ngày là chuỗi YYYY-MM-DD nên so sánh chuỗi là đúng thứ tự thời gian.
 */
export function activeThreshold(
  thresholds: readonly ApprovalThreshold[],
  currency: string,
  onDate: string,
): ApprovalThreshold | null {
  let best: ApprovalThreshold | null = null;
  for (const t of thresholds) {
    if (t.currency !== currency || t.effectiveFrom > onDate) {
      continue;
    }
    if (best === null || t.effectiveFrom > best.effectiveFrom) {
      best = t;
    }
  }
  return best;
}

export interface DirectorCheck {
  /** true khi giá trị bằng hoặc vượt ngưỡng: cần Giám đốc XNK duyệt. */
  required: boolean;
  threshold: ApprovalThreshold | null;
}

/** Cảnh báo ở biểu mẫu hợp đồng. Không có ngưỡng hoặc giá trị sai định dạng thì không yêu cầu. */
export function directorCheck(
  totalValue: string,
  currency: string,
  onDate: string,
  thresholds: readonly ApprovalThreshold[],
): DirectorCheck {
  const threshold = activeThreshold(thresholds, currency, onDate);
  if (threshold === null) {
    return { required: false, threshold: null };
  }
  const cmp = compareDecimal(totalValue, threshold.amount);
  return { required: cmp !== null && cmp >= 0, threshold };
}

/** Người đang đăng nhập, rút gọn từ AccessContextStore.user(). */
export interface Actor {
  id: string;
  permissions: readonly string[];
  roles: readonly string[];
}

/** Chuyển trạng thái hợp đồng theo contracts/data-model.md mục 2. Dùng cho dữ liệu mẫu và kiểm thử. */
export const CONTRACT_TRANSITIONS: Readonly<Record<ContractStatus, readonly ContractStatus[]>> = {
  DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
  // Duyệt: APPROVED. Từ chối: quay về DRAFT kèm lý do (sơ đồ trong data-model).
  PENDING_APPROVAL: ['APPROVED', 'DRAFT', 'CANCELLED'],
  // Sửa hợp đồng đã duyệt đưa về PENDING_APPROVAL (trường hợp biên của spec).
  APPROVED: ['PENDING_APPROVAL', 'CLOSED', 'CANCELLED'],
  REJECTED: [],
  CANCELLED: [],
  CLOSED: [],
};

/** Chuyển trạng thái đơn hàng theo data-model.md mục 2. IN_FULFILLMENT và COMPLETED do logistics kích hoạt. */
export const ORDER_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['APPROVED', 'REJECTED'],
  // Đơn bị từ chối được sửa rồi nộp lại (PATCH cho phép ở DRAFT và REJECTED).
  REJECTED: ['SUBMITTED'],
  APPROVED: ['IN_FULFILLMENT', 'CANCELLED'],
  IN_FULFILLMENT: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransitionContract(from: ContractStatus, to: ContractStatus): boolean {
  return CONTRACT_TRANSITIONS[from].includes(to);
}

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export interface ContractActions {
  canEdit: boolean;
  canSubmit: boolean;
  canApprove: boolean;
  canReject: boolean;
  canCancel: boolean;
  /** Hợp đồng cần Giám đốc XNK nhưng người đang xem không có vai trò đó. */
  directorBlocked: boolean;
  /** Người đang xem là người nộp: không được tự duyệt (FR-012 áp dụng tương tự cho hợp đồng). */
  isSubmitter: boolean;
}

/**
 * Nút nào hiện với hợp đồng này và người này. Người lập (có contract:create/update) nộp, sửa, hủy;
 * người duyệt (contract:approve, thường là Giám đốc XNK) duyệt hoặc từ chối, trừ hợp đồng do chính mình nộp.
 */
export function contractActions(contract: Pick<ContractItem, 'status' | 'submittedBy' | 'requiresDirectorApproval'>, actor: Actor): ContractActions {
  const has = (p: string) => actor.permissions.includes(p);
  const isSubmitter = contract.submittedBy != null && contract.submittedBy === actor.id;
  const pending = contract.status === 'PENDING_APPROVAL';
  const directorBlocked = pending && contract.requiresDirectorApproval === true && !actor.roles.includes(DIRECTOR_ROLE);
  const canApproveHere = pending && has('contract:approve') && !isSubmitter;
  return {
    canEdit: (contract.status === 'DRAFT' || contract.status === 'APPROVED') && has('contract:update'),
    canSubmit: contract.status === 'DRAFT' && has('contract:submit'),
    canApprove: canApproveHere && !directorBlocked,
    canReject: canApproveHere,
    canCancel: (contract.status === 'DRAFT' || pending || contract.status === 'APPROVED') && has('contract:update'),
    directorBlocked: directorBlocked && has('contract:approve'),
    isSubmitter,
  };
}

export interface OrderActions {
  canEdit: boolean;
  canSubmit: boolean;
  canApprove: boolean;
  canReject: boolean;
  canCancel: boolean;
}

/** Nút nào hiện với đơn hàng. Đơn không có trường người nộp nên không kiểm tra người duyệt ở đây; backend kiểm tra. */
export function orderActions(order: Pick<OrderItem, 'status'>, actor: Actor): OrderActions {
  const has = (p: string) => actor.permissions.includes(p);
  return {
    canEdit: (order.status === 'DRAFT' || order.status === 'REJECTED') && has('order:update'),
    canSubmit: (order.status === 'DRAFT' || order.status === 'REJECTED') && has('order:submit'),
    canApprove: order.status === 'SUBMITTED' && has('order:approve'),
    canReject: order.status === 'SUBMITTED' && has('order:approve'),
    canCancel: order.status === 'APPROVED' && has('order:update'),
  };
}

/** Hộp duyệt hiện mục nào, theo quyền: hợp đồng cần contract:approve, đơn cần order:approve. */
export function approvalInboxSections(actor: Actor): { contracts: boolean; orders: boolean } {
  return {
    contracts: actor.permissions.includes('contract:approve'),
    orders: actor.permissions.includes('order:approve'),
  };
}
