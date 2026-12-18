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

// Trang xem trước giao diện chuẩn, dữ liệu mẫu. Không gọi API.

interface DocumentRow {
  code: string;
  partner: string;
  branch: string;
  amount: number;
  status: string;
  tone: StatusTone;
  updated: string;
}

const documents: DocumentRow[] = [
  { code: 'CT-2026-0412', partner: 'Shenzhen Lotus Trading', branch: 'Hải Phòng', amount: 186400, status: 'Chờ duyệt', tone: 'pending', updated: '17/12/2026 14:20' },
  { code: 'CT-2026-0411', partner: 'Kyoto Precision Parts', branch: 'TP. Hồ Chí Minh', amount: 92150, status: 'Đã duyệt', tone: 'approved', updated: '17/12/2026 09:05' },
  { code: 'CT-2026-0409', partner: 'Busan Marine Supply', branch: 'Hải Phòng', amount: 310780, status: 'Từ chối', tone: 'rejected', updated: '16/12/2026 16:48' },
  { code: 'CT-2026-0405', partner: 'Rotterdam Freight Co.', branch: 'Đà Nẵng', amount: 54020, status: 'Đã hủy', tone: 'cancelled', updated: '15/12/2026 11:30' },
];

const columns: DataTableColumn<DocumentRow>[] = [
  { key: 'code', title: 'Mã chứng từ' },
  { key: 'partner', title: 'Đối tác' },
  { key: 'branch', title: 'Chi nhánh' },
  { key: 'amount', title: 'Giá trị (USD)', numeric: true, format: (r) => r.amount.toLocaleString('en-US') },
  { key: 'status', title: 'Trạng thái', tone: (r) => r.tone },
  { key: 'updated', title: 'Cập nhật lúc' },
];

@Component({
  selector: 'xnk-preview-dashboard',
  imports: [PageHeaderComponent],
  styles: `
    .figures {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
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
      overflow: hidden;
      text-overflow: ellipsis;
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
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
  template: `
    <xnk-page-header [breadcrumbs]="crumbs" />
    <div class="xnk-page-body">
      <h1 class="xnk-page-title">Tổng quan</h1>
      <div class="figures">
        <div class="figure figure--attention">
          <div class="figure__value">14</div>
          <div class="figure__label">Chứng từ chờ duyệt</div>
        </div>
        <div class="figure">
          <div class="figure__value">7</div>
          <div class="figure__label">Lô hàng đang vận chuyển</div>
        </div>
        <div class="figure">
          <div class="figure__value">2.480.000.000 ₫</div>
          <div class="figure__label">Công nợ phải thu</div>
        </div>
        <div class="figure">
          <div class="figure__value">3</div>
          <div class="figure__label">Tỷ giá cần cập nhật</div>
        </div>
      </div>
    </div>
  `,
})
export class PreviewDashboardComponent {
  readonly crumbs: Crumb[] = [{ label: 'Tổng quan', icon: 'overview' }];
}

@Component({
  selector: 'xnk-preview-documents',
  imports: [PageHeaderComponent, DataTableComponent],
  template: `
    <xnk-page-header [breadcrumbs]="crumbs" />
    <div class="xnk-page-body">
      <h1 class="xnk-page-title">Chứng từ</h1>
      <p style="color: var(--xnk-text-muted); margin: var(--xnk-space-2) 0 var(--xnk-space-4)">
        Danh sách chứng từ trong phạm vi chi nhánh của bạn.
      </p>
      <xnk-data-table [columns]="columns" [rows]="rows" [nextCursor]="null" previousLabel="Trước" nextLabel="Sau" />
    </div>
  `,
})
export class PreviewDocumentsComponent {
  readonly crumbs: Crumb[] = [{ label: 'Chứng từ', icon: 'document' }];
  readonly columns = columns;
  readonly rows = documents;
}

@Component({
  selector: 'xnk-preview-document-detail',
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
        Shenzhen Lotus Trading, chi nhánh Hải Phòng
      </p>
      <div class="detail">
        <section class="detail__panel">
          <h2>Thông tin chứng từ</h2>
          <dl class="facts">
            <dt>Đối tác</dt>
            <dd>Shenzhen Lotus Trading</dd>
            <dt>Giá trị</dt>
            <dd style="font-variant-numeric: tabular-nums">186.400 USD</dd>
            <dt>Người lập</dt>
            <dd>Nguyễn Minh Anh</dd>
            <dt>Ngày hiệu lực</dt>
            <dd>17/12/2026</dd>
          </dl>
        </section>
        <section class="detail__panel">
          <h2>Lịch sử trạng thái</h2>
          <xnk-status-timeline [current]="'pending'" [events]="events" />
        </section>
      </div>
    </div>
  `,
})
export class PreviewDocumentDetailComponent {
  readonly crumbs: Crumb[] = [
    { label: 'Chứng từ', route: '/chung-tu', icon: 'document' },
    { label: 'CT-2026-0412' },
  ];
  readonly events: StatusEvent[] = [
    { status: 'created', label: 'Đã lập', at: '2026-12-17T07:10:00Z', actor: 'Nguyễn Minh Anh' },
    { status: 'submitted', label: 'Đã gửi duyệt', at: '2026-12-17T07:42:00Z', actor: 'Nguyễn Minh Anh' },
    { status: 'pending', label: 'Chờ duyệt bởi giám đốc chi nhánh', at: '2026-12-17T07:43:00Z' },
  ];
}
