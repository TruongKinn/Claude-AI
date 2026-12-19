import type { DocumentStatus, DocumentType, ShipmentMode, ShipmentStatus } from '../logistics.models';

/**
 * Bản TypeScript của ShipmentDocumentChecklist (backend). Chỉ dùng cho dữ liệu mẫu (FixtureLogisticsApi).
 * Khi đổi quy tắc bên backend phải đổi cả ở đây. Kiểm thử thật do backend đảm nhiệm.
 */
export type DocItemState = 'MISSING' | 'REJECTED' | 'DRAFT' | 'SUBMITTED' | 'APPROVED';

export interface DocumentCheckItem {
  type: DocumentType;
  required: boolean;
  state: DocItemState;
  documentNo?: string | null;
}

export interface DocumentCheckIssue {
  severity: 'BLOCKER' | 'WARNING';
  code: string;
  type: DocumentType;
  message: string;
}

export interface ShipmentDocumentCheck {
  ready: boolean;
  items: DocumentCheckItem[];
  issues: DocumentCheckIssue[];
}

interface DocInput {
  type: DocumentType;
  status: DocumentStatus;
  no?: string | null;
}

const CUSTOMS_REQUIRED: ShipmentStatus[] = ['CUSTOMS_CLEARANCE', 'DELIVERED', 'CLOSED'];
const RANK: Record<DocItemState, number> = { MISSING: 0, REJECTED: 1, DRAFT: 2, SUBMITTED: 3, APPROVED: 4 };

function stateOf(status: DocumentStatus): DocItemState {
  switch (status) {
    case 'APPROVED': return 'APPROVED';
    case 'SUBMITTED': return 'SUBMITTED';
    case 'DRAFT': return 'DRAFT';
    default: return 'REJECTED';
  }
}

function best(type: DocumentType, docs: DocInput[]): DocInput | undefined {
  let top: DocInput | undefined;
  for (const d of docs) {
    if (d.type !== type || d.status === 'SUPERSEDED') continue;
    if (!top || RANK[stateOf(d.status)] > RANK[stateOf(top.status)]) top = d;
  }
  return top;
}

export function evaluateDocumentCheck(
  mode: ShipmentMode,
  status: ShipmentStatus,
  docs: DocInput[],
): ShipmentDocumentCheck {
  const required: DocumentType[] = ['COMMERCIAL_INVOICE', 'PACKING_LIST', mode === 'AIR' ? 'AIR_WAYBILL' : 'BILL_OF_LADING'];
  if (CUSTOMS_REQUIRED.includes(status)) required.push('CUSTOMS_DECLARATION');
  const all: DocumentType[] = [...required, 'CERTIFICATE_OF_ORIGIN'];

  const items: DocumentCheckItem[] = [];
  const issues: DocumentCheckIssue[] = [];
  for (const type of all) {
    const isRequired = required.includes(type);
    const doc = best(type, docs);
    const state: DocItemState = doc ? stateOf(doc.status) : 'MISSING';
    items.push({ type, required: isRequired, state, documentNo: doc?.no ?? null });
    if (state === 'APPROVED') continue;
    if (!isRequired) {
      if (state === 'MISSING') {
        issues.push({ severity: 'WARNING', code: 'OPTIONAL_MISSING', type, message: 'Chưa có giấy chứng nhận xuất xứ (C/O).' });
      }
      continue;
    }
    issues.push(state === 'MISSING'
      ? { severity: 'BLOCKER', code: 'REQUIRED_MISSING', type, message: 'Thiếu chứng từ bắt buộc.' }
      : { severity: 'BLOCKER', code: 'REQUIRED_NOT_APPROVED', type, message: `Chứng từ chưa được duyệt (${state}).` });
  }
  return { ready: issues.every((i) => i.severity !== 'BLOCKER'), items, issues };
}
