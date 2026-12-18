import { Component, computed, signal } from '@angular/core';
import { TopbarComponent } from 'shared-ui';
import { DOCUMENTS, DOCUMENT_STATUS_TABS, Tone, formatAmount } from '../data/xnk-dummy-data';

@Component({
  selector: 'xnk-documents-page',
  imports: [TopbarComponent],
  styles: `
    :host {
      display: block;
    }
    .page-title {
      margin: 0 0 var(--xnk-space-1);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .sub {
      margin: 0 0 var(--xnk-space-4);
      color: var(--xnk-text-muted);
    }
    .tabs {
      display: flex;
      gap: var(--xnk-space-6);
      border-bottom: 1px solid var(--xnk-rule);
      margin-bottom: var(--xnk-space-4);
      flex-wrap: wrap;
    }
    .tab {
      font: inherit;
      background: none;
      border: 0;
      border-bottom: 2px solid transparent;
      padding: 0 0 var(--xnk-space-3);
      margin-bottom: -1px;
      color: var(--xnk-text-muted);
      cursor: pointer;
    }
    .tab[aria-selected='true'] {
      color: var(--xnk-harbor);
      border-bottom-color: var(--xnk-harbor);
      font-weight: 600;
    }
    .tab__count {
      margin-left: 4px;
      color: var(--xnk-text-muted);
      font-variant-numeric: tabular-nums;
    }
    .toolbar {
      display: flex;
      gap: var(--xnk-space-3);
      margin-bottom: var(--xnk-space-4);
      flex-wrap: wrap;
    }
    .field {
      font: inherit;
      font-size: var(--xnk-text-base);
      padding: 6px 12px;
      border: 1px solid var(--xnk-rule);
      border-radius: 6px;
      background: var(--xnk-paper);
      color: var(--xnk-text);
      min-width: 0;
    }
    .field--search {
      width: 300px;
      max-width: 100%;
    }
    .table-wrap {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--xnk-text-base);
    }
    th,
    td {
      text-align: left;
      padding: 12px 16px;
      border-top: 1px solid var(--xnk-rule);
      white-space: nowrap;
    }
    th {
      border-top: 0;
      color: var(--xnk-text-muted);
      font-weight: 500;
      font-size: var(--xnk-text-sm);
      background: #f6f9f8;
    }
    .num {
      text-align: right;
    }
    .code {
      font-weight: 500;
      color: var(--xnk-harbor);
    }
    .empty {
      padding: var(--xnk-space-6);
      text-align: center;
      color: var(--xnk-text-muted);
    }
    .foot {
      padding: var(--xnk-space-3) var(--xnk-space-4);
      border-top: 1px solid var(--xnk-rule);
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="['Chứng từ']" />

    <h1 class="page-title">Chứng từ</h1>
    <p class="sub">Người lập không được tự duyệt chứng từ của mình.</p>

    <div class="tabs" role="tablist" aria-label="Lọc theo trạng thái">
      @for (tab of tabs; track tab.key) {
        <button
          type="button"
          role="tab"
          class="tab"
          [attr.aria-selected]="statusFilter() === tab.key"
          (click)="statusFilter.set(tab.key)"
        >
          {{ tab.label }}<span class="tab__count xnk-num">{{ tab.count }}</span>
        </button>
      }
    </div>

    <div class="toolbar">
      <input
        class="field field--search"
        type="search"
        aria-label="Tìm mã chứng từ"
        placeholder="Tìm mã chứng từ hoặc đối tác"
        [value]="query()"
        (input)="query.set($any($event.target).value)"
      />
      <select class="field" aria-label="Lọc theo trạng thái" (change)="statusFilter.set($any($event.target).value)">
        @for (tab of tabs; track tab.key) {
          <option [value]="tab.key" [selected]="tab.key === statusFilter()">{{ tab.key === 'all' ? 'Mọi trạng thái' : tab.label }}</option>
        }
      </select>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Mã chứng từ</th>
            <th scope="col">Đối tác</th>
            <th scope="col">Chi nhánh</th>
            <th scope="col" class="num">Giá trị</th>
            <th scope="col">Trạng thái</th>
            <th scope="col">Cập nhật</th>
          </tr>
        </thead>
        <tbody>
          @for (doc of filtered(); track doc.code) {
            <tr>
              <td class="code xnk-num">{{ doc.code }}</td>
              <td>{{ doc.partner }}</td>
              <td>{{ doc.branch }}</td>
              <td class="num xnk-num">{{ formatAmount(doc.amount) }}</td>
              <td><span class="xnk-status" [class]="'xnk-status xnk-status--' + doc.tone">{{ doc.status }}</span></td>
              <td class="xnk-num">{{ doc.updated }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6" class="empty">Không có chứng từ phù hợp bộ lọc.</td>
            </tr>
          }
        </tbody>
      </table>
      <div class="foot">Hiển thị {{ filtered().length }} trong {{ total }} chứng từ</div>
    </div>
  `,
})
export class DocumentsPageComponent {
  readonly formatAmount = formatAmount;
  readonly tabs = DOCUMENT_STATUS_TABS;
  readonly total = DOCUMENT_STATUS_TABS[0].count;

  readonly statusFilter = signal<'all' | Tone>('all');
  readonly query = signal('');

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return DOCUMENTS.filter(
      (d) =>
        (this.statusFilter() === 'all' || d.tone === this.statusFilter()) &&
        (q === '' || d.code.toLowerCase().includes(q) || d.partner.toLowerCase().includes(q)),
    );
  });
}
