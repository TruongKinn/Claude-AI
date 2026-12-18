import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { StatusTimelineComponent, TopbarComponent } from 'shared-ui';
import { findPartnerDocument } from './partner-data';

@Component({
  selector: 'xnk-partner-document-detail',
  imports: [DecimalPipe, RouterLink, StatusTimelineComponent, TopbarComponent],
  styles: `
    .detail {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
      gap: var(--xnk-space-4);
      align-items: start;
    }
    .card-title {
      margin: 0;
      padding: var(--xnk-space-4) var(--xnk-space-5);
      border-bottom: 1px solid var(--xnk-rule);
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .card-body {
      padding: var(--xnk-space-4) var(--xnk-space-5);
    }
    .facts {
      display: grid;
      grid-template-columns: 160px minmax(0, 1fr);
      row-gap: var(--xnk-space-3);
      margin: 0;
    }
    .facts dt {
      color: var(--xnk-text-muted);
    }
    .facts dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
    .note {
      margin-top: var(--xnk-space-4);
      padding: var(--xnk-space-3) var(--xnk-space-4);
      border: 1px solid var(--xnk-rule);
      border-left: 3px solid var(--xnk-status-pending-fg);
      background: var(--xnk-paper);
      color: var(--xnk-text);
    }
    .muted {
      color: var(--xnk-text-muted);
    }
    @media (max-width: 900px) {
      .detail {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    @if (doc(); as doc) {
      <xnk-topbar
        [breadcrumb]="['Documents', doc.code]"
        [status]="{ label: doc.statusLabel, tone: doc.tone }"
        [tabs]="tabs"
        [activeTab]="tab()"
        (tabChange)="tab.set($event)"
      />

      @switch (tab()) {
        @case ('overview') {
          <div class="detail">
            <section class="xnk-card" aria-labelledby="facts-title">
              <h2 id="facts-title" class="card-title">{{ doc.description }}</h2>
              <div class="card-body">
                <dl class="facts">
                  <dt>Partner</dt>
                  <dd>{{ doc.partner }}</dd>
                  <dt>Amount</dt>
                  <dd>USD {{ doc.amount | number: '1.2-2' }}</dd>
                  <dt>Effective date</dt>
                  <dd>{{ doc.effectiveDate }}</dd>
                  <dt>Prepared by</dt>
                  <dd>{{ doc.preparedBy }}</dd>
                </dl>
                <div class="note" role="note">
                  Documents you prepare cannot be approved by you. A branch director reviews them.
                </div>
              </div>
            </section>

            <section class="xnk-card" aria-labelledby="history-title">
              <h2 id="history-title" class="card-title">Status history</h2>
              <div class="card-body">
                <xnk-status-timeline [events]="doc.history" [current]="doc.current" />
              </div>
            </section>
          </div>
        }
        @case ('files') {
          <section class="xnk-card" aria-labelledby="files-title">
            <h2 id="files-title" class="card-title">Files</h2>
            <div class="card-body muted">No files are attached to this document.</div>
          </section>
        }
        @case ('history') {
          <section class="xnk-card" aria-labelledby="full-history-title">
            <h2 id="full-history-title" class="card-title">Status history</h2>
            <div class="card-body">
              <xnk-status-timeline [events]="doc.history" [current]="doc.current" />
            </div>
          </section>
        }
      }
    } @else {
      <xnk-topbar [breadcrumb]="['Documents']" />
      <section class="xnk-card" aria-labelledby="missing-title">
        <h2 id="missing-title" class="card-title">Document not found</h2>
        <div class="card-body">
          <p class="muted" style="margin: 0 0 var(--xnk-space-3)">This document is not in your list.</p>
          <a routerLink="/documents">Back to documents</a>
        </div>
      </section>
    }
  `,
})
export class DocumentDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly code = toSignal(this.route.paramMap.pipe(map((p) => p.get('code') ?? '')), {
    initialValue: '',
  });

  readonly doc = computed(() => findPartnerDocument(this.code()));
  readonly tab = signal<string>('overview');
  readonly tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'files', label: 'Files' },
    { key: 'history', label: 'History' },
  ];
}
