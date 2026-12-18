import { DecimalPipe, NgClass } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { PartnerDocument } from './partner-data';

/** Document table shared by Overview and Documents. Each row opens /documents/:code. */
@Component({
  selector: 'xnk-partner-documents-table',
  imports: [DecimalPipe, NgClass, RouterLink],
  styles: `
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--xnk-text-base);
    }
    th,
    td {
      padding: var(--xnk-space-3) var(--xnk-space-4);
      border-bottom: 1px solid var(--xnk-rule);
      text-align: left;
      white-space: nowrap;
      vertical-align: middle;
    }
    th {
      background: var(--xnk-paper);
      color: var(--xnk-text-muted);
      font-weight: 500;
      font-size: var(--xnk-text-sm);
    }
    tbody tr {
      cursor: pointer;
    }
    tbody tr:hover {
      background: var(--xnk-paper);
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .muted {
      color: var(--xnk-text-muted);
    }
    .doc-code {
      color: var(--xnk-link, #1677ff);
      font-weight: 500;
    }
    .doc-code:focus-visible {
      outline: 2px solid var(--xnk-focus, #1677ff);
      outline-offset: 2px;
    }
    .empty {
      text-align: center;
      color: var(--xnk-text-muted);
      cursor: default;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
  `,
  template: `
    <div class="table-wrap">
      <table>
        <caption class="visually-hidden">{{ caption() }}</caption>
        <thead>
          <tr>
            <th scope="col">Document code</th>
            <th scope="col">Description</th>
            <th scope="col" class="num">Amount (USD)</th>
            <th scope="col">Status</th>
            <th scope="col">Updated</th>
          </tr>
        </thead>
        <tbody>
          @for (doc of documents(); track doc.code) {
            <tr (click)="open(doc.code)">
              <td><a class="doc-code" [routerLink]="['/documents', doc.code]">{{ doc.code }}</a></td>
              <td>{{ doc.description }}</td>
              <td class="num">{{ doc.amount | number: '1.2-2' }}</td>
              <td><span class="xnk-status" [ngClass]="'xnk-status--' + doc.tone">{{ doc.statusLabel }}</span></td>
              <td class="muted">{{ doc.updated }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="5" class="empty">No documents match these filters.</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class DocumentsTableComponent {
  private readonly router = inject(Router);

  readonly documents = input.required<readonly PartnerDocument[]>();
  readonly caption = input.required<string>();

  open(code: string): void {
    void this.router.navigate(['/documents', code]);
  }
}
