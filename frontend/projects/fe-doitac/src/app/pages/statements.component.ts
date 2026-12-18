import { DecimalPipe } from '@angular/common';
import { Component, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { TopbarComponent } from 'shared-ui';

interface Statement {
  period: string;
  opening: number;
  closing: number;
}

@Component({
  selector: 'xnk-partner-statements',
  imports: [DecimalPipe, NzButtonModule, TopbarComponent],
  styles: `
    .xnk-table-card {
      padding: 0;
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
    }
    th {
      background: var(--xnk-paper);
      color: var(--xnk-text-muted);
      font-weight: 500;
      font-size: var(--xnk-text-sm);
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .actions {
      text-align: right;
    }
    .notice {
      margin: 0 0 var(--xnk-space-3);
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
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
    <xnk-topbar [breadcrumb]="['Statements']" />

    @if (notice()) {
      <p class="notice" role="status">{{ notice() }}</p>
    }

    <div class="xnk-card xnk-table-card">
      <table>
        <caption class="visually-hidden">Monthly statements</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col" class="num">Opening (USD)</th>
            <th scope="col" class="num">Closing (USD)</th>
            <th scope="col"><span class="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          @for (s of statements; track s.period) {
            <tr>
              <td>{{ s.period }}</td>
              <td class="num">{{ s.opening | number: '1.2-2' }}</td>
              <td class="num">{{ s.closing | number: '1.2-2' }}</td>
              <td class="actions">
                <button nz-button type="button" [attr.aria-label]="'Download statement for ' + s.period" (click)="download(s.period)">
                  Download
                </button>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class StatementsComponent {
  readonly statements: Statement[] = [{ period: 'November 2026', opening: 8200, closing: 12480 }];
  readonly notice = signal('');

  // Preview only: no statement file is produced or downloaded.
  download(period: string): void {
    this.notice.set(`Download for ${period} is not available in this preview.`);
  }
}
