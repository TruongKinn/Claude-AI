import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import { showStatusNotice } from '../../shared/status-notice';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalRef, NzModalService, NZ_MODAL_DATA } from 'ng-zorro-antd/modal';
import { Observable, firstValueFrom } from 'rxjs';
import { AccessContextStore, TopbarComponent, xnkT, XnkI18n } from 'shared-ui';
import { MASTER_DATA_API } from '../../master-data/master-data.api';
import { LIST_PAGE_STYLES } from '../../shared/list-page.styles';
import { TRADE_API } from '../trade.api';
import { OrderTaxPanelComponent } from '../../finance/tax/order-tax-panel.component';
import { OrderFinancePanelComponent } from '../../finance/costs/order-finance-panel.component';
import { provideFinance } from '../../finance/provide-finance';
import { resolveMasterDataSource } from '../../master-data/provide-master-data';
import type { OrderItem } from '../models';
import { orderActions } from '../trade.logic';
import type { OrderActions } from '../trade.logic';
import {
  directionLabel,
  formatDate,
  formatMoney,
  orderStatusLabel,
  orderStatusTone,
  tradeErrorMessage,
  type TradeTone,
} from '../trade-labels';
import {
  partnerConfirmationLabel,
  partnerConfirmationTone,
  visiblePartnerConfirmation,
} from './partner-confirmation.logic';
import { NzTableModule } from 'ng-zorro-antd/table';

/** Dữ liệu truyền vào khi mở chi tiết trong popup (danh sách đơn hàng). */
export interface OrderDetailModalData {
  id: string;
}

/**
 * Chi tiết đơn hàng. Dùng hai cách:
 * - Trong popup (mở từ danh sách, id lấy từ NZ_MODAL_DATA): header, KPI, bảng dòng hàng, footer hành động.
 * - Trang riêng (/orders/:id, id lấy từ route): có topbar như trước.
 */
@Component({
  selector: 'xnk-order-detail-page',
  imports: [
    NgClass,
    NgTemplateOutlet,
    NzTableModule,
    ReactiveFormsModule,
    RouterLink,
    TopbarComponent,
    NzButtonModule,
    NzInputModule,
    OrderTaxPanelComponent,
    OrderFinancePanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: provideFinance(resolveMasterDataSource(document)),
  styles: [
    LIST_PAGE_STYLES,
    `
      .modal-head {
        padding-bottom: var(--xnk-space-4);
      }
      .modal-head__no {
        font-family: var(--xnk-font-mono);
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
        margin-bottom: 4px;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
      }
      .title-row h2 {
        margin: 0;
        font-size: var(--xnk-text-lg);
        font-weight: 700;
      }
      .modal-sub {
        margin-top: 4px;
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
      }
      .kpis {
        display: flex;
        gap: var(--xnk-space-3);
        margin-bottom: var(--xnk-space-4);
        flex-wrap: wrap;
      }
      .kpi {
        flex: 1 1 180px;
        padding: var(--xnk-space-3) var(--xnk-space-4);
        border-radius: 10px;
        background: var(--xnk-surface-muted);
      }
      .kpi__value {
        font-size: var(--xnk-text-lg);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .kpi__hint {
        font-size: var(--xnk-text-xs);
        color: var(--xnk-text-muted);
        margin-top: 2px;
      }
      .modal-foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: var(--xnk-space-3);
        flex-wrap: wrap;
        margin: var(--xnk-space-4) calc(var(--xnk-space-6) * -1) calc(var(--xnk-space-4) * -1);
        padding: var(--xnk-space-4) var(--xnk-space-6);
        border-top: 1px solid var(--xnk-rule);
        background: var(--xnk-rule-soft);
      }
      .modal-foot .hint {
        font-size: var(--xnk-text-sm);
        color: var(--xnk-text-muted);
      }
      .layout {
        display: grid;
        gap: var(--xnk-space-4);
        max-width: 1080px;
        margin-bottom: var(--xnk-space-4);
      }
      .card {
        background: var(--xnk-paper);
        border: 1px solid var(--xnk-rule);
        border-radius: 8px;
        padding: var(--xnk-space-4) var(--xnk-space-6);
      }
      .card__title {
        margin: 0 0 var(--xnk-space-3);
        font-size: var(--xnk-text-md);
        font-weight: 600;
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--xnk-space-2) var(--xnk-space-4);
        margin: 0;
      }
      dt {
        color: var(--xnk-text-muted);
        font-size: var(--xnk-text-sm);
      }
      dd {
        margin: 0;
      }
      .notice {
        max-width: 1080px;
        border: 1px solid var(--xnk-status-rejected-fg);
        background: var(--xnk-status-rejected-bg);
        border-radius: var(--xnk-radius-sm);
        padding: var(--xnk-space-3) var(--xnk-space-4);
        margin-bottom: var(--xnk-space-4);
      }
      .error-text {
        color: var(--xnk-status-rejected-fg);
        font-size: var(--xnk-text-xs);
      }
      .bar {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }
      .danger-btn {
        border: 1px solid var(--xnk-status-rejected-fg);
        background: var(--xnk-paper);
        color: var(--xnk-status-rejected-fg);
        border-radius: var(--xnk-radius-sm);
        padding: 6px 14px;
        font: inherit;
        cursor: pointer;
      }
      .partner-note {
        white-space: pre-line;
        overflow-wrap: anywhere;
      }
      .total-row td {
        font-weight: 600;
        border-top: 2px solid var(--xnk-rule);
      }
    `,
  ],
  template: `
    <ng-template #actionButtons>
      @if (actions().canEdit) {
        @if (inModal) {
          <button nz-button nzType="default" type="button" (click)="editInPage()" i18n>
            {{ i18n.t('Sửa') }}
          </button>
        } @else {
          <a nz-button nzType="default" [routerLink]="['/orders', resolvedId(), 'edit']" i18n>{{
            i18n.t('Sửa')
          }}</a>
        }
      }
      @if (actions().canSubmit) {
        <button nz-button nzType="primary" type="button" [disabled]="busy()" (click)="submit()" i18n>
          {{ i18n.t('Nộp duyệt') }}
        </button>
      }
      @if (actions().canApprove) {
        <button
          nz-button
          nzType="primary"
          type="button"
          [disabled]="busy()"
          (click)="confirmApprove()"
          i18n
        >
          {{ i18n.t('Duyệt') }}
        </button>
      }
      @if (actions().canReject) {
        <button
          nz-button
          nzType="default"
          type="button"
          [disabled]="busy()"
          (click)="toggleReject()"
          i18n
        >
          {{ i18n.t('Từ chối') }}
        </button>
      }
      @if (actions().canCancel) {
        <button
          nz-button
          nzType="primary"
          nzDanger
          type="button"
          [disabled]="busy()"
          (click)="confirmCancel()"
          i18n
        >
          {{ i18n.t('Hủy đơn') }}
        </button>
      }
    </ng-template>

    @if (!inModal) {
      <xnk-topbar
        [breadcrumb]="[i18n.t('Nghiệp vụ'), i18n.t('Đơn hàng'), order()?.no ?? '…']"
        [status]="statusInfo()"
      >
        <div xnkActions class="bar">
          <ng-container *ngTemplateOutlet="actionButtons" />
        </div>
      </xnk-topbar>
    } @else {
      <header class="modal-head">
        <div class="modal-head__no">{{ order()?.no ?? '…' }}</div>
        <div class="title-row">
          <h2 i18n>{{ i18n.t('Chi tiết đơn hàng') }}</h2>
          @if (statusInfo(); as s) {
            <span [ngClass]="'xnk-status xnk-status--' + s.tone">{{ s.label }}</span>
          }
        </div>
        @if (order(); as o) {
          <div class="modal-sub">
            {{ partnerName() }} · {{ contractLabel() }} · {{ directionText(o.direction) }}
          </div>
        }
      </header>
    }

    @if (loadError()) {
      <p class="state error" role="alert" i18n>
        {{ i18n.t('Không tải được đơn hàng. Thử lại sau.') }}
      </p>
    }

    @if (order(); as o) {
      @if (inModal) {
        <div class="kpis">
          <div class="kpi">
            <div class="kpi__value xnk-num">{{ formatMoney(o.totalAmount) }} {{ o.currency }}</div>
            <div class="kpi__hint" i18n>{{ i18n.t('Tổng giá trị') }}</div>
          </div>
          <div class="kpi">
            <div class="kpi__value xnk-num">{{ o.lines.length }}</div>
            <div class="kpi__hint" i18n>{{ i18n.t('Số dòng hàng') }}</div>
          </div>
          <div class="kpi">
            <div class="kpi__value xnk-num">{{ dateText(o.orderDate) }}</div>
            <div class="kpi__hint" i18n>{{ i18n.t('Ngày đơn') }}</div>
          </div>
        </div>
      }

      @if (rejectOpen()) {
        <section
          class="card"
          style="margin-bottom: 16px"
          [attr.aria-label]="i18n.t('Lý do từ chối')"
        >
          <label for="order-reject-reason" i18n>{{ i18n.t('Lý do từ chối') }}</label>
          <textarea
            nz-input
            id="order-reject-reason"
            [formControl]="rejectReason"
            rows="3"
            maxlength="1000"
          ></textarea>
          @if (rejectReason.touched && rejectReason.invalid) {
            <small class="error-text" role="alert" i18n>{{ i18n.t('Nhập lý do từ chối.') }}</small>
          }
          <div class="bar" style="margin-top: 8px">
            <button nz-button nzType="default" type="button" (click)="toggleReject()" i18n>
              {{ i18n.t('Đóng') }}
            </button>
            <button
              nz-button
              nzType="primary"
              nzDanger
              type="button"
              [disabled]="busy()"
              (click)="reject()"
              i18n
            >
              {{ i18n.t('Xác nhận từ chối') }}
            </button>
          </div>
        </section>
      }

      <xnk-order-tax-panel [orderId]="o.id" />

      @if (canViewFinance()) {
        @defer {
          <xnk-order-finance-panel
            [orderId]="o.id"
            [direction]="o.direction"
            [currency]="o.currency"
          />
        } @error {
          <p class="error-text" role="alert" i18n>
            {{ i18n.t('Không tải được phần chi phí và lãi lỗ. Tải lại trang rồi thử lại.') }}
          </p>
        }
      }

      <div class="layout">
        <section class="card" aria-labelledby="order-info">
          <h2 class="card__title" id="order-info" i18n>{{ i18n.t('Thông tin đơn') }}</h2>
          <dl>
            <dt i18n>{{ i18n.t('Hợp đồng') }}</dt>
            <dd>
              <a class="link" [routerLink]="['/contracts', o.contractId]">{{ contractLabel() }}</a>
            </dd>
            <dt i18n>{{ i18n.t('Đối tác') }}</dt>
            <dd>{{ partnerName() }}</dd>
            <dt i18n>{{ i18n.t('Hướng') }}</dt>
            <dd>{{ directionText(o.direction) }}</dd>
            <dt i18n>{{ i18n.t('Ngày đơn') }}</dt>
            <dd class="xnk-num">{{ dateText(o.orderDate) }}</dd>
            <dt i18n>{{ i18n.t('Trạng thái') }}</dt>
            <dd>
              <span class="xnk-status" [class]="'xnk-status xnk-status--' + statusTone(o.status)">{{
                statusText(o.status)
              }}</span>
            </dd>
          </dl>
        </section>

        @if (partnerResponse(); as response) {
          <section class="card" aria-labelledby="partner-response" data-testid="partner-response">
            <h2 class="card__title" id="partner-response" i18n>
              {{ i18n.t('Phản hồi của đối tác') }}
            </h2>
            <dl>
              <dt i18n>{{ i18n.t('Trạng thái') }}</dt>
              <dd>
                <span [class]="'xnk-status xnk-status--' + partnerTone(response)">{{
                  partnerText(response)
                }}</span>
              </dd>
              @if (response !== 'PENDING') {
                <dt i18n>{{ i18n.t('Thời điểm') }}</dt>
                <dd class="xnk-num">{{ timeText(o.partnerRespondedAt) }}</dd>
                <dt i18n>{{ i18n.t('Ghi chú') }}</dt>
                <dd class="partner-note">{{ o.partnerNote || '—' }}</dd>
              }
            </dl>
          </section>
        }

        <section class="table-wrap" aria-labelledby="lines-title">
          <h2 class="card__title" id="lines-title" style="padding: 16px 16px 0; margin: 0" i18n>
            {{ i18n.t('Dòng hàng') }}
          </h2>
          <nz-table nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false" [nzTemplateMode]="true">
            <thead>
              <tr>
                <th scope="col" class="num" i18n>STT</th>
                <th scope="col" i18n>{{ i18n.t('Mã hàng') }}</th>
                <th scope="col" i18n>{{ i18n.t('Tên hàng') }}</th>
                <th scope="col" i18n>{{ i18n.t('Mã HS') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Số lượng') }}</th>
                <th scope="col" i18n>{{ i18n.t('Đơn vị') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Đơn giá') }}</th>
                <th scope="col" class="num" i18n>{{ i18n.t('Thành tiền') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of o.lines; track $index) {
                <tr>
                  <td class="num xnk-num">{{ line.lineNo ?? $index + 1 }}</td>
                  <td>{{ line.productSku ?? '' }}</td>
                  <td>{{ productName(line.productId) }}</td>
                  <td>{{ line.hsCode ?? '' }}</td>
                  <td class="num xnk-num">{{ line.quantity }}</td>
                  <td>{{ line.unit ?? '' }}</td>
                  <td class="num xnk-num">{{ formatMoney(line.unitPrice) }}</td>
                  <td class="num xnk-num">{{ formatMoney(line.lineTotal) }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8" class="state" i18n>{{ i18n.t('Đơn chưa có dòng hàng.') }}</td>
                </tr>
              }
              <tr class="total-row">
                <td colspan="7" class="num" i18n>{{ i18n.t('Tổng tiền') }}</td>
                <td class="num xnk-num">{{ formatMoney(o.totalAmount) }} {{ o.currency }}</td>
              </tr>
            </tbody>
          </nz-table>
        </section>
      </div>

      @if (inModal) {
        <footer class="modal-foot">
          @if (o.status === 'SUBMITTED') {
            <span class="hint" i18n>{{ i18n.t('Đang chờ người có quyền duyệt đơn') }}</span>
          } @else {
            <span></span>
          }
          <div class="bar">
            <ng-container *ngTemplateOutlet="actionButtons" />
          </div>
        </footer>
      }
    } @else if (!loadError()) {
      <p class="state" i18n>{{ i18n.t('Đang tải…') }}</p>
    }
  `,
})
export class OrderDetailComponent implements OnInit {
  protected readonly i18n = inject(XnkI18n);
  /** Có từ route /orders/:id. Trong popup để trống và lấy từ NZ_MODAL_DATA. */
  readonly id = input<string>();

  private readonly modalData = inject<OrderDetailModalData | null>(NZ_MODAL_DATA, {
    optional: true,
  });
  private readonly modalRef = inject<NzModalRef | null>(NzModalRef, { optional: true });
  private readonly router = inject(Router);
  /** Mở trong popup: ẩn topbar, hiện header và footer hành động. */
  readonly inModal = this.modalData !== null;
  readonly resolvedId = computed(() => this.id() ?? this.modalData?.id ?? '');

  private readonly api = inject(TRADE_API);
  private readonly master = inject(MASTER_DATA_API);
  private readonly access = inject(AccessContextStore);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  readonly order = signal<OrderItem | null>(null);
  /** Đơn đang chờ duyệt: báo bằng thông báo khi mở đơn ở trạng thái này. */
  private readonly submittedHint = computed<string | null>(() =>
    this.order()?.status === 'SUBMITTED'
      ? xnkT('Đơn đang chờ duyệt. Người có quyền duyệt đơn sẽ xử lý.')
      : null,
  );
  private readonly submittedToast = showStatusNotice(this.submittedHint, (text) => ({
    type: 'info',
    text,
  }));
  readonly loadError = signal(false);
  readonly busy = signal(false);
  readonly rejectOpen = signal(false);
  readonly rejectReason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(1000)],
  });
  readonly contractNo = signal<string | null>(null);
  readonly partnerLabel = signal<string | null>(null);
  readonly productNames = signal<Map<string, string>>(new Map());
  readonly formatMoney = formatMoney;

  private etag: string | null = null;

  readonly actions = computed<OrderActions>(() => {
    const o = this.order();
    if (o === null) {
      return {
        canEdit: false,
        canSubmit: false,
        canApprove: false,
        canReject: false,
        canCancel: false,
      };
    }
    const user = this.access.user();
    return orderActions(o, {
      id: user?.id ?? '',
      permissions: user?.permissions ?? [],
      roles: user?.roles ?? [],
    });
  });

  readonly statusInfo = computed(() => {
    const o = this.order();
    return o ? { label: orderStatusLabel(o.status), tone: orderStatusTone(o.status) } : null;
  });

  readonly canViewFinance = computed(
    () => this.access.user()?.permissions.includes('finance:view') ?? false,
  );
  readonly partnerResponse = computed(() => {
    const o = this.order();
    return o ? visiblePartnerConfirmation(o) : null;
  });
  protected readonly partnerText = partnerConfirmationLabel;
  protected readonly partnerTone = partnerConfirmationTone;

  readonly contractLabel = computed(() => this.contractNo() ?? this.order()?.contractId ?? '');
  readonly partnerName = computed(() => this.partnerLabel() ?? this.order()?.partnerId ?? '');

  ngOnInit(): void {
    void this.reload();
  }

  async submit(): Promise<void> {
    await this.act(
      () => this.api.submitOrder(this.resolvedId(), this.requireEtag()),
      xnkT('Đã nộp đơn hàng.'),
    );
  }

  confirmApprove(): void {
    this.modal.confirm({
      nzTitle: xnkT('Duyệt đơn hàng này?'),
      nzContent: xnkT(
        'Sau khi duyệt, đơn được chuyển cho khâu thực hiện và phát sinh sự kiện đơn đã duyệt.',
      ),
      nzOkText: xnkT('Duyệt'),
      nzCancelText: xnkT('Hủy'),
      nzOnOk: () =>
        this.act(
          () => this.api.approveOrder(this.resolvedId(), this.requireEtag()),
          xnkT('Đã duyệt đơn hàng.'),
        ),
    });
  }

  toggleReject(): void {
    this.rejectOpen.update((open) => !open);
    this.rejectReason.reset('');
  }

  async reject(): Promise<void> {
    this.rejectReason.markAsTouched();
    const reason = this.rejectReason.value.trim();
    if (this.rejectReason.invalid || reason === '') {
      return;
    }
    await this.act(
      () => this.api.rejectOrder(this.resolvedId(), this.requireEtag(), reason),
      xnkT('Đã từ chối đơn hàng.'),
    );
    this.rejectOpen.set(false);
  }

  confirmCancel(): void {
    this.modal.confirm({
      nzTitle: xnkT('Hủy đơn hàng này?'),
      nzContent: xnkT('Đơn đã hủy không khôi phục được.'),
      nzOkText: xnkT('Hủy đơn'),
      nzOkDanger: true,
      nzCancelText: xnkT('Đóng'),
      nzOnOk: () =>
        this.act(
          () => this.api.cancelOrder(this.resolvedId(), this.requireEtag()),
          xnkT('Đã hủy đơn hàng.'),
        ),
    });
  }

  /** Từ popup, chuyển sang trang sửa rồi đóng popup. */
  editInPage(): void {
    this.modalRef?.close();
    void this.router.navigate(['/orders', this.resolvedId(), 'edit']);
  }

  statusText(status: OrderItem['status']): string {
    return orderStatusLabel(status);
  }

  statusTone(status: OrderItem['status']): TradeTone {
    return orderStatusTone(status);
  }

  directionText(direction: OrderItem['direction']): string {
    return directionLabel(direction);
  }

  dateText(value: string | undefined): string {
    return formatDate(value);
  }

  timeText(iso: string | null | undefined): string {
    return iso
      ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(
          new Date(iso),
        )
      : '—';
  }

  productName(productId: string): string {
    return this.productNames().get(productId) ?? '';
  }

  private async act(call: () => Observable<OrderItem>, success: string): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      await firstValueFrom(call());
      this.message.success(success);
      await this.reload();
    } catch (err) {
      this.message.error(tradeErrorMessage(err));
      // Trạng thái có thể đã đổi ở phía server (409): tải lại để hiện đúng.
      await this.reload();
    } finally {
      this.busy.set(false);
    }
  }

  private requireEtag(): string {
    if (!this.etag) {
      throw new Error('ETAG_MISSING');
    }
    return this.etag;
  }

  private async reload(): Promise<void> {
    try {
      const { value, etag } = await firstValueFrom(this.api.getOrder(this.resolvedId()));
      this.order.set(value);
      this.etag = etag;
      this.loadError.set(false);
      await this.loadReferences(value);
    } catch {
      this.loadError.set(true);
    }
  }

  /** Tên hàng, số hợp đồng, tên đối tác: tra cứu thêm, lỗi thì hiện mã kỹ thuật. */
  private async loadReferences(o: OrderItem): Promise<void> {
    const [products, contract, partner] = await Promise.all([
      firstValueFrom(this.master.listProducts({ limit: 100 })).catch(() => ({ items: [] })),
      firstValueFrom(this.api.listContracts({ size: 100 })).catch(() => ({ items: [] })),
      firstValueFrom(this.master.getPartner(o.partnerId)).catch(() => null),
    ]);
    this.productNames.set(
      new Map(products.items.flatMap((p) => (p.id ? [[p.id, p.name] as [string, string]] : []))),
    );
    this.contractNo.set(contract.items.find((c) => c.id === o.contractId)?.no ?? null);
    this.partnerLabel.set(partner ? `${partner.value.name} (${partner.value.code})` : null);
  }
}
