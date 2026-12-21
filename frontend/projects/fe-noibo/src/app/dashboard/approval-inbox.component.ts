import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AccessContextStore, XnkI18n } from 'shared-ui';
import { MASTER_DATA_API } from '../master-data/master-data.api';
import { TRADE_API } from '../trade/trade.api';
import type { ContractItem, OrderItem } from '../trade/models';
import { approvalInboxSections } from '../trade/trade.logic';
import { formatDate, formatMoney } from '../trade/trade-labels';
import { NzTableModule } from 'ng-zorro-antd/table';

const INBOX_LIMIT = 20;

/**
 * Hộp duyệt ở Tổng quan: hợp đồng chờ duyệt (contract:approve) và đơn chờ duyệt (order:approve).
 * Mục nào không có quyền thì ẩn. Danh sách chỉ để mở và duyệt; backend vẫn kiểm tra quyền và người nộp.
 */
@Component({
  selector: 'xnk-approval-inbox',
  imports: [NzTableModule, RouterLink],
  styles: `
    :host {
      display: block;
      margin-top: var(--xnk-space-6);
    }
    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--xnk-space-6);
      align-items: start;
    }
    .card {
      min-width: 0;
    }
    .card {
      background: var(--dash-card);
      border: 1px solid var(--dash-rule);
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
    .count {
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
    }
    .link {
      color: var(--dash-accent);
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
      border-top: 1px solid var(--dash-rule);
      white-space: nowrap;
    }
    th {
      border-top: 0;
      color: var(--dash-muted);
      font-weight: 500;
      font-size: var(--xnk-text-sm);
    }
    .num {
      text-align: right;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: var(--xnk-text-sm);
    }
    .note {
      color: var(--dash-muted);
      font-size: var(--xnk-text-sm);
      padding: var(--xnk-space-3) 0;
    }
    .director {
      color: var(--dash-amber);
      font-size: var(--xnk-text-xs);
      font-weight: 500;
    }
    @media (max-width: 1100px) {
      .grid {
        grid-template-columns: 1fr;
      }
    }
  `,
  template: `
    @if (sections().contracts || sections().orders) {
      <div class="grid">
        @if (sections().contracts) {
          <section class="card" aria-labelledby="inbox-contracts">
            <div class="card__head">
              <h2 class="card__title" id="inbox-contracts" i18n>
                {{ i18n.t('Hợp đồng chờ duyệt') }}
              </h2>
              <span class="count xnk-num">{{ contractRows().length }}</span>
            </div>
            @if (contractError()) {
              <p class="note" role="alert" i18n>
                {{ i18n.t('Không tải được hợp đồng chờ duyệt.') }}
              </p>
            } @else if (contractRows().length === 0) {
              <p class="note" i18n>{{ i18n.t('Không có hợp đồng nào chờ duyệt.') }}</p>
            } @else {
              <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead>
                  <tr>
                    <th scope="col" i18n>{{ i18n.t('Số hợp đồng') }}</th>
                    <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
                    <th scope="col" class="num" i18n>{{ i18n.t('Giá trị') }}</th>
                    <th scope="col" i18n>{{ i18n.t('Ngày ký') }}</th>
                    <th scope="col">
                      <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of contractRows(); track c.id) {
                    <tr>
                      <td>{{ c.no }}</td>
                      <td>
                        {{ partnerName(c.partnerId) }}
                        @if (c.requiresDirectorApproval) {
                          <div class="director" i18n>{{ i18n.t('Cần Giám đốc XNK') }}</div>
                        }
                      </td>
                      <td class="num xnk-num">{{ formatMoney(c.totalValue) }} {{ c.currency }}</td>
                      <td class="xnk-num">{{ dateText(c.signedDate) }}</td>
                      <td>
                        <a class="link" [routerLink]="['/contracts', c.id]" i18n>{{
                          i18n.t('Mở')
                        }}</a>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </section>
        }

        @if (sections().orders) {
          <section class="card" aria-labelledby="inbox-orders">
            <div class="card__head">
              <h2 class="card__title" id="inbox-orders" i18n>{{ i18n.t('Đơn hàng chờ duyệt') }}</h2>
              <span class="count xnk-num">{{ orderRows().length }}</span>
            </div>
            @if (orderError()) {
              <p class="note" role="alert" i18n>
                {{ i18n.t('Không tải được đơn hàng chờ duyệt.') }}
              </p>
            } @else if (orderRows().length === 0) {
              <p class="note" i18n>{{ i18n.t('Không có đơn hàng nào chờ duyệt.') }}</p>
            } @else {
              <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead>
                  <tr>
                    <th scope="col" i18n>{{ i18n.t('Số đơn') }}</th>
                    <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
                    <th scope="col" class="num" i18n>{{ i18n.t('Tổng tiền') }}</th>
                    <th scope="col" i18n>{{ i18n.t('Ngày đơn') }}</th>
                    <th scope="col">
                      <span class="muted" i18n>{{ i18n.t('Thao tác') }}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (o of orderRows(); track o.id) {
                    <tr>
                      <td>{{ o.no }}</td>
                      <td>{{ partnerName(o.partnerId) }}</td>
                      <td class="num xnk-num">{{ formatMoney(o.totalAmount) }} {{ o.currency }}</td>
                      <td class="xnk-num">{{ dateText(o.orderDate) }}</td>
                      <td>
                        <a class="link" [routerLink]="['/orders', o.id]" i18n>{{ i18n.t('Mở') }}</a>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </section>
        }
      </div>
    }
  `,
})
export class ApprovalInboxComponent {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(TRADE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly formatMoney = formatMoney;

  /** Mục nào hiện: theo quyền của người đăng nhập (approvalInboxSections). */
  readonly sections = computed(() => {
    const user = this.access.user();
    return approvalInboxSections({
      id: user?.id ?? '',
      permissions: user?.permissions ?? [],
      roles: user?.roles ?? [],
    });
  });

  readonly contractRows = signal<ContractItem[]>([]);
  readonly orderRows = signal<OrderItem[]>([]);
  readonly contractError = signal(false);
  readonly orderError = signal(false);
  private readonly partners = signal<Map<string, string>>(new Map());
  private started = false;

  constructor() {
    // /me có thể chưa nạp khi Tổng quan mở; chạy khi đã biết quyền, và chỉ một lần.
    effect(() => {
      const sections = this.sections();
      if (this.started || (!sections.contracts && !sections.orders)) {
        return;
      }
      this.started = true;
      untracked(() => this.load(sections));
    });
  }

  partnerName(id: string): string {
    return this.partners().get(id) ?? id.slice(0, 8);
  }

  dateText(value: string | undefined): string {
    return formatDate(value);
  }

  private load(sections: { contracts: boolean; orders: boolean }): void {
    this.master
      .listPartners({ limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => this.partners.set(new Map(page.items.map((p) => [p.id, p.name]))),
        error: () => this.partners.set(new Map()),
      });
    if (sections.contracts) {
      this.api
        .listContracts({ status: 'PENDING_APPROVAL', limit: INBOX_LIMIT })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (page) => this.contractRows.set(page.items),
          error: () => this.contractError.set(true),
        });
    }
    if (sections.orders) {
      this.api
        .listOrders({ status: 'SUBMITTED', limit: INBOX_LIMIT })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (page) => this.orderRows.set(page.items),
          error: () => this.orderError.set(true),
        });
    }
  }
}
