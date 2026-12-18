import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { TopbarComponent } from 'shared-ui';
import { DocumentsTableComponent } from './documents-table.component';
import { PARTNER_DOCUMENTS } from './partner-data';

@Component({
  selector: 'xnk-partner-documents',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzSelectModule, TopbarComponent, DocumentsTableComponent],
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: var(--xnk-space-3);
      align-items: center;
      margin-bottom: var(--xnk-space-4);
    }
    .toolbar__search {
      width: 320px;
      max-width: 100%;
    }
    .toolbar__status {
      width: 200px;
    }
    .notice {
      margin: 0 0 var(--xnk-space-3);
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <xnk-topbar
      [breadcrumb]="['Documents']"
      [tabs]="tabs()"
      [activeTab]="statusTab()"
      (tabChange)="statusTab.set($event)"
    >
      <button xnkActions nz-button nzType="primary" type="button" (click)="notice.set('Document upload is not available in this preview.')">
        Upload document
      </button>
    </xnk-topbar>

    <div class="toolbar" role="search">
      <input
        nz-input
        class="toolbar__search"
        type="search"
        placeholder="Search by document code or description"
        aria-label="Search documents"
        [ngModel]="query()"
        (ngModelChange)="query.set($event)"
      />
      <nz-select
        class="toolbar__status"
        aria-label="Filter by status"
        [ngModel]="statusTab()"
        (ngModelChange)="statusTab.set($event)"
      >
        <nz-option nzValue="all" nzLabel="All statuses" />
        <nz-option nzValue="pending" nzLabel="Pending approval" />
        <nz-option nzValue="approved" nzLabel="Approved" />
        <nz-option nzValue="rejected" nzLabel="Rejected" />
        <nz-option nzValue="cancelled" nzLabel="Cancelled" />
      </nz-select>
    </div>

    @if (notice()) {
      <p class="notice" role="status">{{ notice() }}</p>
    }

    <div class="xnk-card" style="padding: 0">
      <xnk-partner-documents-table caption="Documents" [documents]="filtered()" />
    </div>
  `,
})
export class DocumentsListComponent {
  readonly documents = PARTNER_DOCUMENTS;

  readonly query = signal('');
  readonly statusTab = signal<string>('all');
  readonly notice = signal('');

  private countWhere(tone: string): number {
    return this.documents.filter((d) => d.tone === tone).length;
  }

  readonly tabs = computed(() => [
    { key: 'all', label: `All ${this.documents.length}` },
    { key: 'pending', label: `Pending approval ${this.countWhere('pending')}` },
    { key: 'approved', label: `Approved ${this.countWhere('approved')}` },
    { key: 'rejected', label: `Rejected ${this.countWhere('rejected')}` },
    { key: 'cancelled', label: `Cancelled ${this.countWhere('cancelled')}` },
  ]);

  readonly filtered = computed(() => {
    const tab = this.statusTab();
    const q = this.query().trim().toLowerCase();
    return this.documents.filter(
      (d) =>
        (tab === 'all' || d.tone === tab) &&
        (q === '' || d.code.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)),
    );
  });
}
