import type { StatusEvent, StatusTone } from 'shared-ui';

// Partner portal preview: dummy data only. Replace with API calls when the partner API is connected.

export interface PartnerDocument {
  code: string;
  description: string;
  amount: number;
  tone: StatusTone;
  statusLabel: string;
  updated: string;
  partner: string;
  preparedBy: string;
  effectiveDate: string;
  /** Status key of the latest history event; used by the timeline to highlight it. */
  current: string;
  history: readonly StatusEvent[];
}

export const PARTNER_NAME = 'Shenzhen Lotus Trading';

export const PARTNER_DOCUMENTS: readonly PartnerDocument[] = [
  {
    code: 'CT-2026-0412',
    description: 'Commercial invoice, lot 18',
    amount: 186400,
    tone: 'pending',
    statusLabel: 'Pending approval',
    updated: '17 Dec 2026 14:20',
    partner: PARTNER_NAME,
    preparedBy: 'Minh Anh Nguyen',
    effectiveDate: '17 Dec 2026',
    current: 'pending',
    history: [
      { status: 'created', label: 'Created', at: '2026-12-17T07:10:00Z', actor: 'Minh Anh Nguyen' },
      { status: 'submitted', label: 'Submitted for review', at: '2026-12-17T07:42:00Z', actor: 'Minh Anh Nguyen' },
      { status: 'pending', label: 'Awaiting branch director', at: '2026-12-17T07:43:00Z' },
    ],
  },
  {
    code: 'CT-2026-0411',
    description: 'Packing list, lot 17',
    amount: 92150,
    tone: 'approved',
    statusLabel: 'Approved',
    updated: '17 Dec 2026 09:05',
    partner: PARTNER_NAME,
    preparedBy: 'Minh Anh Nguyen',
    effectiveDate: '17 Dec 2026',
    current: 'approved',
    history: [
      { status: 'created', label: 'Created', at: '2026-12-17T01:20:00Z', actor: 'Minh Anh Nguyen' },
      { status: 'submitted', label: 'Submitted for review', at: '2026-12-17T01:40:00Z', actor: 'Minh Anh Nguyen' },
      { status: 'approved', label: 'Approved', at: '2026-12-17T02:05:00Z' },
    ],
  },
  {
    code: 'CT-2026-0409',
    description: 'Purchase order amendment',
    amount: 310780,
    tone: 'rejected',
    statusLabel: 'Rejected',
    updated: '16 Dec 2026 16:48',
    partner: PARTNER_NAME,
    preparedBy: 'Minh Anh Nguyen',
    effectiveDate: '16 Dec 2026',
    current: 'rejected',
    history: [
      { status: 'created', label: 'Created', at: '2026-12-16T07:30:00Z', actor: 'Minh Anh Nguyen' },
      { status: 'submitted', label: 'Submitted for review', at: '2026-12-16T08:20:00Z', actor: 'Minh Anh Nguyen' },
      { status: 'rejected', label: 'Rejected', at: '2026-12-16T09:48:00Z' },
    ],
  },
  {
    code: 'CT-2026-0405',
    description: 'Freight invoice',
    amount: 54020,
    tone: 'cancelled',
    statusLabel: 'Cancelled',
    updated: '15 Dec 2026 11:30',
    partner: PARTNER_NAME,
    preparedBy: 'Minh Anh Nguyen',
    effectiveDate: '14 Dec 2026',
    current: 'cancelled',
    history: [
      { status: 'created', label: 'Created', at: '2026-12-14T02:00:00Z', actor: 'Minh Anh Nguyen' },
      { status: 'cancelled', label: 'Cancelled', at: '2026-12-15T04:30:00Z' },
    ],
  },
];

export function findPartnerDocument(code: string): PartnerDocument | null {
  return PARTNER_DOCUMENTS.find((d) => d.code === code) ?? null;
}
