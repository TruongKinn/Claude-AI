import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import {
  ChecklistAction,
  ChecklistTask,
  Crumb,
  EmptyStateComponent,
  IconComponent,
  PageHeaderComponent,
  PageTab,
  TaskChecklistComponent,
} from 'shared-ui';
import { map } from 'rxjs';

// Trang mẫu theo giao diện chung: tổng quan một lô hàng. Dữ liệu mẫu, không gọi API.

interface DocRow {
  name: string;
  status: string;
  tone: 'approved' | 'pending' | 'none';
}

const CODE = 'LH-2026-0412';

@Component({
  selector: 'xnk-preview-shipment',
  imports: [
    NzButtonModule,
    RouterLink,
    PageHeaderComponent,
    TaskChecklistComponent,
    EmptyStateComponent,
    IconComponent,
  ],
  styles: `
    .route {
      display: block;
      width: 100%;
      height: auto;
      border: 1px solid var(--xnk-rule-soft);
      border-radius: var(--xnk-radius-sm);
      background: var(--xnk-subtle);
    }
    .profile__media {
      padding: 14px;
    }
    .profile__body {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 4px 20px 18px;
    }
    .profile__title {
      margin: 6px 0 0;
      font-size: var(--xnk-text-xl);
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .profile__sub {
      font-size: 13.5px;
      color: var(--xnk-text-muted);
    }
    .profile__docs {
      border-top: 1px solid var(--xnk-rule-soft);
      padding: 14px 20px 16px;
    }
    .doc {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 0;
      font-size: 13.5px;
      color: #3a3a37;
    }
    .doc__status {
      font-size: var(--xnk-text-xs);
      color: var(--xnk-text-subtle);
    }
    .doc__status--approved {
      color: var(--xnk-status-approved-fg);
    }
    .doc__status--pending {
      color: var(--xnk-status-pending-fg);
    }
  `,
  template: `
    <xnk-page-header
      [breadcrumbs]="crumbs"
      [badge]="{ label: 'Chờ duyệt', tone: 'pending' }"
      [tabs]="tabs"
    >
      <ng-container xnkPageActions>
        <button type="button" class="xnk-icon-btn" aria-label="Sao chép liên kết">
          <xnk-icon name="link" [size]="17" />
        </button>
        <button nz-button nzType="primary" type="button">
          <xnk-icon name="send" [size]="15" [stroke]="2" />Gửi duyệt
        </button>
      </ng-container>
    </xnk-page-header>

    <div class="xnk-page-body">
      @if (tab()) {
        <div style="max-width: 560px; margin: 0 auto">
          <xnk-empty-state
            heading="Màn hình đang được xây dựng"
            description="Mục này sẽ có ở các phase sau. Hãy quay lại tab Tổng quan."
          />
        </div>
      } @else {
        <div class="xnk-overview">
          <section class="xnk-card xnk-overview__aside" aria-label="Thông tin lô hàng">
            <div class="profile__media">
              <svg
                class="route"
                role="img"
                aria-label="Tuyến Thâm Quyến đến Hải Phòng"
                viewBox="0 0 290 150"
              >
                <path
                  d="M0 40h290M0 80h290M0 120h290M60 0v150M130 0v150M200 0v150"
                  stroke="#efefeb"
                />
                <path
                  d="M232 118 C 190 110, 150 92, 120 66 S 70 30, 58 26"
                  fill="none"
                  stroke="#1c1c1a"
                  stroke-width="1.6"
                  stroke-dasharray="4 4"
                />
                <circle cx="232" cy="118" r="5" fill="#fff" stroke="#1c1c1a" stroke-width="1.6" />
                <circle cx="58" cy="26" r="5" fill="#1c1c1a" />
                <circle cx="150" cy="90" r="4" fill="#e0a526" />
                <text x="232" y="138" font-size="10" text-anchor="middle" fill="#55554f">
                  Thâm Quyến
                </text>
                <text x="70" y="18" font-size="10" fill="#55554f">Hải Phòng</text>
              </svg>
            </div>
            <div class="profile__body">
              <span class="xnk-badge xnk-status--approved" style="align-self: flex-start"
                >Nhập khẩu</span
              >
              <h1 class="profile__title">{{ code }}</h1>
              <div class="profile__sub">Shenzhen Lotus Trading</div>
              <dl class="xnk-facts" style="margin-top: 14px">
                <div>
                  <dt>Trạng thái</dt>
                  <dd>Chờ duyệt</dd>
                </div>
                <div>
                  <dt>Điều kiện giao</dt>
                  <dd>CIF Hải Phòng</dd>
                </div>
                <div>
                  <dt>Dự kiến cập cảng</dt>
                  <dd>22/12/2026</dd>
                </div>
                <div>
                  <dt>Container</dt>
                  <dd>2 × 40HC</dd>
                </div>
              </dl>
            </div>
            <div class="profile__docs">
              <div class="xnk-section-head" style="margin-bottom: 4px">
                <h2>Bộ chứng từ</h2>
                <a class="xnk-link" routerLink="chung-tu">Quản lý →</a>
              </div>
              @for (d of docs; track d.name) {
                <div class="doc">
                  {{ d.name
                  }}<span [class]="'doc__status doc__status--' + d.tone">{{ d.status }}</span>
                </div>
              }
            </div>
          </section>

          <div class="xnk-overview__main">
            <xnk-task-checklist [tasks]="tasks()" (action)="onAction($event)" />

            <section aria-labelledby="ins-h">
              <div class="xnk-section-head">
                <h2 id="ins-h">Diễn biến <span class="xnk-section-head__meta">7 ngày qua</span></h2>
                <a class="xnk-link" routerLink="hanh-trinh">Xem tất cả →</a>
              </div>
              <xnk-empty-state
                heading="Chưa có diễn biến"
                description="Lô hàng chưa được duyệt. Hành trình tàu, thay đổi ETA và biến động tỷ giá sẽ hiện ở đây khi lô hàng bắt đầu chạy."
              >
                <button xnkEmptyAction nz-button nzType="primary" type="button">
                  <xnk-icon name="send" [size]="15" [stroke]="2" />Gửi duyệt
                </button>
              </xnk-empty-state>
            </section>
          </div>
        </div>
      }
    </div>
  `,
})
export class PreviewShipmentComponent {
  private readonly route = inject(ActivatedRoute);

  readonly code = CODE;
  readonly tab = toSignal(this.route.paramMap.pipe(map((p) => p.get('tab'))), {
    initialValue: null,
  });

  readonly crumbs: Crumb[] = [
    { label: 'Lô hàng', route: '/lo-hang', icon: 'shipment' },
    { label: CODE },
  ];
  readonly tabs: PageTab[] = [
    { label: 'Tổng quan', route: `/lo-hang/${CODE}` },
    { label: 'Chứng từ', route: `/lo-hang/${CODE}/chung-tu` },
    { label: 'Hành trình', route: `/lo-hang/${CODE}/hanh-trinh` },
    { label: 'Thuế và thanh toán', route: `/lo-hang/${CODE}/thue` },
    { label: 'Lịch sử', route: `/lo-hang/${CODE}/lich-su` },
    { label: 'Cài đặt', route: `/lo-hang/${CODE}/cai-dat` },
  ];

  readonly docs: DocRow[] = [
    { name: 'Hợp đồng ngoại thương', status: 'Đã duyệt', tone: 'approved' },
    { name: 'Hóa đơn thương mại', status: 'Đã duyệt', tone: 'approved' },
    { name: 'Phiếu đóng gói', status: 'Đã duyệt', tone: 'approved' },
    { name: 'Vận đơn (B/L)', status: 'Chưa có', tone: 'none' },
    { name: 'C/O mẫu E', status: 'Chờ duyệt', tone: 'pending' },
    { name: 'Tờ khai hải quan', status: 'Chưa có', tone: 'none' },
  ];

  private readonly taskList = signal<ChecklistTask[]>([
    { id: 'contract', title: 'Gắn hợp đồng ngoại thương', icon: 'contract', done: true },
    { id: 'invoice', title: 'Tải lên hóa đơn và phiếu đóng gói', icon: 'document', done: true },
    { id: 'booking', title: 'Xác nhận booking với hãng tàu', icon: 'shipment', done: true },
    {
      id: 'bl',
      title: 'Tải lên vận đơn (B/L)',
      icon: 'upload',
      description:
        'Hãng tàu đã phát hành vận đơn. Tải bản scan lên để bộ phận chứng từ đối chiếu với hóa đơn và phiếu đóng gói.',
      primaryAction: 'Tải lên',
      secondaryAction: 'Để sau',
    },
    {
      id: 'co',
      title: 'Duyệt C/O mẫu E',
      icon: 'check',
      description: 'C/O đang chờ giám đốc chi nhánh duyệt.',
      primaryAction: 'Mở C/O',
    },
    {
      id: 'customs',
      title: 'Khai báo hải quan',
      icon: 'shield',
      description: 'Cần vận đơn và C/O đã duyệt.',
      primaryAction: 'Bắt đầu khai báo',
    },
    {
      id: 'tax',
      title: 'Nộp thuế nhập khẩu và VAT',
      icon: 'card',
      description: 'Số thuế tính theo biểu thuế hiệu lực ngày đăng ký tờ khai.',
      primaryAction: 'Xem số thuế',
    },
  ]);
  readonly tasks = computed(() => this.taskList());

  onAction(a: ChecklistAction): void {
    // Bản xem trước: nút chính đánh dấu việc là xong để thấy tiến độ thay đổi.
    if (a.action === 'primary') {
      this.taskList.update((list) =>
        list.map((t) => (t.id === a.taskId ? { ...t, done: true } : t)),
      );
    }
  }
}

@Component({
  selector: 'xnk-preview-placeholder',
  imports: [PageHeaderComponent, EmptyStateComponent],
  template: `
    <xnk-page-header [breadcrumbs]="[{ label: 'Đang xây dựng' }]" />
    <div class="xnk-page-body">
      <div style="max-width: 560px; margin: 0 auto">
        <xnk-empty-state
          heading="Màn hình đang được xây dựng"
          description="Mục này có trên thanh điều hướng để xem trước bố cục. Nội dung sẽ có ở các phase sau."
        />
      </div>
    </div>
  `,
})
export class PreviewPlaceholderComponent {}
