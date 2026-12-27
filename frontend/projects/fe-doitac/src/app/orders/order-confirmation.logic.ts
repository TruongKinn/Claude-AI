import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PARTNER_PERMISSIONS } from '../access/partner-access';
import { IdempotentAction, type StatusTone } from 'shared-ui';
import { invalidFields, partnerErrorKind, partnerErrorMessage } from '../partner-api/partner-error.logic';
import type { PartnerErrorKind } from '../partner-api/partner-error.logic';
import type {
  PartnerConfirmation,
  PartnerConfirmationBody,
  PartnerDecision,
  PartnerOrder,
  PartnerPortalApi,
} from '../partner-api/partner.api';

export const CHANGE_NOTE_MAX = 1000;

type ConfirmableOrder = Pick<PartnerOrder, 'status' | 'partnerConfirmation'>;

/** Đơn đang chờ đối tác phản hồi được: đã duyệt hoặc đang thực hiện, và chưa xác nhận (CONFIRMED là cuối). */
export function isOpenForResponse(order: ConfirmableOrder): boolean {
  return (order.status === 'APPROVED' || order.status === 'IN_FULFILLMENT') && order.partnerConfirmation !== 'CONFIRMED';
}

/** Hiện nút xác nhận và yêu cầu sửa. Chỉ là lớp giao diện, backend kiểm tra lại. */
export function canRespondToOrder(order: ConfirmableOrder, permissions: readonly string[]): boolean {
  return permissions.includes(PARTNER_PERMISSIONS.orderConfirm) && isOpenForResponse(order);
}

/** Đơn cần đối tác để ý: chưa phản hồi lần nào. Đã yêu cầu sửa thì đang chờ phía chúng tôi. */
export function isAwaitingConfirmation(order: ConfirmableOrder): boolean {
  return isOpenForResponse(order) && order.partnerConfirmation !== 'CHANGE_REQUESTED';
}

/**
 * Trạng thái phản hồi để hiển thị; null khi chưa có gì để nói
 * (đơn chưa duyệt, đã hủy, hoặc đã xong mà đối tác không phản hồi).
 */
export function confirmationToShow(order: ConfirmableOrder): PartnerConfirmation | null {
  if (order.partnerConfirmation === 'CONFIRMED' || order.partnerConfirmation === 'CHANGE_REQUESTED') {
    return order.partnerConfirmation;
  }
  return isOpenForResponse(order) ? 'PENDING' : null;
}

export function confirmationLabel(status: PartnerConfirmation): string {
  switch (status) {
    case 'CONFIRMED':
      return 'Bạn đã xác nhận';
    case 'CHANGE_REQUESTED':
      return 'Đã yêu cầu sửa';
    default:
      return 'Chờ bạn xác nhận';
  }
}

export function confirmationTone(status: PartnerConfirmation): StatusTone {
  switch (status) {
    case 'CONFIRMED':
      return 'approved';
    case 'CHANGE_REQUESTED':
      return 'rejected';
    default:
      return 'pending';
  }
}

export type NoteProblem = 'required' | 'tooLong';

export function checkChangeNote(note: string): NoteProblem | null {
  const length = note.trim().length;
  return length === 0 ? 'required' : length > CHANGE_NOTE_MAX ? 'tooLong' : null;
}

export function noteProblemMessage(problem: NoteProblem): string {
  return problem === 'required'
    ? 'Hãy mô tả nội dung cần sửa.'
    : 'Nội dung dài quá 1000 ký tự.';
}

/** Gửi phản hồi của đối tác về một đơn. Giữ khóa idempotency qua các lần bấm lại và tải lại đơn khi có xung đột. */
export class OrderResponder {
  readonly order = signal<PartnerOrder | null>(null);
  readonly busy = signal(false);
  /** Lời báo lỗi (khóa dịch), hoặc null. */
  readonly error = signal<string | null>(null);

  private readonly action: IdempotentAction;

  constructor(
    private readonly api: Pick<PartnerPortalApi, 'getOrder' | 'respondToOrder'>,
    newKey?: () => string,
  ) {
    this.action = new IdempotentAction(newKey);
  }

  /** @return true khi backend đã ghi nhận phản hồi */
  async respond(decision: PartnerDecision, note = ''): Promise<boolean> {
    const order = this.order();
    if (!order || this.busy()) {
      return false;
    }
    const body: PartnerConfirmationBody =
      decision === 'CHANGE_REQUESTED' ? { decision, note: note.trim() } : { decision };
    this.busy.set(true);
    this.error.set(null);
    try {
      const key = this.action.keyFor(JSON.stringify([order.id, body]));
      const updated = await firstValueFrom(this.api.respondToOrder(order.id, body, key));
      this.action.succeeded();
      this.order.set({ ...order, ...updated, lines: updated.lines ?? order.lines });
      return true;
    } catch (err) {
      this.action.failed(err);
      const kind = partnerErrorKind(err);
      if (kind === 'conflict') {
        await this.reload(order);
      }
      this.error.set(responseErrorMessage(kind, invalidFields(err)));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private async reload(order: PartnerOrder): Promise<void> {
    try {
      this.order.set(await firstValueFrom(this.api.getOrder(order.id)));
    } catch {
      // Giữ đơn đang hiện; lời báo xung đột vẫn được hiển thị.
    }
  }
}

function responseErrorMessage(kind: PartnerErrorKind, fields: readonly string[]): string {
  if (kind === 'conflict') {
    return 'Đơn hàng vừa thay đổi nên chưa ghi nhận được phản hồi. Hãy xem lại trạng thái hiện tại của đơn.';
  }
  if (kind === 'invalid' && fields.includes('note')) {
    return 'Nội dung yêu cầu sửa chưa hợp lệ. Hãy nhập từ 1 đến 1000 ký tự.';
  }
  return partnerErrorMessage(kind);
}
