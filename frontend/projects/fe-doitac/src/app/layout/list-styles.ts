/** Kiểu dùng chung cho bảng và thanh lọc của các màn hình danh sách đối tác (không thêm kiểu lớn vào từng component). */
export const PARTNER_LIST_STYLES = `
  :host {
    display: block;
  }
  .page-title {
    margin: 0;
    font-size: var(--xnk-text-lg);
    font-weight: 600;
  }
  .sub {
    margin: var(--xnk-space-1) 0 var(--xnk-space-4);
    color: var(--xnk-text-muted);
  }
  .toolbar {
    display: flex;
    gap: var(--xnk-space-3);
    align-items: center;
    margin-bottom: var(--xnk-space-4);
  }
  .toolbar select {
    min-width: 200px;
    padding: 6px 10px;
    border: 1px solid var(--xnk-rule);
    border-radius: var(--xnk-radius-sm);
    background: #ffffff;
    font: inherit;
  }
  .table-wrap {
    overflow-x: auto;
    background: #ffffff;
    border: 1px solid var(--xnk-rule);
    border-radius: 8px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th,
  td {
    padding: var(--xnk-space-3) var(--xnk-space-4);
    border-bottom: 1px solid var(--xnk-rule);
    text-align: left;
    vertical-align: top;
  }
  th {
    color: var(--xnk-text-muted);
    font-size: var(--xnk-text-sm);
    font-weight: 500;
    background: var(--xnk-paper);
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  .muted {
    color: var(--xnk-text-muted);
  }
  .state {
    padding: var(--xnk-space-5);
    text-align: center;
    color: var(--xnk-text-muted);
  }
  .error {
    margin: 0 0 var(--xnk-space-3);
    color: var(--xnk-status-rejected-fg, #b42318);
  }
  .link {
    color: var(--xnk-link, #1677ff);
    font-weight: 500;
  }
  .pager {
    display: flex;
    justify-content: flex-end;
    gap: var(--xnk-space-2);
    margin-top: var(--xnk-space-3);
  }
  .pager button {
    padding: 6px 14px;
    border: 1px solid var(--xnk-rule);
    border-radius: var(--xnk-radius-sm);
    background: #ffffff;
    font: inherit;
    cursor: pointer;
  }
  .pager button:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;
