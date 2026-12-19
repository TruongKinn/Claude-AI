/** Kiểu dùng chung cho các màn hình danh sách đối tác, đồng bộ với fe-noibo (bảng ng-zorro, thanh lọc, phân trang). */
export const PARTNER_LIST_STYLES = `
  :host { display: block; }
  .page-title { margin: 20px 0 var(--xnk-space-1); font-size: var(--xnk-text-xl); font-weight: 600; }
  .sub { margin: 0 0 var(--xnk-space-4); color: var(--xnk-text-muted); }
  .toolbar { display: flex; flex-wrap: wrap; gap: var(--xnk-space-3); align-items: center; margin-bottom: var(--xnk-space-4); }
  .toolbar label { color: var(--xnk-text-muted); font-size: var(--xnk-text-sm); }
  .toolbar select {
    min-width: 180px; padding: 6px 10px; border: 1px solid var(--xnk-rule);
    border-radius: var(--xnk-radius-sm); background: var(--xnk-paper); font: inherit;
  }
  .table-wrap { background: var(--xnk-paper); border: 1px solid var(--xnk-rule); border-radius: 8px; overflow-x: auto; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: var(--xnk-text-sm); }
  .muted { color: var(--xnk-text-muted); }
  .error { margin: 0 0 var(--xnk-space-3); color: var(--xnk-status-rejected-fg, #b42318); }
  .actions { white-space: nowrap; }
  .pager { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: var(--xnk-space-3); }
  .pager button {
    padding: 6px 14px; border: 1px solid var(--xnk-rule); border-radius: var(--xnk-radius-sm);
    background: var(--xnk-paper); color: var(--xnk-text); font: inherit; cursor: pointer;
  }
  .pager button:disabled { opacity: 0.5; cursor: default; }
  .empty { padding: 28px 16px; text-align: center; color: var(--xnk-text-muted); }
  .empty strong { display: block; margin-bottom: 4px; color: var(--xnk-text); font-weight: 600; }
`;
