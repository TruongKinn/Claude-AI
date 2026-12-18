import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { TopbarComponent } from 'shared-ui';
import { DocumentsTableComponent } from './documents-table.component';
import { PARTNER_DOCUMENTS, PARTNER_NAME } from './partner-data';

@Component({
  selector: 'xnk-partner-overview',
  imports: [RouterLink, NzStepsModule, TopbarComponent, DocumentsTableComponent],
  styles: `
    .overview {
      display: grid;
      gap: var(--xnk-space-4);
    }
    .subline {
      margin: var(--xnk-space-1) 0 0;
      color: var(--xnk-text-muted);
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--xnk-space-4);
    }
    .kpi {
      padding: var(--xnk-space-4) var(--xnk-space-5);
    }
    .kpi__label {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .kpi__value {
      margin-top: var(--xnk-space-1);
      font-size: var(--xnk-text-xl, 28px);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .kpi--attention .kpi__value {
      color: var(--xnk-status-pending-fg);
    }
    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--xnk-space-4) var(--xnk-space-5);
      border-bottom: 1px solid var(--xnk-rule);
    }
    .card-title {
      margin: 0;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .card-body {
      padding: var(--xnk-space-4) var(--xnk-space-5);
    }
    .card-body--flush {
      padding: 0;
    }
    @media (max-width: 900px) {
      .kpis {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="['Overview']" />

    <section class="overview">
      <header>
        <h1 class="xnk-page-title">Hello, {{ partnerName }}</h1>
        <p class="subline">One document is waiting for your review.</p>
      </header>

      <div class="kpis">
        <div class="xnk-card kpi kpi--attention">
          <div class="kpi__label">Documents awaiting review</div>
          <div class="kpi__value">1</div>
        </div>
        <div class="xnk-card kpi">
          <div class="kpi__label">Shipments in transit</div>
          <div class="kpi__value">3</div>
        </div>
        <div class="xnk-card kpi">
          <div class="kpi__label">Open balance</div>
          <div class="kpi__value">USD 12,480.00</div>
        </div>
      </div>

      <section class="xnk-card" aria-labelledby="flow-title">
        <div class="card-body">
          <h2 id="flow-title" class="card-title">Your document flow</h2>
          <div style="margin-top: var(--xnk-space-4)">
            <nz-steps [nzCurrent]="1" nzSize="small">
              <nz-step nzTitle="Created" />
              <nz-step nzTitle="Submitted" />
              <nz-step nzTitle="Approved" />
              <nz-step nzTitle="Completed" />
            </nz-steps>
          </div>
        </div>
      </section>

      <section class="xnk-card" aria-labelledby="recent-title">
        <div class="card-head">
          <h2 id="recent-title" class="card-title">Recent documents</h2>
          <a routerLink="/documents">View all</a>
        </div>
        <div class="card-body card-body--flush">
          <xnk-partner-documents-table caption="Recent documents" [documents]="recent" />
        </div>
      </section>
    </section>
  `,
})
export class OverviewComponent {
  readonly partnerName = PARTNER_NAME;
  readonly recent = PARTNER_DOCUMENTS.slice(0, 3);
}
