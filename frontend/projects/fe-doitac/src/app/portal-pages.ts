import { Component } from '@angular/core';
import {
  Crumb,
  DataTableColumn,
  DataTableComponent,
  PageHeaderComponent,
  StatusEvent,
  StatusTimelineComponent,
  StatusTone,
} from 'shared-ui';

// Partner portal preview: sample data, English copy, no API calls yet.

interface PartnerDocument {
  code: string;
  description: string;
  amount: number;
  status: string;
  tone: StatusTone;
  updated: string;
}

const documents: PartnerDocument[] = [
  { code: 'CT-2026-0412', description: 'Commercial invoice, lot 18', amount: 186400, status: 'Pending approval', tone: 'pending', updated: '17 Dec 2026 14:20' },
  { code: 'CT-2026-0411', description: 'Packing list, lot 17', amount: 92150, status: 'Approved', tone: 'approved', updated: '17 Dec 2026 09:05' },
  { code: 'CT-2026-0409', description: 'Purchase order amendment', amount: 310780, status: 'Rejected', tone: 'rejected', updated: '16 Dec 2026 16:48' },
  { code: 'CT-2026-0405', description: 'Freight quotation', amount: 54020, status: 'Cancelled', tone: 'cancelled', updated: '15 Dec 2026 11:30' },
];

const columns: DataTableColumn<PartnerDocument>[] = [
  { key: 'code', title: 'Document' },
  { key: 'description', title: 'Description' },
  { key: 'amount', title: 'Amount (USD)', numeric: true, format: (r) => r.amount.toLocaleString('en-US') },
  { key: 'status', title: 'Status', tone: (r) => r.tone },
  { key: 'updated', title: 'Last updated' },
];

@Component({
  selector: 'xnk-portal-documents',
  imports: [PageHeaderComponent, DataTableComponent],
  template: `
    <xnk-page-header [breadcrumbs]="crumbs" />
    <div class="xnk-page-body">
      <h1 class="xnk-page-title">Documents</h1>
      <p style="color: var(--xnk-text-muted); margin: var(--xnk-space-2) 0 var(--xnk-space-4)">
        Documents shared with your company account.
      </p>
      <xnk-data-table [columns]="columns" [rows]="rows" [nextCursor]="null" previousLabel="Previous" nextLabel="Next" />
    </div>
  `,
})
export class PortalDocumentsComponent {
  readonly crumbs: Crumb[] = [{ label: 'Documents', icon: 'document' }];
  readonly columns = columns;
  readonly rows = documents;
}

@Component({
  selector: 'xnk-portal-overview',
  imports: [PageHeaderComponent],
  styles: `
    .figures {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius-md);
      overflow: hidden;
      background: var(--xnk-paper);
      margin: var(--xnk-space-6) 0;
    }
    .figure {
      padding: var(--xnk-space-4) var(--xnk-space-6);
      border-left: 1px solid var(--xnk-rule);
    }
    .figure:first-child {
      border-left: 0;
    }
    .figure__value {
      font-size: var(--xnk-text-lg);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .figure__label {
      margin-top: var(--xnk-space-1);
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .figure--attention .figure__value {
      color: var(--xnk-status-pending-fg);
    }
    @media (max-width: 900px) {
      .figures {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <xnk-page-header [breadcrumbs]="crumbs" />
    <div class="xnk-page-body">
      <h1 class="xnk-page-title">Overview</h1>
      <div class="figures">
        <div class="figure figure--attention">
          <div class="figure__value">2</div>
          <div class="figure__label">Documents awaiting review</div>
        </div>
        <div class="figure">
          <div class="figure__value">3 shipments</div>
          <div class="figure__label">In transit</div>
        </div>
        <div class="figure">
          <div class="figure__value">USD 12,480.00</div>
          <div class="figure__label">Open balance</div>
        </div>
      </div>
    </div>
  `,
})
export class PortalOverviewComponent {
  readonly crumbs: Crumb[] = [{ label: 'Overview', icon: 'overview' }];
}

@Component({
  selector: 'xnk-portal-document-detail',
  imports: [PageHeaderComponent, StatusTimelineComponent],
  styles: `
    .detail {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 320px;
      gap: var(--xnk-space-6);
      align-items: start;
    }
    .detail__panel {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: var(--xnk-radius-md);
      padding: var(--xnk-space-4) var(--xnk-space-6);
    }
    .detail__panel h2 {
      margin: 0 0 var(--xnk-space-3);
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .facts {
      display: grid;
      grid-template-columns: 140px minmax(0, 1fr);
      row-gap: var(--xnk-space-2);
      margin: 0;
      font-size: var(--xnk-text-base);
    }
    .facts dt {
      color: var(--xnk-text-muted);
    }
    .facts dd {
      margin: 0;
    }
    @media (max-width: 900px) {
      .detail {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <xnk-page-header [breadcrumbs]="crumbs" />
    <div class="xnk-page-body">
      <h1 class="xnk-page-title">CT-2026-0412</h1>
      <p style="color: var(--xnk-text-muted); margin: var(--xnk-space-2) 0 var(--xnk-space-4)">
        Commercial invoice, lot 18
      </p>
      <div class="detail">
        <section class="detail__panel">
          <h2>Document details</h2>
          <dl class="facts">
            <dt>Amount</dt>
            <dd style="font-variant-numeric: tabular-nums">USD 186,400.00</dd>
            <dt>Prepared by</dt>
            <dd>Minh Anh Nguyen, Hai Phong branch</dd>
            <dt>Effective date</dt>
            <dd>17 Dec 2026</dd>
          </dl>
        </section>
        <section class="detail__panel">
          <h2>Status history</h2>
          <xnk-status-timeline [current]="'pending'" [events]="events" />
        </section>
      </div>
    </div>
  `,
})
export class PortalDocumentDetailComponent {
  readonly crumbs: Crumb[] = [
    { label: 'Documents', route: '/documents', icon: 'document' },
    { label: 'CT-2026-0412' },
  ];
  readonly events: StatusEvent[] = [
    { status: 'created', label: 'Created', at: '2026-12-17T07:10:00Z', actor: 'Minh Anh Nguyen' },
    { status: 'submitted', label: 'Submitted for review', at: '2026-12-17T07:42:00Z', actor: 'Minh Anh Nguyen' },
    { status: 'pending', label: 'Awaiting branch director approval', at: '2026-12-17T07:43:00Z' },
  ];
}
