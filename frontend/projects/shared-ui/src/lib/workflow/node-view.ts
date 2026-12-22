import { xnkT } from '../i18n/xnk-i18n';

export type NodeStatus = 'WAITING' | 'READY' | 'PAUSED' | 'DONE' | 'CANCELLED';
export type SlaState = 'ON_TRACK' | 'WARNING' | 'OVERDUE' | 'NONE';
export type NodeTone = 'done' | 'active' | 'warning' | 'overdue' | 'paused' | 'pending';

/** Một bước của quy trình như API trả về (schema WorkflowNode). */
export interface TimelineNode {
  id: string;
  name: string;
  market: string;
  after: readonly string[];
  status: NodeStatus;
  slaState: SlaState;
  assignees: readonly string[];
  remainingSeconds?: number | null;
  elapsedSeconds?: number | null;
}

export function nodeTone(node: Pick<TimelineNode, 'status' | 'slaState'>): NodeTone {
  if (node.status === 'DONE') return 'done';
  if (node.status === 'PAUSED') return 'paused';
  if (node.status !== 'READY') return 'pending';
  if (node.slaState === 'OVERDUE') return 'overdue';
  return node.slaState === 'WARNING' ? 'warning' : 'active';
}

/** Nhãn luôn đi cùng màu để không phụ thuộc vào khả năng phân biệt màu. */
export function toneLabel(tone: NodeTone): string {
  switch (tone) {
    case 'done':
      return xnkT('Đã xong');
    case 'active':
      return xnkT('Đang xử lý');
    case 'warning':
      return xnkT('Sắp trễ');
    case 'overdue':
      return xnkT('Quá hạn');
    case 'paused':
      return xnkT('Đang tạm dừng');
    default:
      return xnkT('Chờ');
  }
}

export function durationLabel(seconds: number): string {
  const total = Math.floor(Math.abs(seconds) / 60);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return xnkT('{m} phút', { m: minutes });
  if (minutes === 0) return xnkT('{h} giờ', { h: hours });
  return xnkT('{h} giờ {m} phút', { h: hours, m: minutes });
}

export function timeLabel(
  node: Pick<TimelineNode, 'status' | 'remainingSeconds' | 'elapsedSeconds'>,
): string {
  if (node.status === 'DONE') {
    return node.elapsedSeconds == null
      ? ''
      : xnkT('Đã làm {t}', { t: durationLabel(node.elapsedSeconds) });
  }
  if (node.remainingSeconds == null) return '';
  const t = durationLabel(node.remainingSeconds);
  return node.remainingSeconds < 0 ? xnkT('Quá hạn {t}', { t }) : xnkT('Còn {t}', { t });
}
