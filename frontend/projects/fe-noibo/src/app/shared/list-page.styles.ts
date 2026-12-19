/** Kiểu chung cho các màn hình danh sách và biểu mẫu của fe-noibo (cùng ngôn ngữ thị giác với trade và logistics). */
export const LIST_PAGE_STYLES = `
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
  .toolbar {
    margin-bottom: var(--xnk-space-4);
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
    background: var(--xnk-paper);
  }
  td.actions > * {
    vertical-align: middle;
  }
  td.actions {
    position: sticky;
    right: 0;
    background: var(--xnk-paper);
    box-shadow: -1px 0 0 var(--xnk-rule);
  }
  td.actions > a,
  td.actions > button {
    margin-right: 2px;
  }
  table:has(td.actions) th:last-child {
    position: sticky;
    right: 0;
    box-shadow: -1px 0 0 var(--xnk-rule);
  }
  .pager {
    align-items: center;
  }
  .link {
    font-weight: 500;
    color: var(--xnk-harbor);
  }
  .pager {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: var(--xnk-space-3);
  }
  .pager button,
  .primary-btn,
  .ghost-btn {
    padding: 6px 14px;
    border-radius: var(--xnk-radius-sm);
    font: inherit;
    cursor: pointer;
    text-decoration: none;
  }
  .pager button,
  .ghost-btn {
    border: 1px solid var(--xnk-rule);
    background: var(--xnk-paper);
    color: var(--xnk-text);
  }
  .primary-btn {
    border: 0;
    background: var(--xnk-ink);
    color: #ffffff;
    display: inline-block;
  }
  .pager button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .state {
    padding: 32px var(--xnk-space-6);
    text-align: center;
    color: var(--xnk-text-muted);
  }
  .error {
    color: var(--xnk-status-rejected-fg);
  }
  .muted {
    color: var(--xnk-text-muted);
  }
  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: var(--xnk-text-sm);
  }
`;
