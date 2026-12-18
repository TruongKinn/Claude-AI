import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { XnkIconComponent, TopbarComponent } from 'shared-ui';
import { SHIPMENT_BASE, ShipmentTask } from '../data/xnk-dummy-data';

const TABS = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'documents', label: 'Chứng từ' },
  { key: 'journey', label: 'Hành trình' },
  { key: 'tax', label: 'Thuế và thanh toán' },
  { key: 'history', label: 'Lịch sử' },
  { key: 'settings', label: 'Cài đặt' },
];

@Component({
  selector: 'xnk-shipment-detail-page',
  imports: [TopbarComponent, XnkIconComponent, RouterLink],
  styles: `
    :host {
      display: block;
    }
    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
      gap: var(--xnk-space-6);
      align-items: start;
    }
    .card {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: var(--xnk-space-6);
    }
    .card + .card {
      margin-top: var(--xnk-space-4);
    }
    .type-tag {
      display: inline-block;
      font-size: var(--xnk-text-xs);
      font-weight: 600;
      letter-spacing: 0.04em;
      color: var(--xnk-harbor);
      background: var(--xnk-status-approved-bg);
      border-radius: 4px;
      padding: 2px 8px;
    }
    h1 {
      margin: var(--xnk-space-2) 0 var(--xnk-space-1);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .partner {
      margin: 0;
      color: var(--xnk-text-muted);
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--xnk-space-4);
      margin: var(--xnk-space-6) 0 0;
    }
    .facts dt {
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
    }
    .facts dd {
      margin: 2px 0 0;
      font-weight: 500;
    }
    .divider {
      border: 0;
      border-top: 1px solid var(--xnk-rule);
      margin: var(--xnk-space-6) 0;
    }
    .section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--xnk-space-3);
      margin-bottom: var(--xnk-space-3);
    }
    .section-title {
      margin: 0;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .muted {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .link {
      color: var(--xnk-harbor);
      font-size: var(--xnk-text-sm);
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
    }
    .link:hover {
      text-decoration: underline;
    }
    .doc-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .doc-list li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--xnk-space-3);
      padding: 10px 0;
      border-top: 1px solid var(--xnk-rule);
      font-size: var(--xnk-text-base);
    }
    .doc-list li:first-child {
      border-top: 0;
    }
    .pill {
      font-size: var(--xnk-text-xs);
      font-weight: 500;
      border-radius: 999px;
      padding: 2px 10px;
      white-space: nowrap;
      background: #eef2f1;
      color: var(--xnk-text-muted);
    }
    .pill--approved {
      background: var(--xnk-status-approved-bg);
      color: var(--xnk-status-approved-fg);
    }
    .pill--pending {
      background: var(--xnk-status-pending-bg);
      color: var(--xnk-status-pending-fg);
    }
    .ring-wrap {
      display: flex;
      align-items: center;
      gap: var(--xnk-space-2);
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
    }
    .disclosure {
      display: flex;
      align-items: center;
      gap: var(--xnk-space-2);
      width: 100%;
      background: none;
      border: 0;
      padding: 8px 0;
      font: inherit;
      font-size: var(--xnk-text-sm);
      color: var(--xnk-text-muted);
      cursor: pointer;
      border-radius: 4px;
    }
    .task {
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: var(--xnk-space-4);
      margin-top: var(--xnk-space-2);
    }
    .task--active {
      border-color: var(--xnk-harbor);
      background: #f6fbfa;
    }
    .task__row {
      display: flex;
      align-items: center;
      gap: var(--xnk-space-3);
      width: 100%;
      background: none;
      border: 0;
      padding: 0;
      font: inherit;
      text-align: left;
      color: var(--xnk-text);
      cursor: pointer;
    }
    .task__icon {
      flex: 0 0 28px;
      height: 28px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: #eef2f1;
      color: var(--xnk-text-muted);
    }
    .task--active .task__icon {
      background: var(--xnk-harbor);
      color: #fff;
    }
    .task__title {
      font-weight: 500;
    }
    .task__desc {
      margin: var(--xnk-space-2) 0 var(--xnk-space-3) 40px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
      line-height: 1.55;
    }
    .task__actions {
      display: flex;
      gap: var(--xnk-space-2);
      margin-left: 40px;
    }
    .btn {
      font: inherit;
      font-size: var(--xnk-text-sm);
      font-weight: 500;
      border-radius: 6px;
      padding: 6px 14px;
      cursor: pointer;
      border: 1px solid var(--xnk-rule);
      background: var(--xnk-paper);
      color: var(--xnk-text);
    }
    .btn--primary {
      background: var(--xnk-harbor);
      border-color: var(--xnk-harbor);
      color: #fff;
    }
    .btn--ink {
      background: var(--xnk-ink);
      border-color: var(--xnk-ink);
      color: #fff;
      display: inline-flex;
      align-items: center;
      gap: var(--xnk-space-2);
    }
    .btn--ghost {
      background: none;
      border-color: transparent;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      padding: 0;
      color: var(--xnk-text);
    }
    .btn--ghost:hover {
      background: #eef2f1;
    }
    .empty {
      text-align: center;
      padding: var(--xnk-space-6) var(--xnk-space-4);
    }
    .empty h3 {
      margin: var(--xnk-space-3) 0 var(--xnk-space-1);
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .empty p {
      margin: 0 auto var(--xnk-space-4);
      max-width: 420px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
      line-height: 1.55;
    }
    .task-list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .route-map {
      display: block;
      width: 100%;
      height: auto;
      margin-bottom: var(--xnk-space-4);
    }
    button.link {
      font: inherit;
      background: none;
      border: 0;
      padding: 0;
      cursor: pointer;
    }
    @media (max-width: 900px) {
      .grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <xnk-topbar
      [breadcrumb]="['Lô hàng', code()]"
      [status]="{ label: status.label, tone: status.tone }"
      [tabs]="tabs"
      [activeTab]="activeTab()"
      (tabChange)="activeTab.set($event)"
    >
      <button xnkActions type="button" class="btn btn--ghost" aria-label="Sao chép liên kết lô hàng" title="Sao chép liên kết">
        <xnk-icon name="link" />
      </button>
      <button xnkActions type="button" class="btn btn--ink">
        <xnk-icon name="send" />
        Gửi duyệt
      </button>
    </xnk-topbar>

    <div class="grid">
      <section class="card" aria-labelledby="shipment-title">
        <svg class="route-map" viewBox="0 0 320 96" role="img" aria-label="Tuyến vận chuyển từ Hải Phòng đến Thâm Quyến">
          <path d="M40 66 Q160 6 280 40" fill="none" stroke="var(--xnk-harbor)" stroke-width="2" stroke-dasharray="5 5" />
          <circle cx="40" cy="66" r="6" fill="var(--xnk-harbor)" />
          <circle cx="280" cy="40" r="6" fill="var(--xnk-harbor)" />
          <circle cx="160" cy="34" r="4.5" fill="var(--xnk-buoy)" />
          <text x="40" y="90" text-anchor="middle" font-size="12" fill="var(--xnk-text-muted)">Hải Phòng</text>
          <text x="280" y="22" text-anchor="middle" font-size="12" fill="var(--xnk-text-muted)">Thâm Quyến</text>
        </svg>
        <span class="type-tag">NHẬP KHẨU</span>
        <h1 id="shipment-title">{{ code() }}</h1>
        <p class="partner">{{ shipment.partner }}</p>

        <dl class="facts">
          <div>
            <dt>Trạng thái</dt>
            <dd>{{ status.label }}</dd>
          </div>
          <div>
            <dt>Điều kiện giao</dt>
            <dd>{{ shipment.incoterm }}</dd>
          </div>
          <div>
            <dt>Dự kiến cập cảng</dt>
            <dd class="xnk-num">{{ shipment.portArrival }}</dd>
          </div>
          <div>
            <dt>Container</dt>
            <dd class="xnk-num">{{ shipment.containers }}</dd>
          </div>
        </dl>

        <hr class="divider" />

        <div class="section-head">
          <h2 class="section-title">Bộ chứng từ</h2>
          <a class="link" routerLink="/chung-tu">Quản lý →</a>
        </div>
        <ul class="doc-list">
          @for (doc of shipment.documents; track doc.name) {
            <li>
              <span>{{ doc.name }}</span>
              @if (doc.tone) {
                <span class="pill" [class.pill--approved]="doc.tone === 'approved'" [class.pill--pending]="doc.tone === 'pending'">{{ doc.status }}</span>
              } @else {
                <span class="pill">{{ doc.status }}</span>
              }
            </li>
          }
        </ul>
      </section>

      <div>
        <section class="card" aria-labelledby="tasks-title">
          <div class="section-head">
            <h2 class="section-title" id="tasks-title">Việc cần làm</h2>
            <div class="ring-wrap" aria-label="3 trên 7 việc đã xong">
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="none" stroke="var(--xnk-rule)" stroke-width="3" />
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="var(--xnk-harbor)"
                  stroke-width="3"
                  stroke-linecap="round"
                  [attr.stroke-dasharray]="doneDash()"
                  transform="rotate(-90 12 12)"
                />
              </svg>
              <span class="xnk-num">{{ doneCount() }}/{{ tasks.length }} việc đã xong</span>
            </div>
          </div>

          <button type="button" class="disclosure" [attr.aria-expanded]="showDone()" (click)="showDone.set(!showDone())">
            <xnk-icon [name]="showDone() ? 'chevron-down' : 'chevron-right'" />
            {{ showDone() ? 'Ẩn việc đã xong' : 'Hiện việc đã xong' }}
          </button>

          @if (showDone()) {
            <ul class="task-list">
              @for (task of doneTasks(); track task.id) {
                <li class="task">
                  <div class="task__row">
                    <span class="task__icon"><xnk-icon name="check" /></span>
                    <span class="task__title muted">{{ task.title }}</span>
                  </div>
                </li>
              }
            </ul>
          }

          <ul class="task-list">
            @for (task of openTasks(); track task.id) {
              @if (task.id === activeId()) {
                <li class="task task--active" [attr.aria-current]="'step'">
                  <div class="task__row">
                    <span class="task__icon"><xnk-icon name="upload" /></span>
                    <span class="task__title">{{ task.title }}</span>
                  </div>
                  <p class="task__desc">{{ task.description }}</p>
                  <div class="task__actions">
                    <button type="button" class="btn btn--primary">Tải lên</button>
                    <button type="button" class="btn" (click)="activeId.set(null)">Để sau</button>
                  </div>
                </li>
              } @else {
                <li class="task">
                  <button type="button" class="task__row" (click)="activeId.set(task.id)" [attr.aria-label]="'Mở việc: ' + task.title">
                    <span class="task__icon"><xnk-icon name="plus" /></span>
                    <span class="task__title">{{ task.title }}</span>
                  </button>
                </li>
              }
            }
          </ul>
        </section>

        <section class="card" aria-labelledby="events-title">
          <div class="section-head">
            <h2 class="section-title" id="events-title">Diễn biến</h2>
            <span class="muted">7 ngày qua</span>
            <button type="button" class="link">Xem tất cả →</button>
          </div>

          @if (events.length === 0) {
            <div class="empty">
              <svg width="120" height="88" viewBox="0 0 120 88" fill="none" aria-hidden="true">
                <rect x="14" y="40" width="40" height="32" rx="3" stroke="var(--xnk-rule)" stroke-width="2" fill="#f6f9f8" />
                <rect x="60" y="28" width="44" height="44" rx="3" stroke="var(--xnk-harbor)" stroke-width="2" fill="#eef7f6" />
                <path d="M14 52h40M34 40v32" stroke="var(--xnk-rule)" stroke-width="2" />
                <path d="M60 46h44M82 28v44" stroke="var(--xnk-harbor)" stroke-width="2" opacity="0.5" />
                <path d="M8 80h104" stroke="var(--xnk-rule)" stroke-width="2" stroke-linecap="round" />
              </svg>
              <h3>Chưa có diễn biến</h3>
              <p>Lô hàng chưa được duyệt. Hành trình, thay đổi ETA và biến động tỷ giá sẽ hiện ở đây khi lô hàng bắt đầu chạy.</p>
              <button type="button" class="btn btn--primary">Gửi duyệt</button>
            </div>
          }
        </section>
      </div>
    </div>
  `,
})
export class ShipmentDetailPageComponent {
  /** Mã lô hàng lấy từ tham số route :code (withComponentInputBinding). */
  readonly code = input.required<string>();

  readonly shipment = SHIPMENT_BASE;
  readonly tasks = SHIPMENT_BASE.tasks;
  readonly events = SHIPMENT_BASE.events;
  readonly status = { label: SHIPMENT_BASE.status, tone: SHIPMENT_BASE.tone };
  readonly tabs = TABS;

  readonly activeTab = signal('overview');
  readonly showDone = signal(false);
  readonly activeId = signal<string | null>('t4');

  readonly doneTasks = computed(() => this.tasks.filter((t: ShipmentTask) => t.done));
  readonly openTasks = computed(() => this.tasks.filter((t: ShipmentTask) => !t.done));
  readonly doneCount = computed(() => this.doneTasks().length);
  /** Chu vi vòng tròn r=9 là 2πr ≈ 56.55; đoạn đã xong tính theo tỷ lệ. */
  readonly doneDash = computed(() => {
    const circ = 2 * Math.PI * 9;
    const ratio = this.doneCount() / this.tasks.length;
    return `${(circ * ratio).toFixed(2)} ${circ.toFixed(2)}`;
  });
}
