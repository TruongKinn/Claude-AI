import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import type { Subscription } from 'rxjs';
import { TopbarComponent, XnkI18n, XnkIconButtonComponent } from 'shared-ui';
import { WorkingBranchStore, onWorkingBranchChange } from '../../branch/working-branch.store';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { formatDate, formatMoney } from '../../trade/trade-labels';
import { LOGISTICS_API } from '../logistics.api';
import type { StorageChargeItem } from '../logistics.models';
import { provideLogistics } from '../provide-logistics';
import { chargeKindLabel, chargeStateLabel, chargeStateTone, daysLeftText } from './storage-charge.logic';

/** Mức tối đa của tham số limit; danh sách này không phân trang. */
export const RISK_LIMIT = 200;

/**
 * Container đang chạy ngày miễn phí hoặc đã quá (shipment:read), hạn gần nhất trước theo thứ tự của backend.
 * Route /storage-risks nằm ngoài khu vực lô hàng nên màn hình tự khai báo cổng dữ liệu.
 */
@Component({
  selector: 'xnk-storage-risk-list-page',
  imports: [NzTableModule, RouterLink, TopbarComponent, XnkIconButtonComponent],
  providers: provideLogistics(resolveMasterDataSource(document)),
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [LIST_PAGE_STYLES],
  template: `
    <xnk-topbar [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Phí lưu container')]" />

    <h1 class="page-title" i18n>{{ i18n.t('Phí lưu container') }}</h1>
    <p class="sub" i18n>{{ i18n.t('Container đang chạy ngày miễn phí hoặc đã quá hạn, hạn gần nhất đứng trước. Số tiền là ước tính theo đơn giá phẳng đã nhập, không phải hóa đơn của hãng tàu.') }}</p>

    @if (error()) {
      <p class="state error" role="alert" i18n>{{ i18n.t('Không tải được danh sách phí lưu container. Thử lại sau.') }}</p>
    }
    @if (rows().length === limit) {
      <p class="sub" role="status" i18n>{{ i18n.t('Chỉ hiện {n} dòng có hạn gần nhất. Chọn một chi nhánh để thu hẹp.', { n: limit }) }}</p>
    }

    <div class="table-wrap">
      <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
        <thead>
          <tr>
            <th scope="col" i18n>{{ i18n.t('Số lô hàng') }}</th>
            <th scope="col" i18n>{{ i18n.t('Số container') }}</th>
            <th scope="col" i18n>{{ i18n.t('Loại phí') }}</th>
            <th scope="col" i18n>{{ i18n.t('Tình trạng') }}</th>
            <th scope="col" i18n>{{ i18n.t('Ngày miễn phí cuối') }}</th>
            <th scope="col" i18n>{{ i18n.t('Còn lại') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Số ngày tính phí') }}</th>
            <th scope="col" class="num" i18n>{{ i18n.t('Phí ước tính') }}</th>
            <th scope="col"><span class="muted" i18n>{{ i18n.t('Thao tác') }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (c of rows(); track c.containerId + c.kind) {
            <tr>
              <td><a class="link" [routerLink]="['/shipments', c.shipmentId]">{{ c.shipmentNo }}</a></td>
              <td>{{ c.containerNo }}</td>
              <td>{{ kindText(c.kind) }}</td>
              <td><span [class]="'xnk-status xnk-status--' + stateTone(c.state)">{{ stateText(c.state) }}</span></td>
              <td class="xnk-num">{{ dateText(c.lastFreeDate) }}</td>
              <td class="xnk-num">{{ daysText(c) }}</td>
              <td class="num xnk-num">{{ c.chargeableDays }}</td>
              <td class="num xnk-num">{{ amountText(c) }}</td>
              <td class="actions"><a xnkIconBtn="eye" [label]="i18n.t('Xem lô hàng')" [routerLink]="['/shipments', c.shipmentId]"></a></td>
            </tr>
          } @empty {
            @if (loading()) {
              <tr><td colspan="9" class="state" i18n>{{ i18n.t('Đang tải…') }}</td></tr>
            } @else if (!error()) {
              <tr><td colspan="9" class="state" i18n>{{ i18n.t('Không có container nào đang chạy ngày miễn phí.') }}</td></tr>
            }
          }
        </tbody>
      </nz-table>
    </div>
  `,
})
export class StorageRiskListComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  protected readonly limit = RISK_LIMIT;
  protected readonly kindText = chargeKindLabel;
  protected readonly stateText = chargeStateLabel;
  protected readonly stateTone = chargeStateTone;
  protected readonly daysText = daysLeftText;
  protected readonly dateText = formatDate;

  private readonly api = inject(LOGISTICS_API);
  private readonly working = inject(WorkingBranchStore);
  /** Lượt tải đang chờ: hủy khi tải lại để kết quả cũ không ghi đè kết quả mới. */
  private request?: Subscription;

  readonly rows = signal<StorageChargeItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);

  constructor() {
    onWorkingBranchChange(() => this.load());
  }

  ngOnInit(): void {
    this.load();
  }

  protected amountText(c: StorageChargeItem): string {
    return c.estimatedAmount ? `${formatMoney(c.estimatedAmount)} ${c.currency ?? ''}`.trim() : '—';
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.request?.unsubscribe();
    this.request = this.api.listStorageRisks({ branchId: this.working.selectedId() ?? undefined, limit: RISK_LIMIT }).subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: () => {
        this.rows.set([]);
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
