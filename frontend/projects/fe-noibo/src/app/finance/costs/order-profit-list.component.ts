import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import type { Subscription } from 'rxjs';
import { AccessContextStore, TopbarComponent, XnkDatePickerComponent, XnkI18n, XnkPageSizeComponent } from 'shared-ui';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
import { CursorPager } from '../../shared/cursor-pager';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { PartnerDirectory } from '../../shared/partner-directory';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { FINANCE_API } from '../finance.api';
import type { OrderProfitItem } from '../finance.models';
import { isLoss, managementEstimateNote, profitIncompleteText } from './cost.logic';

const PAGE_SIZE = 20;

/** Lãi/lỗ ước tính của các đơn xuất (/order-profits, finance:view), lọc theo ngày đơn. */
@Component({
  selector: 'xnk-order-profit-list-page',
  imports: [FormsModule, RouterLink, NzButtonModule, NzTableModule, TopbarComponent, XnkDatePickerComponent, XnkPageSizeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    LIST_PAGE_STYLES,
    `
      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: end;
      }
      .filters label {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: var(--xnk-text-sm);
      }
      .loss {
        color: var(--xnk-status-rejected-fg);
      }
      .reason {
        white-space: normal;
        min-width: 280px;
        color: var(--xnk-text-muted);
      }
    `,
  ],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Quản lý'), i18n.t('Lãi/lỗ đơn xuất')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Lãi/lỗ đơn xuất') }}</h1>
    <p class="sub">
      <strong>{{ estimateNote() }}</strong>
      {{ i18n.t('Lãi/lỗ = doanh thu − giá vốn bình quân của hàng nhập − chi phí của đơn, quy đổi VND.') }}
    </p>

    <div class="toolbar filters">
      <label>
        <span i18n>{{ i18n.t('Ngày đơn từ') }}</span>
        <xnk-date-picker [ngModel]="from()" (ngModelChange)="from.set($event)" [ariaLabel]="i18n.t('Ngày đơn từ')" />
      </label>
      <label>
        <span i18n>{{ i18n.t('Ngày đơn đến') }}</span>
        <xnk-date-picker [ngModel]="to()" (ngModelChange)="to.set($event)" [ariaLabel]="i18n.t('Ngày đơn đến')" />
      </label>
      <button nz-button nzType="primary" type="button" (click)="apply()" i18n>{{ i18n.t('Lọc') }}</button>
      <button nz-button type="button" (click)="clear()" i18n>{{ i18n.t('Xóa lọc') }}</button>
    </div>
    @if (rangeError()) {
      <p class="error" role="alert" i18n>{{ i18n.t('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.') }}</p>
    }

    @if (error()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được lãi/lỗ. Thử lại sau.') }}</p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Số đơn') }}</th>
            <th scope="col" i18n>{{ i18n.t('Ngày đơn') }}</th>
            <th scope="col" i18n>{{ i18n.t('Đối tác') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Doanh thu') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Chi phí') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Giá vốn') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Lãi/lỗ') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Biên lợi nhuận') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (p of rows(); track p.orderId) {
            <tr>
              <td>
                @if (canOpenOrder()) {
                  <a class="link" [routerLink]="['/orders', p.orderId]">{{ p.orderNo }}</a>
                } @else {
                  {{ p.orderNo }}
                }
              </td>
              <td class="xnk-num">{{ date(p.orderDate) }}</td>
              <td>{{ partners.name(p.partnerId) }}</td>
              <td class="num xnk-num">{{ money(p.revenue) }} {{ p.baseCurrency }}</td>
              <td class="num xnk-num">{{ money(p.costs) }} {{ p.baseCurrency }}</td>
              @if (incomplete(p); as reason) {
                <td colspan="3" class="reason">{{ reason }}</td>
              } @else {
                <td class="num xnk-num">{{ money(p.costOfGoods) }} {{ p.baseCurrency }}</td>
                <td class="num xnk-num" [class.loss]="loss(p)">{{ money(p.profit) }} {{ p.baseCurrency }}</td>
                <td class="num xnk-num" [class.loss]="loss(p)">{{ p.marginPercent ? p.marginPercent + '%' : '—' }}</td>
              }
            </tr>
          } @empty {
            @if (!loading() && !error()) {
              <tr><td colspan="8" class="state" i18n>{{ i18n.t('Không có đơn xuất phù hợp.') }}</td></tr>
            }
          }
        </tbody>
      </nz-table>
    </div>

    <div class="pager">
      <xnk-page-size [size]="pageSize()" (sizeChange)="onPageSize($event)" />
      <button nz-button nzType="default" type="button" [disabled]="!canPrevious() || loading()" (click)="previous()" i18n>{{ i18n.t('Trước') }}</button>
      <button nz-button nzType="default" type="button" [disabled]="!nextCursor() || loading()" (click)="next()" i18n>Sau</button>
    </div>
  `,
})
export class OrderProfitListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  private readonly api = inject(FINANCE_API);
  private readonly access = inject(AccessContextStore);
  private readonly working = inject(WorkingBranchStore);
  readonly partners = inject(PartnerDirectory);
  private readonly pager = new CursorPager();
  private request?: Subscription;

  readonly from = signal('');
  readonly to = signal('');
  readonly rangeError = signal(false);
  /** Khoảng ngày đang áp dụng; chỉ đổi khi bấm Lọc để chuyển trang không dùng ngày đang nhập dở. */
  private applied: { from?: string; to?: string } = {};

  readonly rows = signal<OrderProfitItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly nextCursor = signal<string | null>(null);
  readonly canPrevious = signal(false);
  readonly pageSize = signal(PAGE_SIZE);

  constructor() {
    onWorkingBranchChange(() => this.reset());
  }

  ngOnInit(): void {
    this.partners.load();
    this.load();
  }

  apply(): void {
    const from = this.from();
    const to = this.to();
    this.rangeError.set(from !== '' && to !== '' && from > to);
    if (this.rangeError()) {
      return;
    }
    this.applied = { from: from || undefined, to: to || undefined };
    this.reset();
  }

  clear(): void {
    this.from.set('');
    this.to.set('');
    this.apply();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.reset();
  }

  next(): void {
    const cursor = this.nextCursor();
    if (cursor) {
      this.pager.next(cursor);
      this.load();
    }
  }

  previous(): void {
    this.pager.previous();
    this.load();
  }

  canOpenOrder(): boolean {
    return this.access.hasPermission('order:read');
  }

  estimateNote(): string {
    return managementEstimateNote();
  }

  incomplete(p: OrderProfitItem): string | null {
    return profitIncompleteText(p);
  }

  loss(p: OrderProfitItem): boolean {
    return isLoss(p.profit);
  }

  money(value: string | null | undefined): string {
    return formatMoney(value);
  }

  date(value: string | null): string {
    return formatDate(value);
  }

  private reset(): void {
    this.pager.reset();
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api
      .listOrderProfits({
        ...this.applied,
        branchId: this.working.selectedId() ?? undefined,
        cursor: this.pager.cursor ?? undefined,
        limit: this.pageSize(),
      })
      .subscribe({
        next: (page) => {
          this.rows.set(page.items);
          this.nextCursor.set(page.nextCursor);
          this.canPrevious.set(this.pager.hasPrevious);
          this.loading.set(false);
        },
        error: () => {
          this.rows.set([]);
          this.nextCursor.set(null);
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
