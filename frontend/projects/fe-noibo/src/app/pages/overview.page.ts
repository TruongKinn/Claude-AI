import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccessContextStore, TopbarComponent, xnkT, XnkI18n } from 'shared-ui';
import { ApprovalInboxComponent } from '../dashboard/approval-inbox.component';
import { RoleDashboardComponent } from '../dashboard/role-dashboard.component';
import { DOCUMENTS, OVERVIEW_TASKS, formatAmount } from '../data/xnk-dummy-data';

@Component({
  selector: 'xnk-overview-page',
  imports: [RouterLink, TopbarComponent, ApprovalInboxComponent, RoleDashboardComponent],
  styles: `
    :host {
      display: block;
    }
    .greeting {
      margin: 0 0 var(--xnk-space-1);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
    }
    .sub {
      margin: 0 0 var(--xnk-space-6);
      color: var(--xnk-text-muted);
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--xnk-space-4);
      margin-bottom: var(--xnk-space-6);
    }
    .kpi {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: var(--xnk-space-4) var(--xnk-space-6);
    }
    .kpi__label {
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .kpi__value {
      margin-top: var(--xnk-space-1);
      font-size: var(--xnk-text-xl);
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .kpi--attention .kpi__value {
      color: var(--xnk-status-pending-fg);
    }
    .columns {
      display: grid;
      grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
      gap: var(--xnk-space-6);
      align-items: start;
    }
    .card {
      background: var(--xnk-paper);
      border: 1px solid var(--xnk-rule);
      border-radius: 8px;
      padding: var(--xnk-space-4) var(--xnk-space-6);
    }
    .card__head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: var(--xnk-space-3);
    }
    .card__title {
      margin: 0;
      font-size: var(--xnk-text-md);
      font-weight: 600;
    }
    .link {
      color: var(--xnk-harbor);
      font-size: var(--xnk-text-sm);
      font-weight: 500;
      text-decoration: none;
    }
    .link:hover {
      text-decoration: underline;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--xnk-text-base);
    }
    th,
    td {
      text-align: left;
      padding: 10px 8px;
      border-top: 1px solid var(--xnk-rule);
      white-space: nowrap;
    }
    th {
      color: var(--xnk-text-muted);
      font-weight: 500;
      font-size: var(--xnk-text-sm);
      border-top: 0;
    }
    .num {
      text-align: right;
    }
    .task {
      display: flex;
      justify-content: space-between;
      gap: var(--xnk-space-3);
      padding: var(--xnk-space-3) 0;
      border-top: 1px solid var(--xnk-rule);
    }
    .task:first-child {
      border-top: 0;
    }
    .task__code {
      font-weight: 500;
      color: var(--xnk-harbor);
      font-variant-numeric: tabular-nums;
    }
    .task__text {
      margin-top: 2px;
      color: var(--xnk-text-muted);
      font-size: var(--xnk-text-sm);
    }
    .age {
      font-size: var(--xnk-text-xs);
      font-weight: 500;
      border-radius: 999px;
      padding: 2px 10px;
      height: fit-content;
      white-space: nowrap;
      background: var(--xnk-status-pending-bg);
      color: var(--xnk-status-pending-fg);
    }
    .age--rejected {
      background: var(--xnk-status-rejected-bg);
      color: var(--xnk-status-rejected-fg);
    }
    @media (max-width: 1100px) {
      .kpis {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .columns {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Tổng quan')]" />

    <h1 class="greeting">{{ i18n.t('Xin chào') }}{{ greetingName() }}</h1>
    <p class="sub">{{ i18n.t('Hôm nay bạn có 3 việc cần xử lý tại chi nhánh Hải Phòng.') }}</p>

    <xnk-role-dashboard />

    <div class="kpis">
      @for (kpi of kpis; track kpi.label) {
        <div class="kpi" [class.kpi--attention]="kpi.attention">
          <div class="kpi__label">{{ kpi.label }}</div>
          <div class="kpi__value xnk-num">{{ kpi.value }}</div>
        </div>
      }
    </div>

    <div class="columns">
      <section class="card" aria-labelledby="recent-docs">
        <div class="card__head">
          <h2 class="card__title" id="recent-docs">{{ i18n.t('Chứng từ gần đây') }}</h2>
          <a class="link" routerLink="/chung-tu">{{ i18n.t('Xem tất cả') }}</a>
        </div>
        <table>
          <thead>
            <tr>
              <th scope="col">{{ i18n.t('Mã chứng từ') }}</th>
              <th scope="col">{{ i18n.t('Đối tác') }}</th>
              <th scope="col" class="num">{{ i18n.t('Giá trị') }}</th>
              <th scope="col">{{ i18n.t('Trạng thái') }}</th>
            </tr>
          </thead>
          <tbody>
            @for (doc of recentDocs; track doc.code) {
              <tr>
                <td class="xnk-num">{{ doc.code }}</td>
                <td>{{ doc.partner }}</td>
                <td class="num xnk-num">{{ formatAmount(doc.amount) }}</td>
                <td><span class="xnk-status" [class]="'xnk-status xnk-status--' + doc.tone">{{ doc.status }}</span></td>
              </tr>
            }
          </tbody>
        </table>
      </section>

      <section class="card" aria-labelledby="todo-title">
        <div class="card__head">
          <h2 class="card__title" id="todo-title">{{ i18n.t('Việc cần xử lý') }}</h2>
        </div>
        @for (task of tasks; track task.code) {
          <div class="task">
            <div>
              <div class="task__code">{{ task.code }}</div>
              <div class="task__text">{{ task.text }}</div>
            </div>
            <span class="age" [class.age--rejected]="task.tone === 'rejected'">{{ task.age }}</span>
          </div>
        }
      </section>
    </div>

    <xnk-approval-inbox />
  `,
})
export class OverviewPageComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly store = inject(AccessContextStore);
  readonly greetingName = computed(() => {
    const name = this.store.user()?.fullName;
    return name ? `, ${name}` : '';
  });
  readonly formatAmount = formatAmount;
  readonly tasks = OVERVIEW_TASKS;
  readonly recentDocs = DOCUMENTS.slice(0, 3);
  readonly kpis = [
    { label: xnkT('Chứng từ chờ duyệt'), value: '14', attention: true },
    { label: xnkT('Lô hàng đang vận chuyển'), value: '7', attention: false },
    { label: xnkT('Công nợ phải thu'), value: xnkT('2,48 tỷ ₫'), attention: false },
    { label: xnkT('Tỷ giá cần cập nhật'), value: '3', attention: false },
  ];
}
